# Member Management — Phase 1 Plan (Data Consolidation & Cleanup)

> Branch: `private/b.rakesh/member-management`
> Date: 2026-12-28
> Scope: Collect data from all sources into one canonical, provenance-tracked member database with duplicate detection, GUI merge review, and delta re-import.
> Stack: FastAPI + SQLite (upgradeable to Postgres), React + Vite + TypeScript.
> Related: `requirements input.txt` (original brief), `chat-history.md` (decisions and conversation log).

---

## 1. Confirmed decisions

| Decision | Choice |
|---|---|
| Phase 1 approach | Seed of the real canonical schema, not a throwaway cleanup script |
| Duplicate matching | Hybrid scoring (deterministic + fuzzy) with human review; no silent auto-merge |
| Delta imports | Immutable raw source records + content hash → new/unchanged/changed → GUI-reviewed field updates |
| Stack | FastAPI + SQLite for Phase 1; React/Vite/TS review UI; under `POC/MemberDataCleanup/` |
| Member ID | Hybrid: immutable internal `person_id` (UUID/ULID) + public `member_code` `SUCT-<ORIGIN>-NNNNN` |
| Origin rule | Earliest verified program/source date, tie-break priority `THU > GUR > PAT > MYG > NPT > DON > VOL > STF > TRS > GEN`, manually overridable at merge review; never renumber |
| Data format | English; phones 10 digits or `+91` prefix |

---

## 2. Source inventory

| Code | Source | Contents / keys | Special handling |
|---|---|---|---|
| `ZOOM_SS` | `G:\My Drive\ZoomSpecialSession\Zoom_Special_Session` | `Summar_*` (2025–2026 special-session summary), `Planning_*` (schedule), batch sheets (`Pattarai-1234`, `Pattarai-5`, …): month columns with `P`/blank = physical attendance, `ID` column, `Amount donated*` columns (date of ₹2,500 donation for 2025 and 2026) | `ID` may be trust or center ID; **unmatched IDs must be highlighted** with name/phone candidates; 2027 sheets/columns imported incrementally later |
| `GUR_MYSQL` | MySQL (Gurukulam 2019 & 2022) | Person records with valid ID | Map source ID to `person_identifiers` |
| `THU_MYSQL` | MySQL (Thulir, multiple tables) | Student records with unique Thulir ID | Reconcile multi-table links to one student |
| `SBI_DONORS` | `G:\My Drive\Members List\UNIQUE DONOR LIST_Apr2025` | Running number, name as per SBI statement, address, Aadhaar/PAN document | Find closest member match; **store both SBI name and member name** (`person_names`); SBI name is the key for matching future bank statements |
| `MASTER` | `G:\My Drive\Members List\MemberDetailsMasterSheet_ThulirGurukulamVolunteerPattarai.xlsx` | `Member` (Pattarai 1–7 with trust ID + `tirunelveli ID`, end columns = spouse/children/etc.), `Non pattarai`, `new members wo id`, `doubts` | **Ignore** `gurukulam 2019` and `gurukulam 2022` sheets; may be outdated; read `doubts` comments during review; parse relationship columns as candidate links |
| `MEMBERS_LIST` | `G:\My Drive\Members List\MembersList.xlsx` | Cleaner trust list: Pattarai 1–7, Non-pattarai, Mouna yogigal; `TirunelveliSheetReference` (yellow cells = matched to trust list); two ID columns per batch sheet | Reconcile with `MASTER`; use yellow-cell markings as matching hints |
| `FORM_IMAGES` | Google Drive folders `1Nn9oEbx3pEYfzASYEBuaMn9uUKuk7rIA`, `1LEdSm4t2hxciNG7_ufMilmhPNsIBhrBA` | Images of submitted membership forms | Parse (OCR + manual verification) and check for data missing from `MASTER` |
| `VOLUNTEERS` | Google Sheet `19H7DngiVBOGNKXplZguD3wAoxguE5Fk70t_o-JAYrGc` | Multiple sheets of different volunteer types | Match against all other sources |

**Import order (revised 2026-12-28 — MySQL last):** `MASTER` → `MEMBERS_LIST` → `VOLUNTEERS` → `ZOOM_SS` → `SBI_DONORS` → `FORM_IMAGES` → `THU_MYSQL` + `GUR_MYSQL` (final step of Phase 1). File-based sources establish canonical persons and legacy IDs first; Thulir and Gurukulam MySQL data is reconciled at the end.

