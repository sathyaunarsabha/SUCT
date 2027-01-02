# Chat History — Member Management (Sathya Unar Charitable Trust)

> Running conversation log for the Member Management module (Phase 1: data cleanup; Phase 2: requirements spec for handoff).
> Append new exchanges chronologically below. Keep secrets/personal data out of this file.
> Date started: 2026-12-25
> Workspace: `C:\Rakesh\SUS_Github\SUCT\POC\MemberDataCleanup`
> Branch: `private/b.rakesh/member-management` (based on `origin/trunk` @ `82f30a1`)

---

## 1. User — Create a feature branch

> lets create a new git feature branch for member mangement.

### Assistant
- Checked git state: on `private/b.rakesh/zoomscheduler`, with uncommitted changes to `POC/MemberDataCleanup/requirements input.txt`.
- Asked the user to choose branch name/base; user chose **`private/b.rakesh/member-management` from `trunk`**.
- Created the branch from local `trunk` (`994bc54 Rename folder (#7)`); uncommitted `requirements input.txt` edits carried over.
- Noticed an untracked `POC/AudioTranscription/GeminiAPI/WebApp-Translate/WebApp-Translate/.env`.

### User — Missing AudioTranscription folders / merged to trunk

> I see there are no files under audio transcription. i had two folders with different pocs. i had merged from to trunk.

### Assistant
- Investigated: local `trunk` was stale at `994bc54`, while `origin/trunk` was at `82f30a1 Merge Zoom participants POC into trunk (#10)` and included `f5f4c65 Add Gemini audio transcription POC and ignore local .env files (#9)`.
- `f5f4c65` added both POC folders (`POC/AudioTranscription/GeminiAPI/` and `POC/AudioTranscription/SpeechToText_AI/`) and enabled `.env` in `.gitignore`; stale `trunk` lacked both, which also explained the untracked `.env`.
- User chose: reset `private/b.rakesh/member-management` onto `origin/trunk`.
- Stashed `requirements input.txt` edits, ran `git reset --hard origin/trunk`, reapplied the stash. Both POC folders now present; `.env` ignored.

### User — Fast forward local trunk

> fast forward local trunk

### Assistant
- Fetched `origin/trunk` and fast-forwarded local `trunk` to `82f30a1`. Still on `private/b.rakesh/member-management` at `82f30a1`, with `requirements input.txt` edit intact.

---

## 2. User — Requirements (initial brief)

