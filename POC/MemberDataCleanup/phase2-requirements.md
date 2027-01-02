# SUCT Member Management — Phase 2 Requirements (for React + reusable backend APIs)

Phase 1 delivered a clean, provenance-tracked canonical database (`backend/app/schema.sql`), an import/matching pipeline, and a Phase 1 review GUI. Phase 2 builds the **production Member Management application**: a React frontend backed by **reusable backend APIs** that other SUCT modules (donations, visitor/QR, Zoom, Thulir, Gurukulam, accounts) can consume.

> All UI text and stored data are in **English**. Phone numbers are 10 digits (or `+91` + 10 digits, normalised to 10 digits). Raw imports, `.env`, and credentials stay local and out of git.

---

## 1. Architecture

| Layer | Requirement |
|---|---|
| Frontend | React + TypeScript + Vite. Component library optional (e.g. MUI/Ant Design/Tailwind). SPA with role-based navigation, search-first UX, and accessible tables/forms. |
| Backend | Reusable REST API service (FastAPI recommended; Phase 1 already uses FastAPI). Business logic in services; no logic embedded in UI. |
| Database | PostgreSQL for production (Phase 1 seeds the identical schema in SQLite). Use migrations (Alembic or versioned SQL). Keep immutable `person_id` (ULID) + never-renumbered public `member_code` `SUCT-<ORIGIN>-NNNNN`. |
| Integrations | Zoom integrator (general/meditation attendance), QR scanner/visitor check-in, payment/donation import (SBI statement + online gateway), MySQL read connectors for Thulir and Gurukulam. |
| Auth | JWT/OAuth2 login with roles: `admin`, `member_editor`, `reviewer`, `viewer`, `zoom_integrator`, `qr_scanner`. Audit every create/update/merge with actor + timestamp. |

**API conventions**

- JSON over HTTPS; `GET /health`, `GET /stats`; OpenAPI docs at `/docs`.
- Pagination: `?limit=...&offset=...` with `X-Total-Count` header; filtering/sorting via query params.
- Errors: RFC 7807 problem detail (`{type, title, status, detail}`).
- Idempotency: `Idempotency-Key` header for POST endpoints that create records; imports keyed by content hash.
- Every person response includes `person_id`, `member_code`, `origin_code`, `status`, plus linked arrays or expandable links.

---

## 2. Canonical data model (Phase 1 schema, extended in Phase 2)

Core identity & provenance: `person`, `code_sequences`, `person_identifiers`, `person_names`, `person_documents`, `field_provenance`, `import_batches`, `source_records`, `merge_audit`, `review_items`, `match_candidates`.

Participation: `person_roles`, `mounam_sittings`, `session_calendar`, `session_attendance`, `donations`, `subscription_eligibility`, `policy_rules`.

Relationships: `relation_types` (dictionary with inverse/symmetry), `person_relationships` (directed, time-bound, status, `referrer_of` with `referral_program`).

**Overlapping, time-bound roles on one Person** (`valid_from`, `valid_to`, `status`):

- `thulir`, `gurukulam`, `pattarai` (batches 1–5 Tirunelveli; 6–7 Kutralam), `mouna_yogigal` (Magaragam, Tenkasi), `non_pattarai`
- `donor` (online / bank transfer / cash; receipt no + Form 10BE reference)
- `visitor` (QR entry, room booking, event tags)
- `mounam_participant` (1st / 2nd / 3rd sitting via `mounam_sittings`)
- `volunteer`, `staff`, `maintenance_staff`, `trustee`
- Hard-copy applications: `status = 'on_hold'` (not digitised yet)

**Legacy identifiers** in `person_identifiers` (typed namespaces, unique per `(identifier_type, identifier_value)`):

`trust_pattarai_id`, `tirunelveli_id`, `kutralam_id`, `non_pattarai_id`, `mouna_yogigal_id`, `trust_member_id`, `thulir_id`, `gurukulam_id`, `sbi_running_no`, `zoom_ss_id`, `master_application_id`, `np_running_no`, `form_filename_id`.

