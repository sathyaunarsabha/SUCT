# Evernote to Obsidian migration — chat history

- Date saved: 2026-12-18 08:40:21 +05:30
- Project: `C:\Rakesh\SUS_Github\SUCT\POC\Evernote`
- Vault (final): `C:\Rakesh\AudioWorks\Obsidian\SathguruTKS`
- Obsidian vault config seen: `%APPDATA%\obsidian\obsidian.json` pointed to `C:\Rakesh\AudioWorks\Obsidian\SathguruTKS`

## Goal

Migrate an Evernote Pro account (about 500–2,000 notes) into Obsidian, preserving:

- notebook stacks as folder structure
- nested tag hierarchy as Obsidian nested tags (`/` separator, spaces normalized to `-`)
- attachments/resources
- resumable progress after interruption
- local HTML dashboard/progress reporting

Constraints/choices:

- Automatic source (not manual per-notebook export) preferred.
- Handle Evernote rate limits with retry/backoff.
- Include all notebooks the account can read.
- User approved MCP route after legacy API-key route was found impractical.

## Key decisions

- **Primary route:** Evernote official MCP server (`https://mcp.evernote.com/mcp`) using OAuth 2.0 Dynamic Client Registration + PKCE (no manual API key/client secret).
- **Legacy EDAM route:** not used. Classic OAuth 1.0a needs consumer key/secret; no self-serve key form was available; developer tokens unavailable except proven necessity.
- **Implementation:** Python package `evernote_migrate` (CLI), checkpointed JSON state, dry-run pilot, manifest + progress + dashboard, converter to Markdown, vault writer.
- **Pilot gate:** run a small dry-run pilot before real vault writes.
- **Fallback considered:** ENEX export + structure manifest if MCP structure fields were insufficient (not needed after live verification).

## What was built

Files created/updated (project):

- `MIGRATION_DESIGN.md` — design, decision gate, live verification notes, implementation status.
- `README.md` — setup and commands.
- `config.json` — vault path, MCP URL/callback, workspace paths, retry/checkpoint settings.
- `requirements.txt` — `mcp>=2,<3`.
- `.gitignore` — ignores `.secrets.json`, `work/`, `.enex`, Python caches.
- `evernote_migrate/` package:
  - `cli.py` — commands: `auth`, `manifest`, `pilot`, `run`, `status`, `verify`; flags like `--dry-run`, `--limit`, `--refresh`, `--write`.
  - `sources/mcp.py` — MCP client over Streamable HTTP, OAuth DCR/PKCE, token storage, loopback callback, runtime tool discovery, schema dump, pagination/parsing, retry/backoff, reconnect handling, attachment download.
  - `sources/base.py` — source interface.
  - `migrator.py` — manifest/state/progress orchestration, per-note checkpointing, resume, two-phase fetch/cache + convert/write, tag registry, verification.
  - `converter.py` — ENML/HTML to Markdown, tag normalization (Unicode-safe), nested tag paths, frontmatter, internal-link/resource handling.
  - `vault.py` — safe path components, nested stack/notebook folders, atomic note/resource writes.
  - `state.py` — atomic JSON store, run state, note status tracking.
  - `progress.py` / `dashboard.py` — totals and self-contained dashboard.
- `tests/test_core.py` — unit tests for sanitizer, tag paths, Unicode tags, markdown conversion, frontmatter, progress.

Runtime/work files (gitignored, in `work/`): `mcp_tokens.json`, `tool_schemas.json`, `manifest.json`, `state.json`, `progress.json`, `dashboard.html`, `cache/*.json`, pilot state files.

## Live MCP findings (verified)