> Lets begin.
> My friend is working on different modules of a suite for a NGO (Sathya Unar Charitable Trust).
>
> As part of that, I am going to build the member management module.
>
> I will first share the requirements for this module.
>
> Lets prepare a plan and you can suggest me the options.
>
> I want to do it in two phases. First I want to collect data from different sources and make a clean data base. For this I will need inport facilities, duplicate detection and matching of records, ability to review the merges in gui. In future if I get updated data from a particular source I want to import the delta or detect new information from that source and review it in gui and then add it to data base.
>
> In phase 2 I want to create a requirement specification that I can share to my friend, who will add it to his efforts and vibe code the module to manage member information.
>
> Based on architecture discussions I had with my friend, we want to maintain the member management module in such a way that it has a react front end for various management functionalities and a backend APIS that can be reused by other modules as well.
>
> I will now share you more information now that can help to understand what kind of data sources and information we are talking about.
>
> our NGO trust runs multiple programs like Thulir (scholarship program for undergraduation and above), Gurukulam (value education and personality development), Pattarai(Deep spiritual programs) , Mouna yogigal, Zoom general meditations (free meditation sessions) , special meditations (paid - once a week for registered participants, they can be people who are in pattarai)
>
> There are also some members who are called "Non pattarai", they are people who were not part of pattarai but wanted to participate and learn mediations. So we allocated ID numbers for them and they are joining zoom general meditations.
>
> Pattarai batches are following
> pattarai 1 in tirunelveli
> Pattarai 2 in tirunelveli
> pattarai 3 in tirunelveli
> pattarai 4 in tirunelveli
> pattarai 5 in tirunelveli
> pattarai 6 in kutralam
> pattarai 7 in kutralam
>
> Mouna yogigal is a meditation batch that is happening in magaragamm, magaragam is our own facility in tenkasi. It is similiar to pattarai batches.
>
> In all these batches, the participants will attend the classes in weekends in the facility directly with our Guru.
>
> There are also donors of our trust (both online, bank transfer and cash donors)
>
> The are some scenarios that can help explain the membership characteristics of our trust.
>
> A thulir student, may become a donor in future. Or become interested in spiritual program and can be allwed to join zoom session or become part of future batches.
> A donor can follow the same trend and become interested in spritiual aspects and reqeust to be part of a batch or become part of non pattarai.
>
> We received hard copy of member ship forms, many of whose applications to participate in spiritual program is not accepted and kept on hold.
> Because our facility has not scaled right now, we can handle only limited participants. At future date these membership forms may be looked at and accepted for non pattarai or future batch who can visit magaragam and attend the program.
>
> Magaram has visitors - some are office staff, some are maintainance staff. Their information also needs to be maintained
>
> Visitor management - any visitor to magaragam, should be able to show their QR code and enter the facility.
>
> Event management - Magaragam has many events. Some events are for thulir students for a routine interaction or anniversary celebration etc. Some events are for gurukulam course. Some events are for all like gurupoornima celebration or new year celebration. Some events are called as Mounam which are deep silence programs which last typically for 1 week for selected members from pattarai / mouna yogigal.
> We need to maintain if a member participated in a mounam batch. They will have first sitting (first level 1 week program) follwoed by second and third sitting.
>
> Any member participation to these events is tracked via visitor management.
> When a person's qr code is scanned, we should have option to allow them to book rooms and tag them towards to a live ongoing event on that particular date.
>
> We also need to maintain attendence of memebrs in zoom general meditations using the zoom integrator that helps to fetch the meeting attendence information and special meditations
>
> If a memmber has donated (as a NGO providing a paid service is still in a grey area, we dont have GST, but we have licence for magaragam facility) for yearly subscription amount then they are allowed in the special sessions.
> For each pattarai the special session is schedule during one day in a week . typically it was thursdays, but from 2027 it will be fridays. some months may have some sessions cancelled.
> From 2027 non pattarai will not have special sessions. But they had special sessions earlier.
>
> We need to maintain donor information and when the donor logs in to our portal they will be able to see the receipts to their donations and the corresponding form10BE that is generated by our auditing team.
> the donor information comes in from our online payment gateway as well as from direct transfers to our bank account. Some donor information is maintained in a excel format which needs to be imported.
>
> A member can be thulir, gurukulam, donor, visitor (non member or member who has come for visit to magaragam for any event), mounam participant, mouna yogi or pattarai / non pattarai member, staff / maintanance staff, trustee
>
> If you understand this so far, then I will share the data sources information for phase 1 and further requirements for phase1. you can give me recomendations / options and then we can proceed with next steps.

### Assistant — Understanding + recommendations/options

**Understanding**
- **Two phases:** Phase 1 = data consolidation/cleanup (imports from multiple sources, duplicate detection/matching, GUI merge review, delta/re-import with GUI review before changing the canonical DB). Phase 2 = requirements spec for the friend to build the full member management module (React frontend + reusable backend APIs).
- **Core domain idea: one Person, many time-bound roles.** A person is not "a Thulir student" or "a donor" — they can be several at once and move between them over years (Thulir → donor → Non-pattarai → Pattarai batch), with hard-copy applications sitting **on hold** until capacity allows. Canonical `Person` + separate role/enrollment records:
  - Programs: Thulir, Gurukulam, Pattarai (batches 1–5 Tirunelveli, 6–7 Kutralam), Mouna yogigal (Magaragam, Tenkasi), Non-pattarai (locally assigned IDs for Zoom general meditations)
  - Donor: online gateway, bank transfer, cash → receipts + Form 10BE documents visible in a donor portal
  - Mounam participant: 1st / 2nd / 3rd sitting (1-week deep silence programs)
  - Visitor + QR entry, event tagging, room booking
  - Staff / maintenance staff, trustee