---

## 3. Canonical schema (SQLite)

### Identity & provenance
- `person`: `person_id` (UUID/ULID PK, immutable), `member_code` (UNIQUE, immutable), `origin_code`, `origin_source`, `origin_date`, `full_name`, `normalized_name`, `normalized_name_tokens`, `date_of_birth`, `gender`, `phone_normalized`, `phone_raw`, `email`, `address`, `city`, `status` (`active`/`on_hold`/`merged`/`inactive`), `notes`, `created_at`, `updated_at`
- `person_identifiers`: `id`, `person_id`, `source_code`, `identifier_type` (`trust_id`, `tirunelveli_id`, `kutralam_id`, `thulir_id`, `gurukulam_id`, `non_pattarai_id`, `sbi_running_no`, `form_ref`, …), `identifier_value`, `is_primary_legacy`, `valid_from`, `valid_to`. UNIQUE(`source_code`, `identifier_type`, `identifier_value`) — a legacy ID maps to at most one canonical person; a person may hold many.
- `person_names`: `id`, `person_id`, `full_name`, `name_source` (`member_data`, `sbi_statement`, `form_image`, `center_sheet`), `is_primary`, `document_ref`, `notes`. Keeps SBI-statement name and member-data name side by side.
- `field_provenance`: `person_id`, `field_name`, `value`, `source_record_id`, `observed_at`, `is_current` — field-level source history for conflict resolution.
- `import_batches`: `id`, `source_code`, `file_name`, `file_path`, `imported_at`, `row_count`, `status`
- `source_records`: `id`, `import_batch_id`, `source_code`, `sheet_name`, `row_number`, `external_key`, `raw_json`, `content_hash`, `link_status` (`linked`/`unmatched`/`needs_review`), `person_id` (nullable)
- `code_sequences`: `origin_code` PK, `next_value` — transaction-safe sequence allocation for `member_code`

### Roles, participation & donations
- `person_roles`: `id`, `person_id`, `role_type` (`thulir`, `gurukulam`, `pattarai`, `mouna_yogigal`, `non_pattarai`, `donor`, `mounam_participant`, `visitor`, `volunteer`, `staff`, `maintenance_staff`, `trustee`), `program`, `batch`, `facility`, `status` (`active`, `on_hold`, `completed`, `ended`), `valid_from`, `valid_to`, `source_record_id`, `notes`
- `mounam_sittings`: `id`, `person_id`, `sitting_no` (1/2/3), `batch_date`, `source_record_id`
- `session_attendance`: `id`, `person_id`, `session_date`, `session_type` (`special`, `general`), `facility`, `present` (from `P` cells), `source_record_id`
- `donations`: `id`, `person_id`, `amount`, `donation_date`, `mode` (`online`, `bank_transfer`, `cash`), `gateway_ref`, `bank_ref`, `receipt_no`, `form_10be_ref`, `source_record_id`, `notes`
- `subscription_eligibility`: `id`, `person_id`, `year`, `eligible_from`, `eligible_to`, `donation_id`, `notes` — explicit time-bound rules for special sessions (Thursday→Friday in 2027, cancellations in `session_calendar`, Non-pattarai eligible historically but not from 2027)
- `session_calendar`: `id`, `session_date`, `batch`, `facility`, `weekday`, `status` (`scheduled`/`cancelled`), `notes`

### Relationships
- `relation_types`: `code`, `label`, `inverse_code`, `is_symmetric`, `category` (`family`, `social`, `referral`, `organizational`) — configurable dictionary, no hardcoded enum
- `person_relationships`: `id`, `person_id`, `related_person_id`, `relation_type`, `valid_from`, `valid_to`, `status` (`active`, `historical`, `pending`), `referral_program`, `source_record_id`, `confidence`, `notes`
  - One directed row + inverse rules render correctly from either person's view; `valid_from`/`status` support future relationships (marriage) and ended ones.
  - `referrer_of` links the referrer to the referred person, with `referral_program` context.
  - Relationship hints from `MASTER` end columns are stored on `source_records` and only materialized after both people are merged into canonical persons.