- Two legacy IDs per person are expected: **trust ID** and **Tirunelveli/Kutralam center ID**.
- Any special-session ID that matches no canonical person is highlighted (`unmatched_id`, `ambiguous_id`, `missing_from_master`).
- Store the **SBI statement name** alongside the **member-data name** in `person_names` (`name_source = sbi_statement | member_data | form_image | center_sheet`).
- Origin code priority for `member_code`: `THU > GUR > PAT > MYG > NPT > DON > VOL > STF > TRS > GEN`, derived from earliest verified date, manually overridable at merge review, **never renumbered**.

---

## 3. Time-dependent rules as data (`policy_rules`)

Rules must be stored as JSON data and evaluated by a single rules service — **no hardcoded dates in UI or controllers**.

| Rule code | Behaviour |
|---|---|
| `annual_donation_special_sessions` | Yearly donation grants special-session eligibility for 12 months (`subscription_eligibility`). |
| `special_session_weekday_from_2027` | Special sessions move from Thursday to Friday effective `2027-01-01`. |
| `non_pattarai_special_sessions` | Non-pattarai attended special sessions earlier, but **not from 2027** (`eligible_from_2027 = false`). |
| `cancelled_sessions` | `session_calendar.status = 'cancelled'` sessions are excluded from attendance and eligibility calculations. |
| `zoom_general_attendance` | General Zoom meditation attendance is ingested from the Zoom integrator (`session_type = 'general'`). |
| `hardcopy_applications_on_hold` | Hard-copy applications are on hold; UI displays an explicit notice. |

Eligibility endpoint must answer: `GET /api/persons/{id}/eligibility?session_date=YYYY-MM-DD&session_type=special` → `{eligible: bool, reasons: [...], rule_codes: [...], valid_until}`.

---

## 4. Reusable API endpoints

### Members & identity
- `GET /api/persons` — filter by `q`, `origin`, `role`, `status`, `city`, `has_donation`, `valid_on` (date for time-bound roles), `limit`, `offset`.
- `GET /api/persons/{person_id}` — full 360 payload: person, identifiers, names, roles, donations, eligibility, attendance, documents, relationships, provenance, source_records.
- `POST /api/persons` — create member; validates phone (10 digits / `+91`), origin code, and optional legacy identifiers.
- `PATCH /api/persons/{person_id}` — field update with provenance row (`field_provenance`); never silently overwrite a conflicting value.
- `GET /api/search-persons?q=` — search name, `member_code`, phone, email, any legacy identifier.
- `GET /api/persons/{person_id}/timeline` — chronological roles, donations, attendance, visits, relationship changes.

### Roles & participation
- `GET|POST|PATCH|DELETE /api/persons/{person_id}/roles` — overlapping time-bound roles (`thulir`, `gurukulam`, `pattarai`, `mouna_yogigal`, `non_pattarai`, `donor`, `visitor`, `mounam_participant`, `volunteer`, `staff`, `maintenance_staff`, `trustee`).
- `GET|POST /api/persons/{person_id}/mounam-sittings` — sitting 1/2/3 with batch dates.
- `GET /api/sessions` / `POST /api/sessions` — `session_calendar` including `status = cancelled`, host, participants, batch.
- `POST /api/zoom/attendance` — bulk sync from Zoom integrator (`session_date`, `session_type=general|special`, attended person IDs/IDs).
- `GET /api/persons/{person_id}/eligibility` — rules-driven eligibility (see §3).

### Donations & receipts
- `GET|POST /api/persons/{person_id}/donations` — `amount`, `donation_date`, `mode` (`online|bank_transfer|cash`), `gateway_ref`, `bank_ref`, `receipt_no`, `form_10be_ref`.
- `GET /api/donations` — filter by date range, mode, receipt/10BE status, centre/batch; export CSV for accounts.
- `POST /api/donations/import-statement` — parse SBI statement rows; produce `sbi_name_match` review items instead of silent linking.