- **Time-sensitive rules to store as data, not hardcoded assumptions:** special-meditation eligibility tied to yearly subscription donation; weekly day shifting Thursday → Friday in 2027; cancelled sessions; Non-pattarai eligible historically but not from 2027; Zoom general + special meditation attendance via existing Zoom integrator.

**Recommendations (with options)**
1. **Phase 1 as seed of the real schema, not a throwaway cleanup script (recommended):** design `Person`, `PersonRole`/`Enrollment`, `SourceRecord` (immutable raw import), `ImportBatch`, `MatchCandidate`, `MergeAudit` now; Phase 2 adds events, QR check-in, room booking, donor portal. Alternative: one-off cleanup in spreadsheets/Python + clean CSV/spec (faster, loses provenance and delta re-import).
2. **Hybrid matching, never silent auto-merge (recommended):** deterministic blocking + scoring (normalized phone, email, allocated IDs, name+phone/DOB/address, Tamil/English transliteration variants, fuzzy name scoring); every candidate pair gets a score + reasons and lands in a review queue (accept / reject / manual merge) with audit log and undo. Alternatives: SQL-only rules (simpler) or ML dedupe (`dedupe`/`recordlinkage`, better recall, needs labeled data).
3. **Delta imports via provenance + content hash (recommended):** keep each source's external key and raw-row hash; re-import classifies new / unchanged / changed; changed rows produce *suggested field updates* for review with field-level provenance (source + date), avoiding last-import-wins.
4. **Tech stack aligned with existing repo:** recommended FastAPI + SQLite (upgradeable to Postgres) + React/Vite/TypeScript, matching `POC/Zoom` (FastAPI Zoom integrator) and `POC/whatsapp-api/donation-app`; Python eases data cleaning/scoring. Alternatives: Node/Express + Prisma + React (matches `POC/DockerContainer_experiment/backend/modules/membermanager/`) or Python + Streamlit dashboard (fastest Phase 1 review tool, less reusable).
5. **Location & data safety:** keep Phase 1 under `POC/MemberDataCleanup/` with the Phase 2 spec as markdown there; keep raw imports and `.env` local/ignored; only anonymized samples + schema/code in git (member/donor PII).

**Asked the user to share next**
1. Data sources for Phase 1 (file types, row counts, sample anonymized column headers).
2. Identifier formats (Non-pattarai IDs, Pattarai batch IDs, gateway/bank refs) and whether sources share keys.
3. Data quality realities (Tamil vs English names, phone formats, missing phones, duplicate patterns, history depth).
4. Preference on stack/location (default: FastAPI + React + `POC/MemberDataCleanup/`).

No code has been written yet; waiting for data-source details.

---

## 3. User — Save chat history

> save chat history to a new .md file which we will use for storing chat history.

### Assistant
- Created this file (`POC/MemberDataCleanup/chat-history.md`) as the running chat-history log, following the repo's existing `AudioProcessing/docs/chat-history-catalog-planning-2026-04-10.md` convention.
- Future exchanges will be appended here as dated sections.

---

## 4. User — Decisions, Phase 1 data sources, member ID & relationships (2026-12-28)

### Decisions confirmed by user
1. Phase 1 = seed of the real schema (not throwaway cleanup).
2. Hybrid scoring + human review for duplicate matching.
3. Delta imports via provenance + content hash.
4. FastAPI + SQLite for Phase 1; React/Vite/TS UI; Phase 1 under `POC/MemberDataCleanup/`.
5. Data is all in English; phone numbers are 10 digits or `+91`-prefixed; shared keys exist (trust ID + Tirunelveli/Kutralam center IDs), otherwise match on name/mobile.

