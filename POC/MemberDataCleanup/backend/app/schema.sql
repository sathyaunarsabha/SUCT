-- Canonical schema for Member Management Phase 1 (data consolidation & cleanup).
-- Identifier design: immutable internal person_id (ULID) + public member_code SUCT-<ORIGIN>-NNNNN.
-- All legacy IDs are preserved in person_identifiers; raw rows in source_records.

PRAGMA foreign_keys = ON;

-- ---------------------------------------------------------------------------
-- Identity & provenance
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS person (
    person_id           TEXT PRIMARY KEY,          -- immutable ULID
    member_code         TEXT NOT NULL UNIQUE,       -- SUCT-<ORIGIN>-NNNNN, never renumbered
    origin_code         TEXT NOT NULL,              -- THU/GUR/PAT/MYG/NPT/DON/VOL/STF/TRS/GEN
    origin_source       TEXT,                       -- source_code that established origin
    origin_date         TEXT,                       -- ISO date used to determine origin
    full_name           TEXT NOT NULL,
    normalized_name     TEXT,
    date_of_birth       TEXT,                       -- ISO date
    gender              TEXT,
    phone_normalized    TEXT,                       -- 10 digits
    phone_raw           TEXT,
    email               TEXT,
    address             TEXT,
    city                TEXT,
    document_ref        TEXT,                       -- Aadhaar/PAN reference (hashed or masked)
    status              TEXT NOT NULL DEFAULT 'active', -- active/on_hold/inactive/merged
    notes               TEXT,
    spiritual_status    TEXT NOT NULL DEFAULT 'none',   -- none/pending/active/rejected/on_hold
    spiritual_batch     TEXT,
    alt_phone           TEXT,
    blood_group         TEXT,
    education           TEXT,
    occupation          TEXT,
    marital_status      TEXT,
    wedding_date        TEXT,
    spouse_name         TEXT,
    children_names      TEXT,
    prior_meditation_experience TEXT,
    referred_by         TEXT,
    referee_relation    TEXT,
    profile_json        TEXT,
    created_at          TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at          TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_person_name ON person(normalized_name);
CREATE INDEX IF NOT EXISTS idx_person_phone ON person(phone_normalized);
CREATE INDEX IF NOT EXISTS idx_person_origin ON person(origin_code);

CREATE TABLE IF NOT EXISTS code_sequences (
    origin_code         TEXT PRIMARY KEY,
    next_value          INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS person_identifiers (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    person_id           TEXT NOT NULL REFERENCES person(person_id) ON DELETE CASCADE,
    source_code         TEXT NOT NULL,              -- first source that supplied this ID
    identifier_type     TEXT NOT NULL,              -- namespace: trust_pattarai_id/tirunelveli_id/kutralam_id/non_pattarai_id/...
    identifier_value    TEXT NOT NULL,
    is_primary_legacy   INTEGER NOT NULL DEFAULT 0,
    valid_from          TEXT,
    valid_to            TEXT,
    UNIQUE(identifier_type, identifier_value)
);
CREATE INDEX IF NOT EXISTS idx_person_identifiers_value ON person_identifiers(identifier_value);
CREATE INDEX IF NOT EXISTS idx_person_identifiers_person ON person_identifiers(person_id);

CREATE TABLE IF NOT EXISTS person_names (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    person_id           TEXT NOT NULL REFERENCES person(person_id) ON DELETE CASCADE,
    full_name           TEXT NOT NULL,
    name_source         TEXT NOT NULL,              -- member_data/sbi_statement/form_image/center_sheet
    is_primary          INTEGER NOT NULL DEFAULT 0,
    document_ref        TEXT,
    notes               TEXT
);
CREATE INDEX IF NOT EXISTS idx_person_names_person ON person_names(person_id);

CREATE TABLE IF NOT EXISTS import_batches (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    source_code         TEXT NOT NULL,
    file_name           TEXT NOT NULL,
    file_path           TEXT,
    imported_at         TEXT NOT NULL DEFAULT (datetime('now')),
    row_count           INTEGER NOT NULL DEFAULT 0,
    status              TEXT NOT NULL DEFAULT 'running' -- running/completed/failed
);

CREATE TABLE IF NOT EXISTS source_records (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    import_batch_id     INTEGER REFERENCES import_batches(id) ON DELETE SET NULL,
    source_code         TEXT NOT NULL,
    sheet_name          TEXT,
    row_number          INTEGER,
    external_key        TEXT,
    raw_json            TEXT NOT NULL,
    content_hash        TEXT NOT NULL,
    link_status         TEXT NOT NULL DEFAULT 'needs_review', -- linked/unmatched/needs_review
    person_id           TEXT REFERENCES person(person_id) ON DELETE SET NULL,
    highlight_reason    TEXT,                       -- e.g. unmatched ID, yellow cell, doubts comment
    ignored             INTEGER NOT NULL DEFAULT 0,  -- detached/ignored source row, never auto-relink
    ignore_reason       TEXT,
    detached_at         TEXT,
    manual_person_id    TEXT,
    manual_member_code  TEXT
);
CREATE INDEX IF NOT EXISTS idx_source_records_hash ON source_records(source_code, content_hash);
CREATE INDEX IF NOT EXISTS idx_source_records_person ON source_records(person_id);

CREATE TABLE IF NOT EXISTS field_provenance (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    person_id           TEXT NOT NULL REFERENCES person(person_id) ON DELETE CASCADE,
    field_name          TEXT NOT NULL,
    value               TEXT,
    source_record_id    INTEGER REFERENCES source_records(id) ON DELETE SET NULL,
    observed_at         TEXT,
    is_current          INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_field_provenance_person ON field_provenance(person_id, field_name);

-- ---------------------------------------------------------------------------
-- Roles, participation & donations
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS person_roles (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    person_id           TEXT NOT NULL REFERENCES person(person_id) ON DELETE CASCADE,
    role_type           TEXT NOT NULL,  -- thulir/gurukulam/pattarai/mouna_yogigal/non_pattarai/donor/mounam_participant/visitor/volunteer/staff/maintenance_staff/trustee
    program             TEXT,
    batch               TEXT,
    facility            TEXT,
    status              TEXT NOT NULL DEFAULT 'active', -- active/on_hold/completed/ended
    valid_from          TEXT,
    valid_to            TEXT,
    source_record_id    INTEGER REFERENCES source_records(id) ON DELETE SET NULL,
    notes               TEXT,
    UNIQUE(person_id, role_type, batch, valid_from)
);
CREATE INDEX IF NOT EXISTS idx_person_roles_person ON person_roles(person_id);

CREATE TABLE IF NOT EXISTS mounam_sittings (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    person_id           TEXT NOT NULL REFERENCES person(person_id) ON DELETE CASCADE,
    sitting_no          INTEGER NOT NULL CHECK(sitting_no BETWEEN 1 AND 3),
    batch_date          TEXT,
    source_record_id    INTEGER REFERENCES source_records(id) ON DELETE SET NULL,
    UNIQUE(person_id, sitting_no, batch_date)
);

CREATE TABLE IF NOT EXISTS session_calendar (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    session_date        TEXT NOT NULL,
    batch               TEXT,
    facility            TEXT,
    weekday             TEXT,
    status              TEXT NOT NULL DEFAULT 'scheduled', -- scheduled/cancelled
    session_label       TEXT,                           -- e.g. Zoom Special session 5th & 6th
    host                TEXT,
    session_by          TEXT,
    participants        INTEGER,
    total_donated       INTEGER,
    notes               TEXT,
    UNIQUE(session_date, batch, facility)
);

CREATE TABLE IF NOT EXISTS session_attendance (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    person_id           TEXT NOT NULL REFERENCES person(person_id) ON DELETE CASCADE,
    session_date        TEXT NOT NULL,
    session_label       TEXT,                           -- original column header when not an ISO date
    session_type        TEXT NOT NULL DEFAULT 'special', -- special/general
    facility            TEXT,
    present             INTEGER NOT NULL DEFAULT 1,       -- from P/D markers
    source_record_id    INTEGER REFERENCES source_records(id) ON DELETE SET NULL,
    UNIQUE(person_id, session_date, session_type)
);
CREATE INDEX IF NOT EXISTS idx_session_attendance_person ON session_attendance(person_id);

CREATE TABLE IF NOT EXISTS donations (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    person_id           TEXT NOT NULL REFERENCES person(person_id) ON DELETE CASCADE,
    amount              REAL,
    donation_date       TEXT,
    mode                TEXT,   -- online/bank_transfer/cash
    gateway_ref         TEXT,
    bank_ref            TEXT,
    receipt_no          TEXT,
    form_10be_ref       TEXT,
    source_record_id    INTEGER REFERENCES source_records(id) ON DELETE SET NULL,
    notes               TEXT
);
CREATE INDEX IF NOT EXISTS idx_donations_person ON donations(person_id);

CREATE TABLE IF NOT EXISTS subscription_eligibility (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    person_id           TEXT NOT NULL REFERENCES person(person_id) ON DELETE CASCADE,
    year                INTEGER,
    eligible_from       TEXT,
    eligible_to         TEXT,
    donation_id         INTEGER REFERENCES donations(id) ON DELETE SET NULL,
    notes               TEXT
);

-- ---------------------------------------------------------------------------
-- Relationships
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS relation_types (
    code                TEXT PRIMARY KEY,
    label               TEXT NOT NULL,
    inverse_code        TEXT,
    is_symmetric        INTEGER NOT NULL DEFAULT 0,
    category            TEXT NOT NULL DEFAULT 'family' -- family/social/referral/organizational
);

CREATE TABLE IF NOT EXISTS person_relationships (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    person_id           TEXT NOT NULL REFERENCES person(person_id) ON DELETE CASCADE,
    related_person_id   TEXT NOT NULL REFERENCES person(person_id) ON DELETE CASCADE,
    relation_type       TEXT NOT NULL REFERENCES relation_types(code),
    valid_from          TEXT,
    valid_to            TEXT,
    status              TEXT NOT NULL DEFAULT 'active', -- active/historical/pending
    referral_program    TEXT,
    source_record_id    INTEGER REFERENCES source_records(id) ON DELETE SET NULL,
    confidence          REAL,
    notes               TEXT,
    CHECK(person_id != related_person_id)
);
CREATE INDEX IF NOT EXISTS idx_relationships_person ON person_relationships(person_id);
CREATE INDEX IF NOT EXISTS idx_relationships_related ON person_relationships(related_person_id);

-- ---------------------------------------------------------------------------
-- Form images / documents and time-dependent policy rules
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS person_documents (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    source_record_id    INTEGER UNIQUE REFERENCES source_records(id) ON DELETE SET NULL,
    person_id           TEXT REFERENCES person(person_id) ON DELETE SET NULL,
    archive             TEXT,
    folder              TEXT,
    file_name           TEXT NOT NULL,
    crc                 TEXT,
    file_size           INTEGER,
    matched_identifier  TEXT,
    id_hints_json       TEXT,                           -- all IDs/names parsed from filename
    status              TEXT NOT NULL DEFAULT 'needs_review', -- linked/missing_from_master/needs_review
    notes               TEXT
);
CREATE INDEX IF NOT EXISTS idx_person_documents_person ON person_documents(person_id);
CREATE INDEX IF NOT EXISTS idx_person_documents_status ON person_documents(status);

CREATE TABLE IF NOT EXISTS policy_rules (
    rule_code           TEXT PRIMARY KEY,
    title               TEXT NOT NULL,
    rule_json           TEXT NOT NULL,
    effective_from      TEXT,
    effective_to        TEXT,
    status              TEXT NOT NULL DEFAULT 'active', -- active/draft/superseded
    source              TEXT,
    notes               TEXT
);

-- ---------------------------------------------------------------------------
-- Review & audit
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS match_candidates (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    source_record_id    INTEGER NOT NULL REFERENCES source_records(id) ON DELETE CASCADE,
    candidate_person_id TEXT NOT NULL REFERENCES person(person_id) ON DELETE CASCADE,
    score               REAL NOT NULL,
    reasons_json        TEXT NOT NULL,
    status              TEXT NOT NULL DEFAULT 'pending', -- pending/accepted/rejected/manual
    reviewed_at         TEXT,
    review_notes        TEXT
);
CREATE INDEX IF NOT EXISTS idx_match_candidates_status ON match_candidates(status, score DESC);

CREATE TABLE IF NOT EXISTS review_items (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    item_type           TEXT NOT NULL, -- unmatched_id/delta_update/sbi_name_match/missing_from_master/relationship_candidate
    source_record_id    INTEGER REFERENCES source_records(id) ON DELETE SET NULL,
    person_id           TEXT REFERENCES person(person_id) ON DELETE SET NULL,
    payload_json        TEXT NOT NULL,
    status              TEXT NOT NULL DEFAULT 'pending', -- pending/resolved/dismissed
    reviewed_at         TEXT,
    review_notes        TEXT
);
CREATE INDEX IF NOT EXISTS idx_review_items_status ON review_items(status, item_type);

CREATE TABLE IF NOT EXISTS merge_audit (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    survivor_person_id  TEXT NOT NULL REFERENCES person(person_id),
    merged_person_id    TEXT NOT NULL,              -- historical ID; merged person row is deleted
    before_json         TEXT NOT NULL,
    after_json          TEXT NOT NULL,
    created_at          TEXT NOT NULL DEFAULT (datetime('now')),
    undo_of             INTEGER REFERENCES merge_audit(id)
);


-- Admin settings, portal edit audit log and backup markers
CREATE TABLE IF NOT EXISTS app_settings (
    key         TEXT PRIMARY KEY,
    value       TEXT NOT NULL,
    updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS change_log (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at  TEXT NOT NULL DEFAULT (datetime('now')),
    actor       TEXT NOT NULL DEFAULT 'admin',
    action      TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id   TEXT,
    person_id   TEXT,
    summary     TEXT,
    before_json TEXT,
    after_json  TEXT,
    reverted_at TEXT,
    revert_of   INTEGER REFERENCES change_log(id)
);
CREATE INDEX IF NOT EXISTS idx_change_log_person ON change_log(person_id, id DESC);
CREATE INDEX IF NOT EXISTS idx_change_log_created ON change_log(created_at DESC);