### Review & audit
- `match_candidates`: `id`, `source_record_id`, `candidate_person_id`, `score`, `reasons_json`, `status` (`pending`/`accepted`/`rejected`/`manual`), `reviewed_at`, `review_notes`
- `review_items`: `id`, `item_type` (`unmatched_id`, `delta_update`, `sbi_name_match`, `missing_from_master`, `relationship_candidate`), `source_record_id`, `person_id`, `payload_json`, `status`, `reviewed_at`, `review_notes`
- `merge_audit`: `id`, `survivor_person_id`, `merged_person_id`, `before_json`, `after_json`, `created_at`, `undo_of` — full before/after snapshot for review and undo

---

## 4. Member ID generation

1. **At canonical person creation** (after duplicate review accepts a new person), in one DB transaction:
   - Determine `origin_code` from earliest verified program/source date using the confirmed priority; allow manual override in the merge UI. Use `GEN` when no dated program evidence exists.
   - Allocate `next_value` from `code_sequences` for that prefix and format `SUCT-<ORIGIN>-<NNNNN>` (5 digits zero-padded, auto-extends past 99999).
   - Generate `person_id` (UUIDv7/ULID, monotonic and sortable by creation time).
   - Store every legacy ID from the contributing source records in `person_identifiers`.
2. **On merge:** survivor keeps both `person_id` and `member_code`; the merged person's `member_code` and all legacy IDs move into `person_identifiers` as aliases so old references still resolve. No renumbering, no gaps filled.
3. **QR codes:** encode `member_code` (or `person_id`) — both are immutable; QR is generated in Phase 2 but the identifier is fixed now.
4. **Unmatched legacy IDs:** if a `ZOOM_SS` `ID` (or any source ID) is not found in `person_identifiers`, create a `review_items` row of type `unmatched_id` with top name/phone match candidates for human decision.

---

## 5. Matching & review workflow

**Normalization:** casefold, collapse whitespace/punctuation, strip titles, normalize phone to 10 digits (strip `+91`, spaces, hyphens), parse dates, tokenize names.

**Blocking keys (candidate generation):** exact normalized phone; exact email; exact legacy ID (any `identifier_type`); first/last name + DOB; name + phone suffix; soundex/phonetic code of surname + city.

**Scoring (hybrid, explainable):** legacy ID exact +60; phone exact +35; email exact +25; exact full name +20; fuzzy name similarity (Levenshtein / Jaro-Winkler, up to +20); DOB match +15; address/city +8; family/referral link +5; conflicting DOB/document −15. Each candidate stores `reasons_json` (e.g., "same phone, name similarity 0.91").

**Thresholds:** ≥ 70 → "likely same person" (review queue); 40–69 → "possible match" (review queue, lower rank); < 40 → not suggested. **No silent auto-merge** — every acceptance is explicit with an audit snapshot and undo.

**GUI screens (React/Vite/TS — browse-first redesign, 2026-12-30):**
0. Members directory + Overview health dashboard — searchable/filterable canonical member list, two legacy ID slots, role chips, pending flags, identity coverage, and breakdowns by origin/role/batch/review type. Read-only endpoints in `backend/app/browse.py`: `/api/browse-meta`, `/api/overview`, `/api/directory`, `/api/persons/{id}/profile`.
1. Imports dashboard — batch history, row counts, new/unchanged/changed/unmatched breakdown.
2. Match review — side-by-side records, score breakdown, Accept / Reject / Merge manually / Keep separate (creates `unmatched_id` review item if relevant).
3. Merge diff — field-level before/after with provenance, choose survivor values per field, undo.
4. Delta review — changed rows from re-imports (including future 2027 columns) with suggested field updates.
5. SBI donor name review — proposed closest member + SBI name vs member name side by side.
6. Unmatched IDs queue — highlighted IDs from `ZOOM_SS` and other sheets.
7. Relationship editor — add/edit family, social, referrer links with dates/status.
8. Person 360 — all identifiers, names, roles, attendance, donations, relationships, provenance.

---

## 6. Build milestones

1. **M1 — Project scaffold + schema:** FastAPI app, SQLite schema/migrations, config, `.gitignore` for local data/imports.
2. **M2 — Import framework:** source registry, raw-row hashing, `import_batches`/`source_records`, normalization utilities, CSV/Excel/MySQL importers.
3. **M3 — Matching + ID allocation:** blocking/scoring, `match_candidates`, `person_identifiers`, `code_sequences`, `member_code` generation.
4. **M4 — Review API + React GUI:** match review, merge with undo, delta review, unmatched-ID queue, SBI name review, relationships.
5. **M5 — Source-by-source ingestion & reconciliation:** import (a)–(h) in order, resolve `doubts` comments, form-image parsing/gap check with `MASTER`.
6. **M6 — Validation reports + Phase 2 spec:** duplicate/unmatched/consistency reports, then write the requirements spec for the friend.