### Phase 1 data sources shared
- **(a) `G:\My Drive\ZoomSpecialSession\Zoom_Special_Session`** — Excel sheets: `Summar_*` (2025/2026 special-session summary), `Planning_*` (schedule), and batch sheets like `Pattarai-1234` (batches 1–4 combined), `Pattarai-5`, etc. Month columns (Oct-2024, etc.) with `P`/blank = present at physical session at the corresponding facility. `ID` column = one of the allocated IDs (trust or center). People with two IDs exist; if an ID here doesn't match any known ID, it must be highlighted. `Amount donated*` columns record the date ₹2,500 was donated (two columns for 2025 and 2026; 2027 to be added later as incremental import).
- **(b) Gurukulam 2019 & 2022** — MySQL database; each person has a valid ID.
- **(c) Thulir students** — MySQL database with multiple tables; each student has a unique Thulir ID.
- **(d) `G:\My Drive\Members List\UNIQUE DONOR LIST_Apr2025`** — SBI bank transfer donors (NEFT/RTGS/ATM/bank deposit): running number, name as per SBI statement, address, document (Aadhaar/PAN). Must be matched to member data, find closest match, and store **both** the SBI-statement name and the member-data name (SBI name used later to identify donors from statements). Previously manual; to be automated after consolidation.
- **(e) `G:\My Drive\Members List\MemberDetailsMasterSheet_ThulirGurukulamVolunteerPattarai.xlsx`** — master physical-form details. Ignore `gurukulam 2019` and `gurukulam 2022` sheets. `Member` sheet = Pattarai 1–7 with `tirunelveli ID` column (Tirunelveli for batches 1–5, Kutralam for 6–7); trust ID also present; either may be blank; may not be the latest list. End columns capture relationship links (spouse, children, etc.). `Non pattarai` sheet = non-pattarai members. `new members wo id` = form submitters with no ID yet (interested in spiritual program / future). `doubts` sheet = compiler's comments, must be understood/incorporated.
- **(f) `G:\My Drive\Members List\MembersList.xlsx`** — cleaner list of Pattarai 1–7, Non-pattarai, Mouna yogigal maintained by the trust, plus `TirunelveliSheetReference` sheet where yellow cells are matched with the trust's list. Each batch sheet has both trust ID and Tirunelveli/Kutralam ID. Must be matched with (e).
- **(g) Google Drive folders** (`1Nn9oEbx3pEYfzASYEBuaMn9uUKuk7rIA`, `1LEdSm4t2hxciNG7_ufMilmhPNsIBhrBA`) — images of submitted forms; need to parse and check whether any form data is missing from (e).
- **(h) Google Sheet volunteers** (`19H7DngiVBOGNKXplZguD3wAoxguE5Fk70t_o-JAYrGc`) — multiple sheets of different volunteer types; may overlap previous lists; need matching.

### New requests
- Create a **unique member ID** for each member; recommend options; ID should indicate origin (Thulir, Gurukulam, etc.).
- Maintain **relationships between members**, including future relationships (e.g., marriage), common family relations (son/daughter, grandson, in-law, cousin, friend), and **referrer** (someone who referred another person for a spiritual or other program).

### Assistant — Recommendations for member ID & relationships

**ID design constraints:** legacy IDs already exist from multiple parallel teams (trust ID, Tirunelveli ID, Kutralam ID, Thulir ID, Gurukulam ID, Non-pattarai ID, SBI running number); one person can hold two or more; origin can be multi-source; ID must stay stable when roles change (Thulir → donor → Pattarai), be usable in APIs/shared with other modules, on QR codes, and in Excel/paper forms; unmatched legacy IDs must be highlightable.

**Options recommended:**
1. **Origin-prefixed sequential code** — `SUCT-THU-000123`, `SUCT-GUR-000045`, `SUCT-PAT-001234`, `SUCT-NPT-000567`, etc. Simple, human-readable, conveys origin at a glance, QR/Excel friendly; downside: multi-origin ambiguity and no separate opaque API key.
2. **Origin + year + sequence** — `SUCT-THU-2019-00042`. Adds cohort/vintage context; longer and needs a firm rule for which date/year counts as origin.
3. **Opaque surrogate (UUID/ULID) + separate `origin_code` attribute** — unambiguous forever, ideal for APIs/joins; downside: origin not visible in the ID itself, awkward on paper forms.
4. **Hybrid (recommended):** immutable internal `person_id` (UUID/ULID, used by all APIs, relationships, QR) **plus** a human-readable `member_code` `SUCT-<ORIGIN>-<NNNNN>` (optionally with year) assigned once at canonical-Person creation and never renumbered. Origin determined by earliest verified program/source date with documented priority (Thulir > Gurukulam > Pattarai > Mouna yogigal > Non-pattarai > Donor > Volunteer > Staff > Trustee > General), with manual override at merge review; `GEN`/`MULT` for genuinely ambiguous origins. All legacy IDs preserved in `person_identifiers (source, identifier_type, value)` with uniqueness checks; special-session IDs that match nothing are flagged for review with name/phone candidates. Never encode mutable facts (batch, city, donation status, relationships) in the ID.

