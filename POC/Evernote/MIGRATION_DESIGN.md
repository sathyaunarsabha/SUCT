# Evernote → Obsidian Migration Design (revised)

Status: **Full migration in progress — MCP authorization, discovery and pilot are complete; notes are being written to the vault with resumable checkpoints.**

## 0. Revision: EDAM deferred, one final credential check first

Earlier plan: use the classic EDAM API with OAuth 1.0a. The obstacle is credentials, not the flow:

- OAuth 1.0a's temporary-token request is signed with your **API key** (`oauth_consumer_key`) and **consumer secret**. Without those credentials you cannot request a temporary token, so you cannot start the browser authorization.
- The sandbox key in the docs (`en_oauth_test`) only works against `sandbox.evernote.com`, not a real account.
- Evernote's classic EDAM API is deprecated, developer tokens are "currently unavailable except for proven necessity," and current reporting indicates **new classic API keys are no longer issued in practice**. Evernote's developer site now centers on its official MCP server, whose FAQ states plainly: "Do I need an API key? No."

Per user request, the EDAM route gets one final check before falling back to MCP — see section 14. Until that check succeeds, the supported no-key route (MCP) remains the baseline plan.

## 1. Goal and constraints

Migrate an Evernote Pro account into an Obsidian vault with:

- Notebook **stacks** preserved as folder structure.
- **Nested tag hierarchy** preserved as Obsidian nested tags (`#Parent/Child`).
- ~500–2,000 notes, including attachments, internal note links and web clips.
- **Resumable** after the PC is powered off.
- **Rate-limit/retry handling** driven by server responses.
- **Progress tracking** in a local HTML dashboard (totals per stack/notebook, done/pending/failed).
- Output written **directly into `C:\Rakesh\AudioWorks\Obsidian`**.
- Scope: **all notebooks the account can read**.

Confirmed mapping decisions:

- Tag hierarchy → tags with `/` separator, embedded in each note (frontmatter + inline).
- Notebook stack hierarchy → vault folder structure; tags embedded in each note.
- Obsidian tags cannot contain spaces, so spaces in Evernote tags become `-`.

## 2. Recommended route (revised)

### Primary: official Evernote MCP server, driven by our own migrator

Evernote's official hosted MCP server:

- Endpoint: `https://mcp.evernote.com/mcp` (Streamable HTTP).
- Auth: **OAuth 2.0 with Dynamic Client Registration** (RFC 7591) and PKCE — no API key, no client secret to paste.
- Available on paid personal plans (Pro qualifies).
- 28 tools including `search_notebooks`, `search_spaces`, `search_tags`, `search_notes`, `get_note`, `get_attachment`, `semantic_search`, `create_tag`, `edit_tag`.
- Tool schemas are read at runtime from MCP `tools/list`; parameter names are not hard-coded (Evernote documents tools but not every parameter name).
- Rate limits are per minute, per tool and globally; clients are expected to back off and retry.

This is the only currently supported no-key path that can read all notes automatically. Risks: the server is **beta**, tools/schemas may change, bulk-oriented pagination and structure fields need verification, and per-minute limits mean a large migration may take hours. Mitigations: runtime tool discovery, checkpoint after every note, conservative backoff, and a small pilot before the full run.

### Bulk fallback: ENEX export + structure manifest

If MCP prove too limited or rate-limited for bulk:

- Export notebooks as `.enex` from the Evernote desktop app (desktop-only, per notebook or up to 100 selected notes). ENEX has **no API calls, no rate limits**, and is fast and offline.
- ENEX drops stack membership and tag hierarchy, so capture structure separately via a handful of MCP calls (`search_notebooks`, `search_spaces`, `search_tags`) into `structure.json`. If MCP does not expose parents/stacks, use a small manual structure file as last resort.
- Join structure to notes by name (Evernote tag/notebook names are unique case-insensitively). GUID-based internal links cannot be recovered from ENEX; fall back to title matching with a confidence report.

### Not used: classic EDAM API

Kept only as an optional code path **if an existing API key is later found**. No key request is planned.

## 3. Pilot before full migration (gate)