### Relationships
- `GET|POST|DELETE /api/relationships` — directed edges with `relation_types` dictionary (`parent_of/child_of`, `spouse_of`, `grandparent_of/grandchild_of`, `in_law_of`, `cousin_of`, `friend_of`, `referrer_of/referred_by`, `guardian_of/ward_of`, `sponsored_by/sponsor_of`), `valid_from`, `valid_to`, `status`, `referral_program`, `confidence`.
- `GET /api/relation-types` — dictionary including inverse and symmetry flags.
- `GET /api/persons/{person_id}/relationships?direction=both` — with inverse labels resolved.

### Visitor / QR / room booking
- `POST /api/visitors/check-in` — QR token or legacy ID → resolve person (or create visitor stub), record entry timestamp, `facility`, `event_tags`.
- `POST /api/visitors/room-bookings` — person/visitor, room, date/time slot, status; conflict detection.
- `GET /api/visitors/entries` — filter by date, facility, event tag.

### Review, matching & imports (reusable by other modules)
- `GET /api/match-candidates` / `POST /api/match-candidates/{id}/accept|reject` — explainable score + reasons, no silent auto-merge.
- `GET /api/review-items` / `POST /api/review-items/{id}/resolve|dismiss` — queues: `unmatched_id`, `ambiguous_id`, `sbi_name_match`, `master_doubts`, `missing_from_master`, `form_image_no_id`, `relationship_candidate`, `donation_unverified`, `mysql_match_candidate`, `delta_update`.
- `POST /api/merge` / `POST /api/merge/{audit_id}/undo` — full before/after snapshot in `merge_audit`; survivor choice is explicit; member codes never renumbered.
- `GET /api/import-batches`, `POST /api/imports` — idempotent staged imports with content hash, field-level provenance, delta detection.
- `GET /api/documents` — form images vs MASTER (`linked`, `missing_from_master`, `needs_review`).
- `GET /api/policy-rules` — active/time-bound rules.

---

## 5. React screens

1. **Dashboard** — member counts by origin/role, pending review queues, today's sessions and visitor entries, donation totals (receipt / Form 10BE pending).
2. **Member directory** — fast search across name, `member_code`, phone, email, and all legacy IDs; filters for origin, overlapping roles, validity date, city/batch, donation status; bulk export.
3. **Person 360** — tabs for Profile & identifiers (trust ID + center ID + all legacy IDs), Names (member data vs SBI statement), Roles timeline (overlapping, time-bound), Donations & receipts/10BE, Attendance & Mounam sittings, Relationships (list + graph), Form images/documents, Relationships editor, Provenance & source records.
4. **Merge & duplicate review** — side-by-side staged row vs canonical person, score + human-readable reasons, Accept / Reject / Manual merge with survivor picker and Undo.
5. **Review queues** — filterable worklists; resolve to a person, promote a staged row, or dismiss with notes. Highlight unmatched special-session IDs and form images missing from MASTER.
6. **Sessions & eligibility** — calendar with cancelled sessions, Thursday→Friday 2027 rule visible, Non-pattarai exclusion from 2027, Zoom general attendance sync status.
7. **Visitor & QR desk** — scan QR / enter ID, check in, tag event, book room.
8. **Donations & receipts** — record online/bank/cash donations, print receipt, track Form 10BE references, SBI statement reconciliation.
9. **Imports & rules** — batch history, delta re-import results, policy-rule viewer/editor (admin only).

---

## 6. Legacy PHP (`sus_test`), Thulir/Gurukulam & Zoho connectors