**Relationship model recommended:** separate `person_relationships` table `(person_id, related_person_id, relation_type, valid_from, valid_to, status, source_record_id, confidence, notes)` with a configurable relation-type dictionary holding `inverse_code`/`symmetry` (e.g., parent_of ↔ child_of, spouse_of symmetric), so one directed row renders correctly from either person's view. Date/status fields support future or ended relationships (marriage, divorce, pending). Include non-family relations (`referrer_of` with referral program/date context, `friend_of`, etc.). Parse relationship columns in (e) into candidate links on source records and resolve them only after duplicate merges; use family/household links as a matching signal but never as an auto-merge trigger.

### User decisions (2026-12-28)
- **ID:** Hybrid — immutable internal `person_id` (UUID/ULID) + public `member_code` `SUCT-<ORIGIN>-NNNNN`.
- **Origin:** Earliest verified date + priority tie-break (Thulir > Gurukulam > Pattarai > Mouna yogigal > Non-pattarai > Donor > Volunteer > Staff > Trustee > General), manually overridable at merge review; never renumber.

### Assistant
- Wrote `POC/MemberDataCleanup/phase1-plan.md` with the source inventory, canonical SQLite schema, ID generation/merge rules, hybrid matching + review workflow, delta imports, and GUI screens.

### User — Revised Phase 1 order & Google Drive access (2026-12-28)
> lets do mysql data later. so thulir and gurukulam will be last step in phase 1. let me know how I can give you access to the google drive folder.

### Assistant
- Revised import order: all file-based sources (`MASTER`, `MEMBERS_LIST`, `ZOOM_SS`, `SBI_DONORS`, `FORM_IMAGES`, `VOLUNTEERS`) first; MySQL (`THU_MYSQL`, `GUR_MYSQL`) as the final step of Phase 1.
- Explained options for giving access to Google Drive folders/sheet via the existing `G:\My Drive` sync (shortcut to My Drive / download ZIP / share with Drive-for-Desktop account), avoiding public links due to PII; Google Drive API only if automated recurring imports are needed later.

### User — Google Drive access attempt (2026-12-28)
> the local google drive account and the one I had shared the links are different. lets try option 4, if it doesnt work then lets try other options

### Assistant
- Added `scripts/gdrive_fetch.py` (OAuth Desktop client or service account; `auth` / `check` / `fetch` commands; recursive download, native Google Docs export, incremental `.manifest.json` based on `modifiedTime`), `.env.example`, `requirements.txt`, and local `.gitignore` for `secrets/`, `.env`, `data/`, `.venv/`.
- Created `.venv` and installed `google-api-python-client`, `google-auth-httplib2`, `google-auth-oauthlib`, `python-dotenv`, `openpyxl`.
- Provided Google Cloud Console steps to create an OAuth Desktop client with the account that has access to the shared folders/sheet.

### User — Defer Google Drive API verification (2026-12-28)
> its redy.
> ...
> it is asking me to do verification. lets do it later as part of phase1.

### Assistant
- Copied the downloaded OAuth client JSON to `secrets/client_secret.json` and started `gdrive_fetch.py auth`; Google required OAuth app verification, so stopped the pending auth process at the user's request.
- Google Drive API access (form images `FORM_IMAGES` + volunteer sheet `VOLUNTEERS`) is deferred to a later step in Phase 1; options then: complete OAuth verification / use a service account, or simpler local shortcuts/ZIP downloads into `G:\My Drive`.

