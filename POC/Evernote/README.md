# Evernote → Obsidian migration

See `MIGRATION_DESIGN.md` for the full design and decision history.

## Setup

```powershell
python -m pip install -r requirements.txt
```

## Commands

```powershell
# 1. Authorize (opens browser; one time, or after token expiry)
python -m evernote_migrate auth

# 2. Discover notebooks, stacks/Spaces, tags and note counts; no vault writes
python -m evernote_migrate manifest

# 3. 10-note dry run; uses pilot_state.json/pilot_dashboard.html and writes no vault files
python -m evernote_migrate pilot --limit 10

# 4. Inspect the actual MCP tool schemas used for adaptive calls
Get-Content work/tool_schemas.json

# 5. Full run; resumes automatically after shutdown
python -m evernote_migrate run

# Progress
python -m evernote_migrate status
start work\dashboard.html

# Verify counts, missing files and broken links
python -m evernote_migrate verify
```

Credentials and tokens stay in `.secrets.json` / `work/mcp_tokens.json`, both gitignored.
The vault target is `C:\Rakesh\AudioWorks\Obsidian` (from `config.json`).