Run a 10-note pilot through the MCP source and verify:

1. `search_notebooks` / `search_spaces` expose stack or Space membership.
2. `search_tags` exposes parent relationships (or `get_note` returns full tag paths).
3. `search_notes` can enumerate all notes with pagination/cursors.
4. `get_note` returns full content, tags and attachment references; `get_attachment` returns binary data.
5. Observed rate-limit behavior and backoff.

If any of 1–2 is missing, use the ENEX + structure manifest route. If 3–4 are missing, reassess.

### What the published tool docs confirm vs. leave unverified

Evernote documents tool **names and one-line descriptions**, not response fields or pagination behavior. Confidence by requirement:

| Needed data | Tool | Confidence |
|---|---|---|
| Notebook list | `search_notebooks` | High — documented |
| Stack / Space membership | `search_spaces`, `get_space`, `move_notebook` implies notebooks belong to Spaces | Medium — existence implied, response fields unverified. Old-style *stacks* may appear as Spaces or may not be exposed; pilot decides |
| Tag tree (parents) | `search_tags`; `edit_tag` explicitly "re-parent a tag" implies a parent field exists | Medium-high — parent relationship implied, field unverified |
| Note bodies and tags | `get_note` — "full content, tags, and attachments" | High |
| Attachment binaries | `get_attachment` — "Download a file attached to a note" | High |
| Note enumeration / pagination | `search_notes` with notebook/tag/date filters | Medium — enumeration documented; page size/cursor unverified |
| Created/updated timestamps | implied by `search_notes` date filters | Medium — unverified in returned note objects |
| Internal note links (GUIDs) | `get_note` content format | Low — content format undocumented; if GUIDs are absent, fall back to title matching with a report |
| Tasks / checkboxes | `search_tasks`, `get_task` | High — documented |
| Trashed notes | no list-trash tool | Excluded by default; acceptable |
| Shared/business notebooks | permission-scoped access, Business task tools | Medium — manifest reports what is reachable |

The pilot inspects **actual tool responses** from your account, so we learn the real fields rather than guessing. Missing structure data is recoverable via ENEX + a small `structure.json`; missing GUID links degrade to title matching, reported explicitly; nothing is silently dropped.

## 4. Architecture

```
config.json / .secrets.json (MCP tokens, gitignored)
        │
        ▼
┌──────────────────────────┐
│ Source layer (pluggable) │  mcp (primary) | enex + structure.json (fallback)
└────────────┬─────────────┘
             ▼
┌──────────────────────────┐
│ Structure builder        │  stacks/spaces, tag tree, notebook counts, link map
└────────────┬─────────────┘
             ▼
┌──────────────────────────┐
│ Note converter           │  ENML/HTML→Markdown, attachments, tasks, links, frontmatter
└────────────┬─────────────┘
             ▼
┌──────────────────────────┐
│ Vault writer             │  atomic writes into C:\Rakesh\AudioWorks\Obsidian
└────────────┬─────────────┘
             ▼
┌──────────────────────────┐
│ Checkpoint + progress    │  state.json, progress.json, dashboard.html
└──────────────────────────┘
```

Language: Python 3 with an MCP client that supports Streamable HTTP, OAuth DCR and PKCE (e.g. the `mcp` Python SDK, verified during implementation). No Obsidian API is needed: the vault is plain files.

## 5. Data mapping

| Evernote | Obsidian vault |
|---|---|
| Stack/Space `Work` → notebook `Projects` | `C:\Rakesh\AudioWorks\Obsidian\Work\Projects\` |
| Notebook with no stack/Space | `C:\Rakesh\AudioWorks\Obsidian\<Notebook>\` |
| Tag tree `Parent → Child` | `#Parent/Child` in frontmatter **and** trailing inline tags |
| Note title | `<Sanitized title>.md`; Windows-invalid chars `< > : " / \ \| ? *` replaced |
| Created / updated | ISO 8601 frontmatter fields |
| Source URL, author, GPS | frontmatter fields where available |
| Attachment / inline image | written to `_resources/` and referenced as `![[filename]]`, deduplicated by hash |
| Evernote internal note link | `[[<target note>\|<display>]]` from a GUID/title → path map |
| Encrypted note content | skipped with an explicit failure entry |
| Trashed notes | excluded by default, configurable |