---

## 7. Open questions / prerequisites

- **Local Excel sources reachable now:** `G:\My Drive\Members List\` (3 workbooks), `G:\My Drive\ZoomSpecialSession\Zoom_Special_Session.xlsx` + `Attendence\` / `Understanding_Sharing\`.
- **Google Drive sources (`FORM_IMAGES`, `VOLUNTEERS`) deferred to later in Phase 1:** OAuth verification was requested by Google; `scripts/gdrive_fetch.py` is ready to use once verification/service account is set up, or use local shortcut/ZIP downloads into `G:\My Drive`.
- **MySQL sources (`THU_MYSQL`, `GUR_MYSQL`) are the last step of Phase 1:** need connection details then.
- Which `doubts` sheet comments need business rules before import?
- Are form images PDFs/JPGs, and is OCR acceptable with manual verification, or should they be entered manually?
- Confirm that raw imports (containing PII) stay local under an ignored folder and never get committed to git.

---

## 8. Observed local Excel structure (2026-12-28)

Inspected with `scripts/inspect_excel.py` (headers only; no personal data copied into git).

**`MemberDetailsMasterSheet_ThulirGurukulamVolunteerPattarai.xlsx`**
- `Gurukulam 2019`, `Gurukulam 2022` — **ignore** (their data comes from `GUR_MYSQL` at the end).
- `Member` — header row 1: `mbr_appln_id`, `Tirunelveli ID or Kutralam ID`, `mbr_id`, `mbr_fname`, `mbr_lname`, `mbr_gender`, `mbr_email`, `mbr_comm_address`, `mbr_primobile`, `mbr_altmobile`, `mbr_photo`, `mbr_dob`, `mbr_bloodgrp`, `mbr_eduqual`, `mbr_occupation`, `mbr_marital_status`, `mbr_wedddate`, `mbr_idproof_opt`, `mbr_children1_name`, `mbr_children1_dob`, `mbr_children2_name`, `mbr_children2_dob`, `mbr_applydfor`, `mbr_priormediexp`, `mbr_status`, `mbr_date_received`, `mbr_refered_by`, `mbr_referee_rel`, `Spouse name`, `Spouse ID`, `3rd Children`, `dob of 3rd child`. Contains batch separator rows (e.g. "PATTARAI - 1") and sample/dummy rows to filter.
- `Non Pattarai` — same base columns with `mbr_id` = `NP-...`; no center ID column.
- `New Members wo ID` — same base columns plus `Remarks` (e.g. "Found in New members folder in Google drive").
- `Doubts` — free-text compiler notes; read fully before writing import rules.

**`MembersList.xlsx`**
- `Summary`, `Pattarai1`–`Pattarai7`, `NonPattarai`, `Mounigal`, `TirunelveliSheetReference`.
- Batch sheets: `Sl.No`, `Name` (often `Name , Place`), `Phone Number`, trust ID (`SUS ID No.` / `ID.No` / `ID.No (SUST)`), center ID (`TIRUNELVELI ID` / `Courtrallam ID`; absent for Pattarai7).
- `NonPattarai`: `Sl No`, `NAME`, `PHONE NUMBER`, `ID NO.`, `Mouna Yogigal`, `Zoom Individual session`.
- `Mounigal`: `s`, `NP_No.`, `NAME`, `ID` (`MY-...`), `CONTACT_NO`, `Group leader`.
- `TirunelveliSheetReference`: multi-block layout with header at row 2 and 5 batch blocks side by side; **yellow background cells indicate matched rows** — read cell fill color on import.

**`UNIQUE DONOR LIST_Apr2025.xlsx`**
- `DONOR NAME` (header at row 3, 546 rows): `SL.NO`, `DONOR NAME`, `DONOR ADDRESS`, `DOCUMENT NO.`.

**`Zoom_Special_Session.xlsx`** (single workbook, not a folder)
- Sheets: `Summary_2025`, ` Summary_2026` (note leading space), `Planning_2026`, `Pattarai-1234`, `Pattarai-5`, `Pattarai-6`, `Pattarai-7`, `Mouna Yogigal`, `Non Pattarai`, `Final List`, `Exceptions`, `Planning_2025`.
- Batch sheets: `S.no`, `NAME`, `ID`, `CONTACT_NO`, `Amount Donated/Date (2025-2026)`, `Amount Donated/Date (2024-2025)`, `Donated Account Name & Address`, `Donated Account Contact`, `Donated Account Aadhar`, `Donated Account PAN`, followed by **variable month/date columns** (date values like `2024-11-24`, labels like `NOV (2,3)`, `OCT-2024 (5,6)`, `OCT26 & 27`, `March 1,2,3`) with `P`/`D`/`-` markers, and `Remarks`.
- Donation cells hold dates or `2500/DD.MM.YYYY` or `Donated/DD.MM.YYYY` — needs flexible date parsing.
- `Final List`: grid of (Name, ID) pairs across columns; `Exceptions`: `Sl. No`, `Memeber name`, `Contact Number`, `Pattarai name`, `ID`, `Reasons mentioned`, `Contacted by`, `Decision`.

---

## 9. Implementation status

- **M1 (scaffold + schema): done.** FastAPI app in `backend/app/` (`config.py`, `database.py`, `schema.sql`, `main.py`), 18 tables initialized, `relation_types` seeded; `/health`, `/stats`, `/schema/tables` endpoints. Local `.gitignore` protects `.env`, `secrets/`, `data/`, `.venv/`.
- **M2 (import framework): done.** `backend/app/normalize.py`, `importer.py`, `source_config.py`; `scripts/run_import.py`, `scripts/db_stats.py`, `tests/test_normalize.py`. Staged all 4 local Excel workbooks into `source_records` with content hashes (idempotent re-import), yellow-cell match detection, and `Doubts` notes as review items. Current DB: 3,750 raw rows, 19 `master_doubts` notes, 126 `yellow_cell_match` highlights, 22 `exception` highlights, 4 import batches.
- **M3 (matching + ID allocation): done.** `backend/app/ids.py` (ULID, origin rule, transaction-safe `code_sequences`), `parsing.py` (per-source field/identifier extraction), `matching.py` (blocking + explainable scores), `pipeline.py` (union-find clustering, ID resolution, canonical person creation, candidate generation), `scripts/run_matching.py`, `scripts/validate_m3.py`; read endpoints `/persons`, `/match-candidates`, `/review-items`. Current DB: **1,868 canonical persons** (`PAT` 718, `DON` 543, `NPT` 497, `MYG` 83, `GEN` 27), **2,596 legacy identifiers**, **1,045 review candidates** (8 ≥70, 17 55–69, 1,020 40–54), **279 `ambiguous_id`**, **16 `unmatched_id`**, **542 `sbi_name_match`** suggestions; 0 duplicate member codes, 0 duplicate identifier keys, 0 orphan links.
- **M4 (review API + React GUI): done.** `backend/app/review.py` (`/api/persons/{id}`, `/api/search-persons`, `/api/persons/from-source/{source_record_id}`, `/api/merge`, `/api/merge/{audit_id}/undo`, `/api/merge-audit`, `/api/match-candidates/{id}/accept|reject`, `/api/review-items/{id}/resolve|dismiss`, `/api/relation-types`, `/api/relationships`, `/api/import-batches`), CORS + review router wired in `main.py`, `merge_audit.merged_person_id` FK removed with auto-migration so historical merges survive person deletion; `frontend/` React + Vite + TS GUI (`Overview`, `Match review`, `Review queues`, `Person 360 & relationships`, `Imports`) with production build verified and 14 Python tests (normalize, review, API) passing.
- **M5 (source-by-source ingestion & reconciliation): done (except live MySQL data).**
  - `VOLUNTEERS` (`googledrive/Volunteers Database.xlsx`): staged 113 rows across 4 sheets + 5 requirement notes; section-header/noise rows filtered; `volunteer` roles and email/phone matching added.
  - `FORM_IMAGES` (2 downloaded Google Drive ZIPs, 293 images/PDFs): staged metadata only (never create unnamed persons); `extract_form_ids()` parses all legacy IDs + name hints from filenames, reconciles each ID against canonical `person_identifiers`, stores links in new `person_documents`, raises `missing_from_master` / `ambiguous_id` / `form_image_no_id` review items, and suggests `spouse_of` links when two resolvable IDs appear in one filename.
  - `backend/app/enrichment.py` + `scripts/run_enrichment.py`: populates `person_roles` (pattarai/non_pattarai/mouna_yogigal/volunteer/donor), `session_calendar` (Planning 2025/2026 incl. cancelled), `session_attendance` (P/D markers), `donations` + `subscription_eligibility`, MASTER-derived `person_relationships` + `relationship_candidate` review items, and time-dependent `policy_rules` as data (7 rules).
  - `backend/app/mysql_link.py` + `scripts/run_mysql_link.py`: ready connector for Thulir/Gurukulam MySQL tables — namespaces `thulir_id` / `gurukulam_id` in `person_identifiers`, `thulir`/`gurukulam` roles in `person_roles`, exact legacy-ID + hybrid score matching, `mysql_match_candidate` review items (no silent auto-merge). Accepts a local JSON export (`--input-json`) or direct MySQL read (`--live` with `pymysql` + `.env`).
  - Review API extended with `/api/policy-rules`, `/api/session-calendar`, `/api/documents`; Person 360 adds eligibility, attendance and documents; new **Rules & form images** GUI tab; 17 Python tests pass and frontend build succeeds.
- **M6 (validation reports + Phase 2 spec): done.** `scripts/validate_m5.py` reports 0 orphans, 0 unnamed persons, 0 duplicate codes/identifier keys, 0 invalid relationships; `phase2-requirements.md` written for the friend to build the React frontend + reusable backend APIs.
- **PHP `sus_test` schema compatibility (2026-12-29):** validated `php_app_sqlschema/02-sus_test.sql` (16 tables) against the canonical design; documented in `php-schema-compatibility.md`. Critical finding: `member_details.mbr_appln_id` == MASTER `mbr_appln_id` (`master_application_id`) and `mbr_id` == MASTER `mbr_id` (trust ID) — exact shared keys. Thulir (`tlr_scholarship_application` → `thulir_details`) and Gurukulam (`gurukulam_application`) use table-local auto-increment IDs with no trust/center ID → strict namespaces + exact contact key / hybrid score + `mysql_match_candidate` review. `backend/app/mysql_link.py` upgraded for all 6 person/payment/visitor PHP tables; `scripts/validate_php_schema.py` checks all expected columns; 21 tests pass. `php_app_sqlschema/` is git-ignored because the dump contains live AWS keys and user password hashes.
- **Browse-first UI redesign (2026-12-30):** per user direction ("Browse & understand members"), added `backend/app/browse.py` and redesigned `frontend/` — Members directory (filters, pagination, role chips, two legacy IDs, pending flags), Overview cleanup health dashboard, structured Person 360 (identity, timeline, grouped relationships, conflicts/provenance, collapsible raw source rows), and readable review context in Match review / Review queues. `run-gui.ps1 -Stop` now also stops child/orphan server processes. 22 tests, frontend build, `validate_m5.py`, and `validate_php_schema.py` pass.
- **Last Phase 1 step (pending user data):** run `scripts/run_mysql_link.py --php-schema` (or `--input-json`) once MySQL connection details / data export are provided; Zoho export will follow the same staged pipeline later.

## Member edit / review / admin additions (Dec 2026)
- `person` now carries editable MASTER Member + volunteer fields (`alt_phone`, `blood_group`, `education`, `occupation`, `marital_status`, `wedding_date`, `spouse_name`, `children_names`, `prior_meditation_experience`, `referred_by`, `referee_relation`, `profile_json`) and a separate `spiritual_status` (`none/pending/active/rejected/on_hold`) + `spiritual_batch`.
- Special-session-enabled is computed for the Jan–Dec window from `subscription_eligibility` or non-ignored `ZOOM_SS` evidence (not a stored role); eligibility or ZOOM_SS evidence makes a person spiritually active.
- `member_code` stays immutable; directory sorting by trust ID (`sort=trust_id`) uses `person_identifiers` as the sort key, and persons in multiple batches are flagged (`multi_batch` / `multi_batch_warning`).
- `source_records` has `ignored`, `ignore_reason`, `detached_at`, `manual_person_id`, `manual_member_code`. Detaching a wrong row removes its roles/provenance, skips it in matching/enrichment, and preserves the ignore on re-import; manual attach restores evidence for the correct person.
- `app_settings` holds `audit_logging_enabled` (default off) and `auto_backup_every_edits` (default 10). `change_log` stores before/after portal edits with revert support; zip backups go to `data/backups/` and restore makes a safety backup first.
- `NewMemberRequestForms_WithoutID` stubs are created with `spiritual_status=pending` and a review item noting any existing/Non-pattarai matches.