### User — Proceed with local Excel inspection + M1 scaffold (2026-12-28)
> yes

### Assistant
- Added `scripts/inspect_excel.py` and inspected headers/dimensions of the 4 reachable local workbooks (no personal data copied into git); documented observed sheet names, header rows, ID columns, yellow-cell match markers, donation-date formats, `Doubts` and `Exceptions` sheets in `phase1-plan.md` §8.
- Scaffolded M1: `backend/app/{config.py,database.py,schema.sql,main.py}` with 18 SQLite tables (identity/provenance, roles/participation/donations, relationships, review/audit), seeded `relation_types`, updated `requirements.txt` with FastAPI/uvicorn, verified `/health`, `/stats`, `/schema/tables` (DB at `data/member_cleanup.db`, git-ignored).

### User — Proceed with M2 (2026-12-28)
> yes lets go ahead

### Assistant
- Implemented M2: `backend/app/normalize.py` (phone/name/ID/date/donation parsing, stable hash), `importer.py` (Excel reader with yellow-cell fill detection, batch/raw-row staging with hash-based idempotency, review items), `source_config.py` (registry of the 4 local workbooks and their sheet specs), `scripts/run_import.py`, `scripts/db_stats.py`, `tests/test_normalize.py`.
- Fixed normalization bugs caught by tests (stringified Excel float phones, `2500/05.01.2026` donation dates, amount vs year in `Donated/...`, leading-zero phones).
- Clean staging run: 3,750 raw rows across 4 import batches, 19 `Doubts` notes, 126 yellow-cell match highlights, 22 `Exceptions` highlights; verified idempotency on re-import.

### User — Proceed with M3 (2026-12-28)
> yes

### Assistant
- Implemented M3: `ids.py` (ULID + origin priority + `code_sequences`), `parsing.py` (per-source field/legacy-ID extraction), `matching.py` (blocking + explainable hybrid scoring), `pipeline.py` (union-find clustering by exact IDs/phone+name/name+DOB, ZOOM_SS ID namespace resolution, canonical person creation, candidate generation), `scripts/run_matching.py`, `scripts/validate_m3.py`, and read endpoints `/persons`, `/match-candidates`, `/review-items`.
- Updated `person_identifiers` UNIQUE to `(identifier_type, identifier_value)` so the same ID string in different namespaces (trust vs Tirunelveli/Kutralam) stays distinct while shared IDs link across sources; recreated DB cleanly.
- Results: 1,868 canonical persons, 2,596 legacy identifiers, 1,045 review candidates, 279 `ambiguous_id`, 16 `unmatched_id`, 542 `sbi_name_match` suggestions, 19 `master_doubts` notes; zero duplicate codes/identifiers/orphan links.

### User — Proceed with M4 (2026-12-28)
> yes

### Assistant
- Implemented review API (`backend/app/review.py`) and wired it into `main.py` with CORS: person 360, person search, promote staged row to canonical person (with origin override), explicit merge with full before/after audit + undo, candidate accept/reject, review-item resolve/dismiss, relationship types and relationship creation, merge history, import batches.
- Fixed `merge_audit.merged_person_id` FK (historical ID remains valid after merged person row is deleted) with an automatic migration in `database.init_db()`; closed SQLite connection leaks; `init_db()` now seeds `relation_types`.
- Built React/Vite/TS GUI in `frontend/` with Overview (stats + merge undo), Match review (side-by-side raw row vs candidate, score/reasons, accept/reject/manual merge), Review queues (unmatched IDs, ambiguous IDs, SBI donor names, Master doubts; resolve or create new canonical person), Person 360 & relationships editor, Imports dashboard.
- Added `tests/test_review.py` and `tests/test_api.py`; all 14 tests pass; `npm run build` succeeds. `.gitignore` updated to ignore `frontend/node_modules/` and `frontend/dist/`.

### User — Google Drive local download + MySQL linking question (2026-12-29)
> Downloaded form images and volunteer sheet into local `googledrive` folder; proceed. "The mysql will have information of thulir and gurukulam tables, can we link the member table and those tables?"