## 6. Discovery / manifest

Before any note is written:

1. Enumerate notebooks and Spaces/stacks (`search_notebooks`, `search_spaces`) and report counts by category.
2. Enumerate tags (`search_tags`) and build full parent paths.
3. Enumerate notes (`search_notes`) with pagination; record total notes and per-notebook counts.
4. Sample attachment metadata from a few `get_note` calls.

Write `manifest.json`: totals by stack/Space, notebook, tag, notes and attachments; estimated run time from observed tool latency and rate limits. No vault writes in this phase.

## 7. Rate limits, retry and crash safety

MCP source:

- Treat HTTP 429 / MCP tool errors as rate-limit signals; parse `Retry-After` when present, otherwise exponential backoff with jitter.
- Checkpoint **before** sleeping so a power-off during backoff loses nothing.
- Cap retries; record persistent failures in `state.json` and continue with the next note.
- Authentication failures trigger a clear "re-authorize" message, not a retry loop.

ENEX source has no API rate limits; only local I/O errors are retried.

Crash safety:

- `state.json` written atomically (temp + `os.replace`) after every completed note: current notebook, note status (`pending|done|failed|skipped`), output path, resource hash map, failure reasons, counters, timestamps.
- Notes written atomically (temp + rename) so a power-off never leaves a half-written `.md`.
- On restart, skip notes already `done` **and** present with matching size/hash; resume from the next pending note.

## 8. Progress dashboard

The migrator writes a self-contained `dashboard.html` in the workspace (not the vault), refreshed at each checkpoint:

- Run status, last update, elapsed time, ETA.
- Totals: notebooks, stacks/Spaces, tags, notes, attachments.
- Per-stack and per-notebook `done / total`, pending, failed, progress bars.
- Failure list with note title, reason, retry count.
- `progress.json` is machine-readable; HTML embeds it so the file opens directly. Optional `python -m http.server` gives auto-refresh.
- CLI `status` prints the same summary.

## 9. CLI surface

| Command | Behavior |
|---|---|
| `manifest` | Discovery only; writes `manifest.json`; no vault writes |
| `auth` | MCP OAuth 2.0/DCR browser consent; caches tokens locally |
| `pilot --limit N` | N-note end-to-end test with full structure verification |
| `run` | Full migration; automatically resumes |
| `status` | Print progress summary |
| `verify` | Compare vault files against manifest; report missing notes and broken links |
| `--dry-run` | Convert and report, write nothing to the vault |

## 10. Configuration and secrets

`config.json` (committed): `vaultPath: C:\Rakesh\AudioWorks\Obsidian`, `resourcesDir`, `tagSeparator: /`, `includeLinkedAndBusiness: true`, `includeTrashed`, `skipEncrypted`, `maxRetries`, `checkpointEvery`, `dashboardPath`, `sourceMode` (`mcp` | `enex`), `stackAsFolders: true`, `embedTagsInNote: true`.

Secrets never committed: MCP OAuth tokens and any generated client registration stored in gitignored `.secrets.json`. Add `.secrets.json`, `state.json`, `progress.json`, `manifest.json` and `.enex` files to `.gitignore`.

## 11. Authorization flow (MCP OAuth 2.0 — when you will approve)

Authorization happens once, when `auth` is run, after implementation:

1. The migrator registers an MCP client dynamically with Evernote (DCR, RFC 7591) and creates a PKCE challenge.
2. It opens the Evernote sign-in/consent page in your browser. You sign in and approve.
3. Evernote redirects to a loopback callback; the migrator captures the authorization code and exchanges it for tokens.
4. Tokens are cached in gitignored `.secrets.json`; refresh/renewal is handled automatically.
5. Your Evernote password is never entered into the tool or chat.

A browser session is required; I will tell you explicitly when to approve. Nothing can be authorized before the client exists.

## 12. Phases and acceptance criteria