- MySQL remains the operational store; the canonical `person` table is the cross-module identity spine. Full 16-table mapping: `php-schema-compatibility.md`.
- **Direct shared key:** PHP `member_details.mbr_appln_id` == MASTER `mbr_appln_id` → `person_identifiers(master_application_id)`; `member_details.mbr_id` == MASTER `mbr_id` (trust/center ID namespace). Other auto-increment IDs are strictly namespaced per table: `thulir_application_id` (`tlr_sch_appln_id`), `thulir_id` (`tlr_id`), `gurukulam_application_id` (`gklm_appln_id`), `php_receipt_no`, `php_visitor_id`, `php_*_unique_id`. Never join table-local integer IDs by bare value.
- Reconciliation order: (1) exact namespaced ID / shared legacy ID, (2) unique 10-digit phone or email + compatible name, (3) hybrid score ≥ threshold, (4) `mysql_match_candidate` review item for a human decision — **never silent auto-merge**.
- Attach `thulir` / `gurukulam` / `pattarai` / `non_pattarai` / `donor` / `visitor` roles in `person_roles` with date/status; map `sus_transaction_details` (Success/Completed only) into `donations` with receipt no, mode, gateway ref; map PHP family/referrer columns into `person_relationships` + `relationship_candidate`. **Form 10BE is a Phase 2 addition** (not in PHP).
- Sensitive PHP fields (`gklm_aadhaar_number`, `tlr_sch_appln_idproof`, `mbr_idproof_opt`, `sus_payee_pan`, bank/photo blobs) are hashed into `person.document_ref` or left in the operational store — never raw in canonical/git. PHP SQL dumps contain live AWS keys and password hashes; ignore dumps in git and rotate exposed credentials.
- **Zoho (later):** stage exports under `ZOHO_*` source codes with `zoho_*` identifier namespaces; same pipeline, no canonical schema change.
- Phase 1 implementation reference: `backend/app/mysql_link.py` + `scripts/run_mysql_link.py --php-schema` (or `--input-json` local export), validated by `scripts/validate_php_schema.py`.

---

## 7. Non-functional requirements & acceptance criteria

- **Privacy**: no PII in git; `.env`, `secrets/`, `data/`, `googledrive/`, `php_app_sqlschema/` ignored. Mask Aadhaar/PAN/document refs in logs and exports. Role-based access control; audit reads of sensitive documents where required.
- **Data quality**: phone 10 digits or `+91`; English-only canonical values; field-level provenance on conflicts; immutable raw source rows (`content_hash`) enabling idempotent delta re-imports.
- **No silent merges**: every match is explainable; merges require human confirmation and are undoable.
- **Performance**: search by name/phone/legacy ID < 300 ms at 50k persons (indexed `normalized_name`, `phone_normalized`, `person_identifiers(identifier_type, identifier_value)`).
- **Acceptance**:
  1. One canonical Person can hold Thulir + Pattarai + donor + visitor roles simultaneously with different date ranges.
  2. Searching any of the two legacy IDs returns the same `member_code`; unknown special-session IDs appear in `unmatched_id`.
  3. Changing a policy rule (e.g. 2027 weekday) changes eligibility output without code changes.
  4. Re-importing an unchanged file creates zero new rows; changing one cell creates a `delta_update` with field provenance.
  5. Every merge can be undone exactly, restoring identifiers, roles, donations, documents, relationships and source links.

---

## 8. Suggested build order for Phase 2

1. **API foundation**: auth, migrations, `/api/persons`, `/api/persons/{id}`, `/api/roles`, `/api/relationships`, `/api/search-persons` on top of the Phase 1 SQLite seed (then switch to Postgres).
2. **Member directory + Person 360** React screens.
3. **Rules service + sessions + eligibility** (including cancelled sessions, 2027 weekday change, Non-pattarai exclusion).
4. **Donations/receipts/Form 10BE + Zoom integrator sync**.
5. **Visitor QR check-in + room booking + event tags**.
6. **Review/merge/imports admin screens + MySQL Thulir/Gurukulam connector**.

## Phase 2 alignment notes (Dec 2026)
- Keep `member_code` immutable; provide trust-ID ordering and multi-batch warnings in the shared API rather than renumbering IDs.
- Expose spiritual approval (`spiritual_status`, `spiritual_batch`) separately from membership status and compute special-session eligibility for the Jan–Dec window from eligibility/donations/ZOOM_SS evidence.
- Support detach/ignore of wrong source rows with manual reattach and idempotent re-import, plus audited volunteer/admin edits (toggleable logging, revert, zip backup/restore) on shared PHP MySQL tables.