### Assistant
- Ignored `googledrive/` in `.gitignore`; inspected 2 ZIPs (293 form images/PDFs) and `Volunteers Database.xlsx` (4 sheets, 113 person rows + 5 requirement notes).
- Registered `FORM_IMAGES` and `VOLUNTEERS` in `source_config.py`, added ZIP metadata staging (`iter_zip_rows`) and `extract_form_ids()` (all legacy IDs + name hints, applicant/spouse from filenames). Form images are never turned into unnamed canonical persons; instead they are reconciled against canonical identifiers into `person_documents` with `missing_from_master` / `ambiguous_id` / `form_image_no_id` queues and spouse-link hints.
- Added `person_documents`, `policy_rules`, and session label columns to the canonical schema (auto-migrated); added `backend/app/enrichment.py` + `scripts/run_enrichment.py` to populate roles, session calendar, attendance, donations, subscription eligibility, MASTER relationship hints, and 7 time-dependent policy rules as data.
- Extended the review API and React GUI (eligibility, attendance, documents in Person 360; new Rules & form images tab); 17 Python tests pass and `npm run build` succeeds; `scripts/validate_m5.py` reports 0 integrity violations.
- Wrote `phase2-requirements.md` for the friend (React frontend + reusable backend APIs, roles/eligibility/donations/QR/rules/contracts).
- **MySQL linking answer / design:** yes — the canonical `person` table is the identity spine, and Thulir/Gurukulam MySQL rows link to it through `person_identifiers` namespaces `thulir_id` and `gurukulam_id` plus `thulir`/`gurukulam` roles in `person_roles`, staged via `source_records` with content hashes. Matching order: exact shared legacy ID (trust ID / Tirunelveli or Kutralam center ID) → hybrid phone+name/email/DOB score → `mysql_match_candidate` review item (no silent auto-merge). Implemented in `backend/app/mysql_link.py` + `scripts/run_mysql_link.py` (`--input-json` local export or `--live` via `pymysql` with `.env` credentials).

### User — PHP application SQL schema shared + history (2026-12-29)
> "I added the sql tables schema from the php application that has thulir, gurukulam, and some member details implementation. I will share you the history. we started with php application then moved to zoho. Now we are building our own application with react and python backend. At later point of time I will export the data from zoho and provide as input as well. but thats for later. For now you can look at relevant tables in the sql schema I shared and ensure it can be linked or compatibile with the decisions or design we have made so far."

### Assistant
- Inspected `php_app_sqlschema/02-sus_test.sql` (16 tables, MariaDB dump). Wrote `php-schema-compatibility.md` with table-by-table mapping, conflict resolution, and Zoho-readiness notes.
- Key discovery: `member_details` has the **same columns as MASTER `Member`** — `mbr_appln_id` matches `master_application_id` exactly and `mbr_id` matches the trust ID, so PHP member rows join directly to canonical persons. Thulir (`tlr_scholarship_application` → `thulir_details`, plus college/fee/semester/bank child tables) and `gurukulam_application` use table-local auto-increment IDs with no trust/center ID, so they need strict per-table namespaces + exact phone/email + hybrid score + `mysql_match_candidate` review (no silent auto-merge).
- Upgraded `backend/app/mysql_link.py` for all 6 person/payment/visitor PHP tables with strict namespace collision guards, PII hashing (Aadhaar/ID proof/PAN), role/status mapping, `sus_transaction_details` → `donations` (receipt no/mode/gateway ref; Form 10BE noted as Phase 2 gap), and PHP family/referrer → `person_relationships` + review candidates. `scripts/run_mysql_link.py --php-schema` reads them via `.env` or `--input-json` local export; `scripts/validate_php_schema.py` verifies DDL compatibility.
- **Security:** the dump contains live AWS keys in `sus_configuration` and password hashes/tokens in `users`; added `php_app_sqlschema/` to `.gitignore` and advised rotating the exposed AWS credentials.
- Updated `.env.example`, `README.md`, `phase1-plan.md`, `phase2-requirements.md` §6. All 21 Python tests pass (including 4 new PHP-compat tests); `scripts/validate_php_schema.py` reports all expected columns present.