1. Design review (this document).
2. Skeleton: config, MCP client with DCR/PKCE, `auth`, runtime tool discovery, `manifest`.
3. Pilot: 10 notes; verify stack/Space, tag parents, content, attachments, rate limits. Choose scale path.
4. Checkpoint/resume test: kill mid-run, restart, confirm no duplicates.
5. Rate-limit test: simulated 429 → checkpoint, backoff, retry.
6. Full migration (or ENEX fallback) into `C:\Rakesh\AudioWorks\Obsidian`, monitored via dashboard.
7. `verify`: counts match manifest; reviewed list of broken links / skipped encrypted notes.

Acceptance: manifest totals equal vault file counts; zero unexplained failures; dashboard accurate; mid-run power-off resumes cleanly.

## 13. Risks and open questions

- MCP beta: tools/schemas may change → runtime discovery, no hard-coded parameters.
- Structure fields unverified until pilot → ENEX + manual structure fallback.
- Per-minute rate limits → long wall-clock time for 500–2,000 notes; dashboard shows ETA.
- Token/session expiry → re-run `auth`; checkpoints survive.
- Linked/shared/business notebooks → user chose all; MCP scopes govern what is reachable, and the manifest will report categories.
- Encrypted notes → cannot be decrypted; skipped and reported.
- Windows filename/path limits → sanitize and keep folder names reasonable.

## 14. Final legacy-API credential check (decision gate)

There is **no self-serve "Create API key" button** on the current developer site. The OAuth article's "Get an API Key" link and the FAQ both point to `https://dev.evernote.com/legacy`, which is now only a deprecated-docs landing page. Per the FAQ, keys are created by submitting a request to developer support; the only published contact is `devsupport@evernote.com`. That is why no form was visible on the website.

Two checks, in order:

1. **Developer token (best case, no consumer key/secret needed).** While signed in to Evernote Pro, open `https://www.evernote.com/api/DeveloperToken.action`. If a **"Create a developer token"** button exists, click it and copy the `S=s...` string. A developer token authenticates directly to EDAM — no OAuth, no API key, no browser consent flow. If the page has no button or returns an error stating tokens are unavailable, this path is closed.
2. **Email developer support (only source of consumer key/secret).** Write to `devsupport@evernote.com` requesting a **classic Cloud API key with Full access** for a one-time personal migration, and ask them to register the callback `http://127.0.0.1:8080/callback`. Only Evernote can issue the consumer key and consumer secret; they cannot be generated locally. Given deprecation and current reports, expect no reply or a refusal.

Decision:

- **Token or key received** → implement the EDAM source first (full structure fidelity: `Notebook.stack`, `Tag.parentGuid`, GUID links, USN checkpoints). Store the credential only in gitignored `.secrets.json`.
- **Neither received** → proceed with the official MCP server (section 2) and the pilot gate (section 3). No further time is spent chasing legacy credentials.

Time box: attempt 1 is immediate; for attempt 2 allow one email and a short wait, then move on. The user reports back what the developer-token page shows; no authorization is needed from the user until a client exists.

## 15. Sources

- Evernote MCP: <https://dev.evernote.com/mcp>, <https://dev.evernote.com/mcp/quickstart>, <https://dev.evernote.com/mcp/authentication>, <https://dev.evernote.com/mcp/tools>, <https://dev.evernote.com/mcp/faq>, <https://dev.evernote.com/mcp/clients/any>.
- Legacy OAuth 1.0a and credentials: <https://dev.evernote.com/legacy/start/core/authentication>, <https://dev.evernote.com/legacy/doc/articles/dev_tokens>, <https://dev.evernote.com/legacy/support/faq>.
- Current community reports that new classic keys are no longer issued: GitHub issues in `verygoodplugins/mcp-evernote` and `brentmid/evernote-mcp-server`, and CraftOS PR #559 ("Evernote's legacy API no longer issues keys").
- MCP Python SDK 2.x: <https://py.sdk.modelcontextprotocol.io/client/oauth-clients/>, <https://py.sdk.modelcontextprotocol.io/client/transports/>, <https://github.com/modelcontextprotocol/python-sdk/tree/main/examples/clients/simple-auth-client>.