- MCP exposed 27 tools; key ones used: `search_notebooks`, `search_spaces`, `search_tags`, `search_notes`, `get_note`, `get_attachment`.
- Responses are text-based (not structured JSON payloads in the observed path); parsing uses numbered rows and `Showing N of M (startIndex=...)`.
- `search_notes` supports paging (`maxResults`, `startIndex`); `search_notebooks`/`search_tags` required partitioned querying by substring because paging params were not accepted.
- `get_note` returns title + JSON satellite line + ENML content. Satellite includes `notebookId`, tags (with `parentId`), resources (hash/mime/name/size), tasks.
- `get_attachment(noteId, hash)` returns a temporary download URL; bytes are downloaded and stored locally.
- Rate limits observed; retry/backoff implemented. Some rate-limit responses were short text without error flag and are handled.
- Tag parents recovered from note tag metadata + tag registry. Unicode combining marks preserved in tag normalization.

## Manifest / pilot results

- Manifest totals (live): **1471 notes, 229 notebooks, 24 stacks, 1396 tags** (attachments counted during migration).
- 53 notes had no notebook mapping from MCP; migrated into `Inbox/` (reported as unnamed/no stack where applicable) without inventing metadata.
- Pilot run: representative dry-run across stacks; nested folders, nested tags, attachments exercised; pilot state isolated (`work/pilot_state.json` / `pilot_dashboard.html`).

## Migration execution and issues

1. User completed `auth` (browser OAuth approval). Tokens stored locally in gitignored `work/mcp_tokens.json`.
2. `manifest --refresh` completed successfully.
3. Pilot completed (dry run, no vault writes).
4. Full `run` started but was interrupted by harness/tool timeout (2-minute default) after checkpointing 114 fetched notes; resumed safely.
5. Resumed run fetched all notes and wrote 1000 notes, then failed 471 attachment-bearing notes when the 1-hour token expired. SDK did not persist expiry and attempted browser re-auth mid-run (refresh failed / no callback server in unattended run). Failures were checkpointed.
6. Fixes applied:
   - persist token issue time and restore in-memory expiry for proactive refresh
   - reconnect/retry on closed MCP sessions
   - clearer re-auth error
7. User re-authorized (`auth` again).
8. Run resumed and completed after one transient `MCPError: Server returned an error response` for a single note (`08_Unarvu_Nilai`), which succeeded on the next run.

## Final result

- **Notes:** 1471 / 1471 done, 0 pending, 0 failed
- **Resources downloaded:** 669 files in `_resources/`
- **Verify:** `missing_files: []`, `broken_links: []` (verifier updated to treat resource/file wikilinks with extensions correctly)

## Obsidian visibility issue and fix

User reported notes not visible in Obsidian even though vault path was configured as `C:\Rakesh\AudioWorks\Obsidian`.

Diagnosis:

- Obsidian config showed the open vault was actually `C:\Rakesh\AudioWorks\Obsidian\SathguruTKS` (had `.obsidian`).
- Migrated files were initially written to parent `C:\Rakesh\AudioWorks\Obsidian\`.

User chose option 2 (keep `SathguruTKS` as vault). Action taken:

- Moved 13 migrated top-level folders (including `_resources`) into `C:\Rakesh\AudioWorks\Obsidian\SathguruTKS\`.
- No collisions; did not touch `SathguruTKS\.obsidian` or existing `Welcome.md`.
- Updated `config.json` `vaultPath` to `C:\Rakesh\AudioWorks\Obsidian\SathguruTKS`.
- Re-ran `status` and `verify`: 1471/1471 done, 0 missing, 0 broken links.

## Commands used (representative)

```powershell
python -m pip install -r requirements.txt
python -m evernote_migrate auth
python -m evernote_migrate manifest --refresh
python -m evernote_migrate pilot --limit 10
python -m evernote_migrate run
python -m evernote_migrate status
python -m evernote_migrate verify
```

## Notes / cautions

- `work/mcp_tokens.json` and `.secrets.json` are sensitive/local and are gitignored.
- `work/state.json` is the resume/checkpoint source of truth.
- If Obsidian UI looks stale after file moves, use `Ctrl+P` -> "Reload app without saving" or reopen Obsidian.
- The migrator writes Markdown + resources; original Evernote note content is preserved as converted Markdown/embedded resources, but Evernote-specific features may have conversion limits (encrypted content cannot be decrypted; some internal links may be unresolved if targets were not migratable). Verify reported 0 broken links in this run.