### User direction (local Phase 1 UI redesign)
> Primary goal: "Browse & understand members"; invest in "Upgrade local Phase 1 UI"; fix: no browsable member list, no source conflict/provenance view, no role timeline or business context, raw DB columns / truncated tables, review decisions lack context. MySQL connection/link execution deferred ("We can do mysql connection etc later… eventually I will move the cleaned up member data to my production environment and they will be together with thulir and gurukulam tables").

- Added `backend/app/browse.py` with read-only business-facing endpoints: `/api/browse-meta`, `/api/overview`, `/api/directory` (search, origin/role/batch/status and review/ID-coverage filters, pagination), `/api/persons/{id}/profile` (two legacy ID slots, name variants, roles, chronological timeline, grouped relationships, donations, eligibility, attendance/cancelled sessions, conflicts, field provenance, raw source rows).
- Redesigned `frontend/` with a **Members** directory as the landing screen, structured **Person 360** (Summary & identity / Roles & timeline / Relationships / Sources & conflicts), a cleanup-health **Overview**, readable labels in `frontend/src/labels.ts`, and richer side-by-side **Match review** and **Review queues**. Vite remains a local Phase 1 scaffold only; Phase 2 frontend tooling is the user's/friend's decision.
- Hardened `run-gui.ps1 -Stop` to stop child/orphan processes from `uvicorn --reload` and Vite (previously a stale uvicorn child kept serving old code on port 8000).
- Verified: 22 Python tests, `npm run build`, `validate_m5.py`, `validate_php_schema.py`, all new browse endpoints through both backend and Vite proxy.

## Open items / next steps
- Last Phase 1 step: obtain MySQL connection details / local data export and run `scripts/run_mysql_link.py --php-schema` (or `--input-json`), then resolve remaining review queues in the GUI.
- Zoho export (later): stage under `ZOHO_*` source codes with `zoho_*` identifier namespaces using the same pipeline.
- Phase 2 handoff: share `phase2-requirements.md` + `php-schema-compatibility.md` with the friend to build the React frontend + reusable backend APIs.
- Google Drive OAuth remains deferred (local `googledrive` folder works for now).

### Dec 31 2026 — member edit, role cleanup, spiritual workflow, admin log/backups
- User requested edits to member details, role fixes/dedupe (example `SUCT-PAT-00056`), computed special-session status for current year, trust-ID sorting without renumbering `member_code` plus multi-batch warnings, missing MASTER Member fields editable by volunteers (alt mobile, blood group, eduqual, prior meditation exp, referred by, referee relation dropdown), detach/ignore of wrong linked source rows (example `SUCT-PAT-00106` / `ZOOM_SS` `P1-005`) with candidate suggestion + manual attach, spiritual approval workflow (`Spiritual Pending`/`Spiritual Active` + batch), and Admin edit log/revert/logging toggle + auto zip backup every 10 edits with restore.
- Clarifications: Jan–Dec special-session window; trust ID is primary sort key; detached rows are ignored on re-import and can be manually attached; `NewMemberRequestForms_WithoutID` forms create pending-spiritual person stubs after checking existing Non-pattarai records; logging defaults off; backups stored in `data/backups/`.
- Implemented in `backend/app/admin.py`, migrations in `database.py`/`schema.sql`, computed flags in `browse.py`, dedicated role dedupe in `enrichment.py`, ignore/manual-link preservation in `importer.py`/`pipeline.py`, and UI in `MemberEditPanel.tsx`, `AdminPanel.tsx`, `Directory.tsx`, `PersonView.tsx`, `App.tsx`.
- Applied to local DB after a safety zip backup: removed 1,366 duplicate role rows (`person_roles` 3,263 → 1,895), backfilled `spiritual_status='active'` for 453 evidence-backed persons, and detached/ignored `source_records.id=3200` (wrong `ZOOM_SS` `P1-005` on `A Annapoorani`).
