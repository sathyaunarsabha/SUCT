# SUCT Member Management — Phase 1 (Data Consolidation & Cleanup)

Local-only tooling to consolidate multi-source member data into one canonical, provenance-tracked SQLite database with explainable duplicate detection, human-reviewed merges (with undo), and delta re-import. See `phase1-plan.md` for the schema and decisions, and `chat-history.md` for the running decision log.

> Raw imports, `.env`, OAuth secrets, `data/`, `googledrive/`, and `php_app_sqlschema/` are git-ignored; no PII or credentials are committed. See `php-schema-compatibility.md` for the PHP → canonical mapping (and rotate any credentials found in SQL dumps).

## Setup

```powershell
# Python backend (from POC/MemberDataCleanup)
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt

# React frontend
cd frontend
& "C:\Program Files\nodejs\npm.cmd" install
```

Paths for local Excel workbooks can be overridden with `SUCT_DRIVE_ROOT` (default `G:\My Drive`), `SUCT_GDRIVE_DIR` (default `googledrive`, containing the downloaded form-image ZIPs and `Volunteers Database.xlsx`), and `MEMBER_DB_PATH` (default `data/member_cleanup.db`).

## Quick start — browse the GUI

Double-click **`run-gui.cmd`** (or run `.\run-gui.cmd` in PowerShell).
For PowerShell-only use: `powershell -NoProfile -ExecutionPolicy Bypass -File .\run-gui.ps1`

Both start the backend (`8000`) and frontend (`5173`) if not already running and open
`http://127.0.0.1:5173` in your browser. Safe to re-run. Add `-NoBrowser` to skip
opening the browser, or `-Stop` to stop both servers (e.g. `.\run-gui.cmd -Stop`).

## Typical workflow

```powershell
# 1. Stage raw Excel rows (idempotent via content hash)
.\.venv\Scripts\python scripts/run_import.py

# 2. Cluster rows into canonical persons, allocate SUCT-<ORIGIN>-NNNNN codes, generate candidates
.\.venv\Scripts\python scripts/run_matching.py
.\.venv\Scripts\python scripts/validate_m3.py

# 3. Derive roles, attendance, donations, relationships, form-image links and policy rules
.\.venv\Scripts\python scripts/run_enrichment.py

# 4. (Last, when MySQL is available) link PHP sus_test / Thulir / Gurukulam tables
#    validate the shared SQL DDL against the linker, then either read MySQL directly
#    using SUCT_MYSQL_* in .env, or use a local JSON export (both git-ignored)
.\.venv\Scripts\python scripts/validate_php_schema.py
.\.venv\Scripts\python scripts/run_mysql_link.py --php-schema
#    or: .\.venv\Scripts\python scripts/run_mysql_link.py --input-json data/mysql_export.json

# 5. Start backend API (port 8000)
.\.venv\Scripts\python -m uvicorn backend.app.main:app --reload --port 8000

# 6. Start GUI (port 5173, proxies /api and read endpoints to 8000)
cd frontend
& "C:\Program Files\nodejs\npm.cmd" run dev
```

## Tests

```powershell
.\.venv\Scripts\python -m unittest discover -s tests -v
cd frontend
& "C:\Program Files\nodejs\npm.cmd" run build
```

## GUI screens

The local GUI opens on **Members** so you can browse and understand canonical people first; the other tabs support cleanup decisions.

- **Overview** — cleanup health dashboard: canonical counts, pending review/duplicate counts, identity coverage (trust ID, Tirunelveli/Kutralam ID, SBI name), breakdowns by origin/role/batch/review type, donation and form-image status, recent imports, and merge history with Undo. Clicking a bar or stat card opens a pre-filtered Members view.
- **Members** — searchable/filterable/paginated directory (name, member code, phone, any legacy ID; origin, role, batch, status, spiritual status; pending review, trust ID, center ID or multi-batch flags). Sort by **Trust ID number** (`sort=trust_id`) without changing immutable `member_code`; multi-batch persons are flagged with a warning. Each row shows friendly role chips, both legacy ID slots, contact, and pending issues; clicking a member opens Member 360. Backed by `GET /api/directory` and `GET /api/browse-meta`.
- **Person 360** — structured, human-readable profile backed by `GET /api/persons/{id}/profile`: identity header, two legacy ID slots (Trust ID vs Tirunelveli/Kutralam center ID) plus other identifiers, member-data vs SBI-statement name variants, role timeline and chronological story (roles, donations, eligibility, attendance with cancelled sessions, Mounam sittings), grouped relationships + time-bound relationship editor, and collapsible source/provenance/conflict evidence — no raw column dumps.
- **Match review** — side-by-side staged row vs canonical person (with their legacy IDs, roles and names), readable score reasons, Accept (link/merge), Reject, manual merge with survivor choice.
- **Review queues** — `unmatched_id` (special-session IDs matching nothing), `ambiguous_id`, `sbi_name_match`, `master_doubts`, `missing_from_master` (form images), `form_image_no_id`, `relationship_candidate`, `donation_unverified`, `mysql_match_candidate`; plain-language labels, readable payloads and direct link to Member 360; resolve to an existing person, promote a staged row to a new canonical person, or dismiss.
- **Rules & form images** — time-dependent rules as data (`policy_rules`), Zoom session calendar (including cancelled sessions), and form-image vs MASTER check.
- **Edit & admin (inside Person 360)** — edit MASTER `Member` and volunteer fields (alt mobile, blood group, education, occupation, marital/wedding date, spouse/children, prior meditation experience, referred by, referee relation dropdown), add/update/remove roles and dedupe repeated role rows, set `Spiritual Pending`/`Spiritual Active` and spiritual batch, and detach/ignore wrong linked source rows (with match suggestions and manual attach to the correct person). Computed special-session status for the Jan–Dec window is derived from subscription eligibility or ZOOM_SS evidence and drives spiritual-active state.
- **Admin** — toggle portal edit logging (`audit_logging_enabled`, default off) with before/after change log and Revert for supported edits; automatic zip backups of `data/member_cleanup.db` into `data/backups/` every 10 logged edits (configurable) with Restore + confirmation; global role dedupe; and `NewMemberRequestForms_WithoutID` stub import (`spiritual_status=pending` with Non-pattarai / existing-record check).
- **Imports** — batch history and row counts.

Every merge writes a full before/after snapshot to `merge_audit` and can be undone from Overview. No silent auto-merge ever occurs.