## 16. Implementation status

Built so far:

- `config.json`, `.gitignore`, `requirements.txt` (`mcp>=2,<3`).
- `evernote_migrate/cli.py`: `auth`, `manifest`, `pilot`, `run`, `status`, `verify`, `--dry-run`, `--limit`.
- `evernote_migrate/sources/mcp.py`: Streamable HTTP client, OAuth 2.0 DCR/PKCE via `OAuthClientProvider`, persistent token storage, loopback callback on `127.0.0.1:8080`, runtime tool discovery (`work/tool_schemas.json`), adaptive argument mapping, retry/backoff with checkpoint hook, note/attachment normalization.
- `evernote_migrate/migrator.py`: manifest generation, atomic checkpoint state, per-note status, duplicate-path handling, resource dedup, dry-run, verification.
- `evernote_migrate/converter.py`, `vault.py`, `progress.py`, `dashboard.py`: tag paths, ENML/HTML→Markdown, internal links, attachments, atomic vault writes, `progress.json` and self-contained `dashboard.html`.
- `tests/test_core.py`: 5 passing unit tests for core mapping/conversion logic.

Next: user runs `python -m evernote_migrate auth`, then `manifest`, then a 10-note dry-run `pilot`. Tool schemas and pilot output will drive any needed parameter adjustments before a real run.

## 17. Verified against the live account

Authorization completed and the actual MCP tool schemas/responses were inspected. Findings:

- 27 tools are exposed; response payloads are human-readable text, not JSON. Results are parsed from numbered lines plus a `Showing N of M (startIndex=...)` summary.
- `search_notes` supports `query`, `maxResults`, `startIndex`; empty query lists all active notes. `search_notebooks` and `search_tags` have **no** paging parameter, so they are enumerated by substring partitions. `search_tags` caps at 500 per query.
- `search_notebooks` returns `GUID — name (Stack: path)`, where stack paths use `\` (e.g. `Speech\04_Rishikesh`). `search_spaces` returns Spaces; one Space exists (`SathyaUnarSabha`).
- `get_note` returns title, a JSON satellite line, then ENML. Satellite has `notebookId`, `tags` with `parentId`, resource manifest (`hash`, `mime`, `name`, `sizeBytes`) and tasks. `get_attachment(noteId, hash)` returns a temporary download URL.
- Rate limits do occur during bulk queries; some are returned as short text without an `isError` flag. The retry wrapper now detects those too and checkpoints before backing off.
- Live manifest: **1,471 notes, 229 notebooks, 24 stacks, 1,396 tags**. Notes are mapped to notebooks with `nbGuid:"<guid>"` queries so per-notebook progress is accurate.
- 53 notes report no `notebookId` through MCP (mostly titles like `Shared/ToListen/...`). They are migrated into `Inbox/` and reported as `(unnamed)`; no notebook metadata is invented.
- Tag parents are recovered from `get_note` plus the tag-name registry. Example: `Category Quotes` → `Category-Tags/Category-Intermediate-Nadu-nilai-நடு-நிலை-சாதகர்கள்`. Unicode combining marks are preserved when normalizing tag names.
- The 10-note pilot was updated to round-robin across stacks so it exercises nested folders, nested tags and attachments. Final dry run: 10 fetched, 10 converted, 0 failed, 6 attachments; no vault files written. Pilot state is isolated in `work/pilot_state.json`.
- Core unit tests: 7 passing.
- Full run started; first session was terminated by the harness' 2-minute default timeout after checkpointing 114 notes, then resumed with a 1-hour timeout. No notes were lost.
- Second session fetched all 1,471 notes and wrote 1,000 vault files, then the 1-hour Evernote token expired. The SDK does not persist token expiry, so it attempted a full browser re-auth mid-run; tokens were not refreshed (refresh returned 401), and 471 attachment-bearing notes failed with `MCPError: Connection closed`. All failures are checkpointed and will be retried after re-authorization.
- Fixes added: persist token issue time and restore in-memory expiry so refresh is attempted proactively; reconnect-and-retry on closed MCP sessions; clearer re-auth error. Re-authorization is required once more before resuming.
