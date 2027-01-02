"""Link legacy MySQL (PHP `sus_test` / Thulir / Gurukulam) rows to canonical persons.

The operational MySQL databases stay the source of truth for PHP/Zoho-era workflows;
this module projects their rows into the same staged `source_records` +
`person_identifiers` pipeline used by the Excel/Google Drive sources.

Design rules:
- Identity namespaces are strictly per table (auto-increment IDs are table-local).
- Only `member_details.mbr_appln_id` shares the `master_application_id` namespace
  with MASTER, giving an exact cross-source key.
- Exact namespaced ID -> hybrid score -> `mysql_match_candidate` review item;
  never a silent auto-merge.
- Sensitive values (Aadhaar, ID proof, PAN, photos) are hashed/masked only.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
from dataclasses import dataclass
from typing import Any, Iterable

from .database import transaction
from .enrichment import ID_TYPES, _add_relationship, _add_role, _lookup_person_by_id, _unique_person_by_name
from .importer import finish_batch, save_source_record, start_batch
from .matching import score_pair
from .normalize import clean_text, normalize_identifier, normalize_name, normalize_phone, parse_date
from .parsing import ParsedRow, get

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------

PHP_TABLES: dict[str, str] = {
    "PHP_MEMBER_DETAILS": "member_details",
    "PHP_THULIR_APPLICATION": "tlr_scholarship_application",
    "PHP_THULIR_DETAILS": "thulir_details",
    "PHP_GURUKULAM": "gurukulam_application",
    "PHP_TRANSACTIONS": "sus_transaction_details",
    "PHP_VISITORS": "visitor_details",
}

# Expected columns used by each adapter (validated by scripts/validate_php_schema.py)
PHP_EXPECTED_COLUMNS: dict[str, tuple[str, ...]] = {
    "member_details": (
        "mbr_appln_id", "mbr_id", "mbr_fname", "mbr_lname", "mbr_primobile",
        "mbr_altmobile", "mbr_email", "mbr_dob", "mbr_gender", "mbr_comm_address",
        "mbr_children1_name", "mbr_children2_name", "mbr_refered_by", "mbr_wedddate",
        "mbr_idproof_opt", "mbr_status", "mbr_date_received", "unique_id",
    ),
    "tlr_scholarship_application": (
        "tlr_sch_appln_id", "tlr_sch_fname", "tlr_sch_lname", "tlr_sch_primobile",
        "tlr_sch_altmobile", "tlr_sch_refmobile", "tlr_sch_email", "tlr_sch_dob",
        "tlr_sch_gender", "tlr_sch_comm_address", "tlr_sch_father_fname",
        "tlr_sch_mother_fname", "tlr_sch_gardfname", "tlr_sch_referfname",
        "tlr_sch_sibling_fname", "tlr_sch_appln_status", "tlr_sch_date_received",
        "tlr_sch_appln_idproof", "unique_id",
    ),
    "thulir_details": (
        "tlr_id", "tlr_sch_appln_id", "tlr_status", "tlr_mentor",
        "tlr_created_date", "tlr_emp_city", "unique_id",
    ),
    "gurukulam_application": (
        "gklm_appln_id", "gklm_fname", "gklm_lname", "gklm_primobile",
        "gklm_secmobile", "gklm_email", "gklm_dob", "gklm_gender",
        "gklm_comm_address", "gklm_father_name", "gklm_mother_name",
        "gklm_status", "gklm_date_received", "gklm_aadhaar_number", "unique_id",
    ),
    "sus_transaction_details": (
        "sus_transaction_no", "sus_payee_name", "sus_payee_mobile", "sus_payee_email",
        "sus_payee_id", "sus_pg_receipt_number", "sus_payment_reference",
        "sus_transaction_amt", "sus_total_amt", "sus_transaction_date",
        "sus_payment_mode", "sus_payment_status",
    ),
    "visitor_details": (
        "vstr_id", "vstr_full_name", "vstr_mobile_number", "vstr_email_id",
        "vstr_address", "vstr_type", "vstr_purpose", "vstr_check_in_time",
        "vstr_status", "vstr_actl_checkout_time", "vstr_accom_id", "unique_id",
    ),
}

PHP_ID_TYPES = (
    "thulir_application_id", "thulir_id", "gurukulam_application_id",
    "php_receipt_no", "php_visitor_id", "php_thulir_unique_id",
    "php_gurukulam_unique_id", "php_member_unique_id", "php_visitor_unique_id",
    "thulir_id_raw", "gklm_id", "gurukulam_id", "thulir_student_id",
    "thulir_application_raw", "gurukulam_application_raw",
)
ALL_ID_TYPES = ID_TYPES + PHP_ID_TYPES
# Table-local / auto-increment namespaces must never match by bare value across tables.
# "wildcard" namespaces (Zoom sheet IDs, sheet mobiles, filename IDs) resolve globally
# against real legacy ID namespaces.
WILDCARD_ID_TYPES = {"zoom_ss_id", "mobile_from_sheet", "form_filename_id"}
STRICT_ID_TYPES = set(ALL_ID_TYPES) - WILDCARD_ID_TYPES

UUID_RE = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", re.I)

# Legacy generic aliases (kept for locally exported JSON / early tests)
MYSQL_COLUMN_ALIASES = {
    "name": ("mbr_fname", "name", "student_name", "member_name", "full_name", "applicant_name"),
    "phone": ("mbr_primobile", "mobile", "phone", "contact_no", "contact_number", "phone_number"),
    "email": ("mbr_email", "email", "mail_id", "gmail"),
    "dob": ("mbr_dob", "dob", "date_of_birth"),
    "gender": ("mbr_gender", "gender", "sex"),
    "address": ("mbr_comm_address", "address", "communication_address"),
    "joined": ("joined_date", "doj", "date_of_joining", "admission_date", "mbr_date_received", "created_at"),
    "batch": ("batch", "class", "grade", "academic_year"),
    "application": ("application_no", "application_id", "mbr_appln_id", "app_no"),
    "thulir_id": ("thulir_id", "t_id", "student_id", "mbr_id", "id"),
    "gurukulam_id": ("gklm_id", "gurukulam_id", "g_id", "student_id", "mbr_id", "id"),
}


@dataclass
class MySQLConfig:
    host: str
    port: int
    user: str
    password: str
    database: str
    thulir_table: str = "tlr_scholarship_application"
    gurukulam_table: str = "gurukulam_application"
    member_table: str = "member_details"

    @classmethod
    def from_env(cls) -> "MySQLConfig":
        return cls(
            host=os.getenv("SUCT_MYSQL_HOST", "127.0.0.1"),
            port=int(os.getenv("SUCT_MYSQL_PORT", "3306")),
            user=os.getenv("SUCT_MYSQL_USER", ""),
            password=os.getenv("SUCT_MYSQL_PASSWORD", ""),
            database=os.getenv("SUCT_MYSQL_DATABASE", "sus_test"),
            thulir_table=os.getenv("SUCT_MYSQL_THULIR_TABLE", "tlr_scholarship_application"),
            gurukulam_table=os.getenv("SUCT_MYSQL_GURUKULAM_TABLE", "gurukulam_application"),
            member_table=os.getenv("SUCT_MYSQL_MEMBER_TABLE", "member_details"),
        )


def php_queries(config: MySQLConfig) -> dict[str, str]:
    """Read-only SELECT statements for the six identity/person-bearing PHP tables."""
    return {
        "PHP_MEMBER_DETAILS": f"SELECT * FROM `{config.member_table}`",
        "PHP_THULIR_APPLICATION": f"SELECT * FROM `{config.thulir_table}`",
        "PHP_THULIR_DETAILS": "SELECT * FROM `thulir_details`",
        "PHP_GURUKULAM": f"SELECT * FROM `{config.gurukulam_table}`",
        "PHP_TRANSACTIONS": "SELECT * FROM `sus_transaction_details`",
        "PHP_VISITORS": "SELECT * FROM `visitor_details`",
    }


def _safe_table(table: str) -> str:
    if not re.fullmatch(r"[A-Za-z0-9_]+", table):
        raise ValueError("Invalid MySQL table name")
    return table


def fetch_mysql_rows(config: MySQLConfig, source_code: str) -> list[dict[str, Any]]:
    """Read-only MySQL SELECT; requires pymysql and local credentials in .env."""
    try:
        import pymysql  # type: ignore
    except ImportError as exc:
        raise RuntimeError(
            "Install pymysql to read MySQL directly, or export rows to JSON and use --input-json"
        ) from exc
    if source_code in PHP_TABLES:
        sql = php_queries(config)[source_code]
    elif source_code == "MYSQL_THULIR":
        sql = f"SELECT * FROM `{_safe_table(config.thulir_table)}`"
    else:
        sql = f"SELECT * FROM `{_safe_table(config.gurukulam_table)}`"
    conn = pymysql.connect(
        host=config.host, port=config.port, user=config.user,
        password=config.password, database=config.database,
        cursorclass=pymysql.cursors.DictCursor,
    )
    try:
        with conn.cursor() as cur:
            cur.execute(sql)
            return [dict(r) for r in cur.fetchall()]
    finally:
        conn.close()


def fetch_php_rows(config: MySQLConfig) -> dict[str, list[dict[str, Any]]]:
    """Read all six person/payment/visitor tables from the PHP application database."""
    return {
        code: fetch_mysql_rows(config, code)
        for code in PHP_TABLES
    }


# ---------------------------------------------------------------------------
# Normalization
# ---------------------------------------------------------------------------

def _hash_pii(value: Any) -> str | None:
    """Hash sensitive identifiers (Aadhaar/ID proof/PAN) without storing raw PII."""
    text = clean_text(value)
    if len(text) < 4:
        return None
    salt = os.getenv("SUCT_PII_HASH_SALT", "suct-local-pii-salt")
    return hashlib.sha256((salt + "|" + text).encode("utf-8")).hexdigest()[:32]


def _uuid_or_none(value: Any) -> str | None:
    text = clean_text(value)
    return text.lower() if UUID_RE.match(text) else None


def _trust_id_namespace(value: Any) -> str:
    norm = normalize_identifier(value) or ""
    if re.match(r"^P\d", norm):
        return "trust_pattarai_id"
    if norm.startswith("NP"):
        return "non_pattarai_id"
    return "trust_member_id"


def _add(raw: dict[str, Any], key: str, value: Any) -> None:
    if value not in (None, ""):
        raw[key] = value


def normalize_php_row(row: dict[str, Any], source_code: str) -> dict[str, Any]:
    """Normalize a PHP `sus_test` row into the staged canonical-ish shape."""
    lower = {str(k).casefold(): v for k, v in row.items()}

    def g(*keys: str) -> Any:
        return get(lower, *keys)

    raw: dict[str, Any] = {
        "system_role": source_code,
        "identifiers": [],
        "relationships": [],
        "name_source": "php_application",
    }
    ids: list[list[str]] = raw["identifiers"]
    rels: list[list[str]] = raw["relationships"]

    def ident(ns: str, value: Any) -> None:
        norm = normalize_identifier(value)
        if norm and [ns, norm] not in ids:
            ids.append([ns, norm])

    def rel(kind: str, name: Any) -> None:
        text = clean_text(name)
        if text and text not in {"-", "N/A", "NA", "None"} and [kind, text] not in rels:
            rels.append([kind, text])

    if source_code == "PHP_MEMBER_DETAILS":
        raw["system_role"] = "member_details"
        _add(raw, "full_name", " ".join(p for p in (clean_text(g("mbr_fname")), clean_text(g("mbr_lname"))) if p))
        _add(raw, "phone", normalize_phone(g("mbr_primobile")) or normalize_phone(g("mbr_altmobile")))
        _add(raw, "email", clean_text(g("mbr_email")) or None)
        _add(raw, "dob", parse_date(g("mbr_dob")))
        _add(raw, "gender", clean_text(g("mbr_gender")) or None)
        _add(raw, "address", clean_text(g("mbr_comm_address")) or None)
        _add(raw, "date", parse_date(g("mbr_date_received")))
        _add(raw, "status", clean_text(g("mbr_status")) or None)
        _add(raw, "document_ref", _hash_pii(g("mbr_idproof_opt")))
        ident("master_application_id", g("mbr_appln_id"))
        if g("mbr_id"):
            ident(_trust_id_namespace(g("mbr_id")), g("mbr_id"))
        uid = _uuid_or_none(g("unique_id"))
        if uid:
            ident("php_member_unique_id", uid)
        if g("mbr_id") and re.match(r"^P\d", normalize_identifier(g("mbr_id")) or ""):
            raw["role_hint"] = "pattarai"
        elif g("mbr_id") and (normalize_identifier(g("mbr_id")) or "").startswith("NP"):
            raw["role_hint"] = "non_pattarai"
        # `rel(kind, name)` means: row's person <kind> named person
        rel("parent_of", g("mbr_children1_name"))
        rel("parent_of", g("mbr_children2_name"))
        rel("referred_by", g("mbr_refered_by"))
        _add(raw, "marriage_date", parse_date(g("mbr_wedddate")))
        _add(raw, "referral_relation", clean_text(g("mbr_referee_rel")) or None)

    elif source_code == "PHP_THULIR_APPLICATION":
        raw["system_role"] = "thulir"
        _add(raw, "full_name", " ".join(p for p in (clean_text(g("tlr_sch_fname")), clean_text(g("tlr_sch_lname"))) if p))
        _add(raw, "phone", normalize_phone(g("tlr_sch_primobile")) or normalize_phone(g("tlr_sch_altmobile")))
        _add(raw, "ref_phone", normalize_phone(g("tlr_sch_refmobile")))
        _add(raw, "email", clean_text(g("tlr_sch_email")) or None)
        _add(raw, "dob", parse_date(g("tlr_sch_dob")))
        _add(raw, "gender", clean_text(g("tlr_sch_gender")) or None)
        _add(raw, "address", clean_text(g("tlr_sch_comm_address")) or None)
        _add(raw, "date", parse_date(g("tlr_sch_date_received")))
        _add(raw, "status", clean_text(g("tlr_sch_appln_status")) or None)
        _add(raw, "document_ref", _hash_pii(g("tlr_sch_appln_idproof") or g("tlr_sch_appln_idproof_opt")))
        ident("thulir_application_id", g("tlr_sch_appln_id"))
        uid = _uuid_or_none(g("unique_id"))
        if uid:
            ident("php_thulir_unique_id", uid)
        for kind, key in (
            ("child_of", "tlr_sch_father_fname"), ("child_of", "tlr_sch_mother_fname"),
            ("ward_of", "tlr_sch_gardfname"), ("referred_by", "tlr_sch_referfname"),
            ("sibling_of", "tlr_sch_sibling_fname"), ("sibling_of", "tlr_sch_sibling2_fname"),
        ):
            rel(kind, g(key))

    elif source_code == "PHP_THULIR_DETAILS":
        raw["system_role"] = "thulir_student"
        _add(raw, "date", parse_date(g("tlr_created_date")))
        _add(raw, "status", clean_text(g("tlr_status")) or None)
        _add(raw, "city", clean_text(g("tlr_emp_city")) or None)
        _add(raw, "mentor", clean_text(g("tlr_mentor")) or None)
        ident("thulir_id", g("tlr_id"))
        ident("thulir_application_id", g("tlr_sch_appln_id"))
        uid = _uuid_or_none(g("unique_id"))
        if uid:
            ident("php_thulir_unique_id", uid)

    elif source_code == "PHP_GURUKULAM":
        raw["system_role"] = "gurukulam"
        _add(raw, "full_name", " ".join(p for p in (clean_text(g("gklm_fname")), clean_text(g("gklm_lname"))) if p))
        _add(raw, "phone", normalize_phone(g("gklm_primobile")) or normalize_phone(g("gklm_secmobile")))
        _add(raw, "email", clean_text(g("gklm_email")) or None)
        _add(raw, "dob", parse_date(g("gklm_dob")))
        _add(raw, "gender", clean_text(g("gklm_gender")) or None)
        _add(raw, "address", clean_text(g("gklm_comm_address")) or None)
        _add(raw, "date", parse_date(g("gklm_date_received")))
        _add(raw, "status", clean_text(g("gklm_status")) or None)
        _add(raw, "document_ref", _hash_pii(g("gklm_aadhaar_number")))
        ident("gurukulam_application_id", g("gklm_appln_id"))
        uid = _uuid_or_none(g("unique_id"))
        if uid:
            ident("php_gurukulam_unique_id", uid)
        rel("child_of", g("gklm_father_name"))
        rel("child_of", g("gklm_mother_name"))

    elif source_code == "PHP_TRANSACTIONS":
        raw["system_role"] = "donor"
        _add(raw, "full_name", clean_text(g("sus_payee_name")))
        _add(raw, "phone", normalize_phone(g("sus_payee_mobile")))
        _add(raw, "email", clean_text(g("sus_payee_email")) or None)
        _add(raw, "address", clean_text(g("sus_payee_address")) or None)
        _add(raw, "date", parse_date(g("sus_transaction_date")))
        _add(raw, "status", clean_text(g("sus_payment_status")) or None)
        _add(raw, "mode", clean_text(g("sus_payment_mode")) or None)
        _add(raw, "amount", g("sus_transaction_amt") or g("sus_total_amt"))
        _add(raw, "receipt_no", clean_text(g("sus_pg_receipt_number")) or None)
        _add(raw, "gateway_ref", clean_text(g("sus_payment_reference")) or None)
        _add(raw, "payee_id_hint", clean_text(g("sus_payee_id")) or None)
        ident("php_receipt_no", g("sus_pg_receipt_number"))

    elif source_code == "PHP_VISITORS":
        raw["system_role"] = "visitor"
        _add(raw, "full_name", clean_text(g("vstr_full_name")))
        _add(raw, "phone", normalize_phone(g("vstr_mobile_number")))
        _add(raw, "email", clean_text(g("vstr_email_id")) or None)
        _add(raw, "address", clean_text(g("vstr_address")) or None)
        _add(raw, "date", parse_date(g("vstr_check_in_time")))
        _add(raw, "checkout_date", parse_date(g("vstr_actl_checkout_time")))
        _add(raw, "status", clean_text(g("vstr_status")) or None)
        _add(raw, "visitor_type", clean_text(g("vstr_type")) or None)
        _add(raw, "purpose", clean_text(g("vstr_purpose")) or None)
        _add(raw, "facility", clean_text(g("vstr_accom_id")) or None)
        ident("php_visitor_id", g("vstr_id"))
        uid = _uuid_or_none(g("unique_id"))
        if uid:
            ident("php_visitor_unique_id", uid)

    else:
        return normalize_mysql_row(row, source_code)
    return raw


def normalize_mysql_row(row: dict[str, Any], source_code: str) -> dict[str, Any]:
    """Normalize a legacy MySQL row (or PHP row) to the staged shape."""
    if source_code in PHP_TABLES:
        return normalize_php_row(row, source_code)
    role = "thulir" if source_code == "MYSQL_THULIR" else "gurukulam"
    lower = {str(k).casefold(): v for k, v in row.items()}

    def pick(alias: str) -> Any:
        for key in MYSQL_COLUMN_ALIASES[alias]:
            if key.casefold() in lower and lower[key.casefold()] not in (None, ""):
                return lower[key.casefold()]
        return None

    raw: dict[str, Any] = {
        "mbr_fname": clean_text(pick("name")),
        "mbr_primobile": clean_text(pick("phone")),
        "mbr_email": clean_text(pick("email")) or None,
        "mbr_dob": parse_date(pick("dob")),
        "mbr_gender": clean_text(pick("gender")) or None,
        "mbr_comm_address": clean_text(pick("address")) or None,
        "mbr_date_received": parse_date(pick("joined")),
        "batch": clean_text(pick("batch")) or None,
        "application_no": clean_text(pick("application")) or None,
        "system_role": role,
        "identifiers": [],
        "relationships": [],
    }
    id_value = normalize_identifier(pick(role + "_id"))
    if id_value:
        raw[role + "_id"] = id_value
        raw["identifiers"].append([role + "_id", id_value])
    return raw


def parse_mysql_record(record) -> ParsedRow:
    """Build a matchable ParsedRow for a staged MySQL/PHP row."""
    raw = json.loads(record["raw_json"])
    role = raw.get("system_role") or ("thulir" if record["source_code"] == "MYSQL_THULIR" else "gurukulam")
    id_type = "thulir_id" if role == "thulir" else "gurukulam_id"
    name = clean_text(raw.get("full_name") or get(raw, "mbr_fname"))
    identifiers = [(ns, val) for ns, val in raw.get("identifiers", [])]
    if not identifiers and raw.get(id_type):
        identifiers = [(id_type, raw[id_type])]
    return ParsedRow(
        source_record_id=record["id"],
        source_code=record["source_code"],
        sheet_name=record["sheet_name"] or role,
        row_number=record["row_number"] or 0,
        full_name=name,
        normalized_name=normalize_name(name),
        phone_raw=clean_text(raw.get("phone") or get(raw, "mbr_primobile")) or None,
        phone_normalized=normalize_phone(raw.get("phone") or get(raw, "mbr_primobile")),
        email=clean_text(raw.get("email") or get(raw, "mbr_email")) or None,
        dob=parse_date(raw.get("dob") or get(raw, "mbr_dob")),
        gender=clean_text(raw.get("gender") or get(raw, "mbr_gender")) or None,
        address=clean_text(raw.get("address") or get(raw, "mbr_comm_address")) or None,
        origin_hint="THU" if role == "thulir" else ("GUR" if role == "gurukulam" else "GEN"),
        origin_date=parse_date(raw.get("date") or get(raw, "mbr_date_received")),
        role_hint=raw.get("role_hint") or (role if role in {"thulir", "gurukulam", "donor", "visitor"} else None),
        raw={**raw, "system_role": role, "id_type": id_type, "parsed_identifiers": identifiers},
    )


PHP_SOURCE_CODES = tuple(PHP_TABLES)
ALL_LINK_SOURCES = ("MYSQL_THULIR", "MYSQL_GURUKULAM") + PHP_SOURCE_CODES


def stage_mysql_rows(conn, source_code: str, rows: Iterable[dict[str, Any]], label: str = "mysql") -> int:
    batch_id = start_batch(conn, source_code, label, None)
    staged = 0
    for idx, row in enumerate(rows, start=1):
        raw = normalize_mysql_row(dict(row), source_code)
        raw["_row_number"] = idx
        role = raw.get("system_role") or "person"
        idents = raw.get("identifiers") or []
        external_key = idents[0][1] if idents else None
        save_source_record(conn, batch_id, source_code, role, raw, external_key=external_key)
        staged += 1
    finish_batch(conn, batch_id, staged)
    return staged


def _review(conn, item_type: str, payload: dict[str, Any]) -> None:
    conn.execute(
        "INSERT INTO review_items (item_type, payload_json) VALUES (?, ?)",
        (item_type, json.dumps(payload, default=str, ensure_ascii=False)),
    )


def _fill_missing_person_fields(conn, person_id: str, p: ParsedRow, document_ref: str | None) -> None:
    """Fill empty canonical fields only; never silently overwrite an existing value."""
    updates = []
    params: list[Any] = []
    for col, val in (
        ("full_name", p.full_name if p.full_name and p.full_name != "Unknown" else None),
        ("normalized_name", p.normalized_name or None),
        ("phone_normalized", p.phone_normalized),
        ("email", p.email.casefold() if p.email else None),
        ("date_of_birth", p.dob),
        ("gender", p.gender),
        ("address", p.address),
        ("document_ref", document_ref),
    ):
        if val:
            updates.append(f"{col} = COALESCE({col}, ?)")
            params.append(val)
    if updates:
        params.append(person_id)
        conn.execute(f"UPDATE person SET {', '.join(updates)} WHERE person_id = ?", params)


def _add_name_variant(conn, person_id: str, name: str, name_source: str) -> None:
    if not name or name == "Unknown":
        return
    exists = conn.execute(
        "SELECT 1 FROM person_names WHERE person_id = ? AND full_name = ? AND name_source = ?",
        (person_id, name, name_source),
    ).fetchone()
    if not exists:
        conn.execute(
            "INSERT INTO person_names (person_id, full_name, name_source, is_primary) VALUES (?, ?, ?, 0)",
            (person_id, name, name_source),
        )


def _attach_identifiers(conn, person_id: str, identifiers: list[tuple[str, str]]) -> list[str]:
    conflicts: list[str] = []
    for ns, value in identifiers:
        owner = conn.execute(
            "SELECT person_id FROM person_identifiers WHERE identifier_type = ? AND identifier_value = ?",
            (ns, value),
        ).fetchone()
        if owner and owner["person_id"] != person_id:
            conflicts.append(f"{ns}:{value}")
            continue
        conn.execute(
            """INSERT OR IGNORE INTO person_identifiers
               (person_id, source_code, identifier_type, identifier_value)
               VALUES (?, ?, ?, ?)""",
            (person_id, "PHP_MYSQL", ns, value),
        )
    return conflicts


def _role_for_source(source_code: str, raw: dict[str, Any]) -> str | None:
    role_hint = raw.get("role_hint")
    if role_hint in {"thulir", "gurukulam", "pattarai", "non_pattarai", "donor", "visitor"}:
        return role_hint
    return {
        "PHP_THULIR_APPLICATION": "thulir",
        "PHP_THULIR_DETAILS": "thulir",
        "PHP_GURUKULAM": "gurukulam",
        "PHP_TRANSACTIONS": "donor",
        "PHP_VISITORS": "visitor",
        "MYSQL_THULIR": "thulir",
        "MYSQL_GURUKULAM": "gurukulam",
    }.get(source_code)


def _mode_for_php(mode: str | None) -> str:
    m = (mode or "").casefold()
    if m == "cash":
        return "cash"
    if m in {"directaccounttransfer", "banktransfer", "neft", "rtgs", "imps", "cheque"}:
        return "bank_transfer"
    return "online"


def _link_donation(conn, person_id: str, raw: dict[str, Any], source_record_id: int) -> bool:
    if (raw.get("status") or "").casefold() not in {"success", "completed"}:
        return False
    amount = raw.get("amount")
    try:
        amount = float(amount) if amount not in (None, "") else None
    except (TypeError, ValueError):
        amount = None
    receipt_no = raw.get("receipt_no")
    existing = conn.execute(
        "SELECT 1 FROM donations WHERE source_record_id = ? OR (receipt_no IS NOT NULL AND receipt_no = ?)",
        (source_record_id, receipt_no),
    ).fetchone()
    if existing:
        return False
    conn.execute(
        """INSERT INTO donations
           (person_id, amount, donation_date, mode, gateway_ref, receipt_no, source_record_id, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
        (
            person_id, amount, parse_date(raw.get("date")), _mode_for_php(raw.get("mode")),
            raw.get("gateway_ref"), receipt_no, source_record_id,
            "linked from PHP sus_transaction_details",
        ),
    )
    return True


def _link_relationships(conn, person_id: str, raw: dict[str, Any], source_record_id: int) -> tuple[int, int]:
    linked, candidates = 0, 0
    for kind, name in raw.get("relationships", []):
        other = _unique_person_by_name(conn, name)
        if other:
            if _add_relationship(
                conn, person_id, other, kind,
                source_record_id=source_record_id, confidence=0.8, notes="PHP application",
            ):
                linked += 1
        else:
            _review(conn, "relationship_candidate", {
                "source_record_id": source_record_id,
                "person_id": person_id,
                "relation_type": kind,
                "name_hint": name,
                "reason": "php_application_relative_not_resolved",
            })
            candidates += 1
    return linked, candidates


def link_mysql_rows(conn, min_score: float = 70.0) -> dict[str, int]:
    """Match staged MySQL/PHP rows to canonical persons and attach IDs, roles, donations and links."""
    stats = {
        "scanned": 0, "linked_by_id": 0, "linked_by_contact": 0, "linked_by_score": 0, "review_needed": 0,
        "roles": 0, "identifiers": 0, "donations": 0,
        "relationships": 0, "relationship_candidates": 0,
    }
    persons = [dict(r) for r in conn.execute("SELECT * FROM person").fetchall()]
    placeholders = ",".join("?" for _ in ALL_LINK_SOURCES)
    rows = conn.execute(
        f"SELECT * FROM source_records WHERE source_code IN ({placeholders}) ORDER BY id",
        ALL_LINK_SOURCES,
    ).fetchall()
    for rec in rows:
        stats["scanned"] += 1
        p = parse_mysql_record(rec)
        raw = p.raw
        identifiers: list[tuple[str, str]] = [tuple(x) for x in raw.get("parsed_identifiers", [])]
        # 1) Exact namespaced/shared legacy ID (strict per table; wildcard only for ambiguous sheet IDs)
        owners: list[str] = []
        by_exact_ns = False
        by_contact = False
        legacy_source = rec["source_code"] in ("MYSQL_THULIR", "MYSQL_GURUKULAM")
        for ns, value in identifiers:
            if ns in STRICT_ID_TYPES:
                ns_owner = conn.execute(
                    "SELECT person_id FROM person_identifiers WHERE identifier_type = ? AND identifier_value = ?",
                    (ns, value),
                ).fetchone()
                if ns_owner:
                    owners.append(ns_owner["person_id"])
                    by_exact_ns = True
                elif legacy_source:
                    # Legacy generic exports stored trust/center IDs in thulir_id/gurukulam_id
                    found = _lookup_person_by_id(conn, value, ID_TYPES)
                    if found:
                        owners.append(found)
                        by_exact_ns = True
            else:
                found = _lookup_person_by_id(conn, value, ID_TYPES)
                if found:
                    owners.append(found)
                    by_exact_ns = True
        unique_owners = set(owners)
        owner = next(iter(unique_owners)) if len(unique_owners) == 1 else None

        # 2) Strong contact key (unique 10-digit phone or email + compatible name)
        best = (0.0, [], None)
        if not owner:
            for col, value in (("phone_normalized", p.phone_normalized), ("email", p.email.casefold() if p.email else None)):
                if not value:
                    continue
                hits = [c for c in persons if (c.get(col) or "").casefold() == value.casefold()]
                if len(hits) == 1:
                    from .matching import name_similarity
                    sim = name_similarity(p.normalized_name, hits[0].get("normalized_name") or "")
                    if sim >= 0.70:
                        owner = hits[0]["person_id"]
                        by_contact = True
                        best = (*score_pair(p, hits[0]), owner)
                        break

        # 3) Hybrid score when no unique exact ID / strong contact hit
        if not owner:
            best = max(
                ((*score_pair(p, cand), cand["person_id"]) for cand in persons),
                key=lambda x: x[0],
                default=(0.0, [], None),
            )
            if best[0] >= min_score:
                owner = best[2]

        if not owner:
            _review(conn, "mysql_match_candidate", {
                "source_record_id": rec["id"],
                "source_code": rec["source_code"],
                "system_role": raw.get("system_role"),
                "candidate_person_id": best[2],
                "score": best[0],
                "reasons": best[1],
                "identifiers": identifiers,
                "reason": "ambiguous ID" if len(unique_owners) > 1 else "below confidence threshold",
            })
            conn.execute(
                "UPDATE source_records SET highlight_reason = 'mysql_match_candidate' WHERE id = ?",
                (rec["id"],),
            )
            stats["review_needed"] += 1
            continue

        with transaction(conn):
            conn.execute(
                "UPDATE source_records SET person_id = ?, link_status = 'linked', highlight_reason = NULL WHERE id = ?",
                (owner, rec["id"]),
            )
            _fill_missing_person_fields(conn, owner, p, raw.get("document_ref"))
            if raw.get("full_name"):
                _add_name_variant(conn, owner, raw["full_name"], "php_application")
            conflicts = _attach_identifiers(conn, owner, identifiers)
            stats["identifiers"] += len(identifiers) - len(conflicts)
            for conflict in conflicts:
                _review(conn, "ambiguous_id", {
                    "source_record_id": rec["id"], "person_id": owner,
                    "identifier_value": conflict, "source_code": rec["source_code"],
                    "reason": "identifier already assigned to another canonical person",
                })
            role = _role_for_source(rec["source_code"], raw)
            if role:
                _add_role(
                    conn, owner, role,
                    status=_map_role_status(raw.get("status")),
                    valid_from=p.origin_date,
                    facility=raw.get("facility"),
                    source_record_id=rec["id"],
                    notes="; ".join(filter(None, [
                        f"linked from {rec['source_code']}" + (
                            " (contact match)" if by_contact else (" (score-based)" if not by_exact_ns else "")
                        ),
                        f"PHP status: {raw.get('status')}" if raw.get("status") else None,
                        f"mentor: {raw.get('mentor')}" if raw.get("mentor") else None,
                        f"purpose: {raw.get('purpose')}" if raw.get("purpose") else None,
                    ])) or None,
                )
                stats["roles"] += 1
            if rec["source_code"] == "PHP_TRANSACTIONS":
                if _link_donation(conn, owner, raw, rec["id"]):
                    stats["donations"] += 1
            r_linked, r_cand = _link_relationships(conn, owner, raw, rec["id"])
            stats["relationships"] += r_linked
            stats["relationship_candidates"] += r_cand
        if by_exact_ns:
            stats["linked_by_id"] += 1
        elif by_contact:
            stats["linked_by_contact"] += 1
        else:
            stats["linked_by_score"] += 1
    return stats


def _map_role_status(status: str | None) -> str:
    s = (status or "").casefold()
    if any(t in s for t in ("closed", "completed", "rejected", "checked-out", "paid", "success")):
        return "completed"
    if any(t in s for t in ("hold", "pending", "new", "applied", "verification")):
        return "on_hold"
    return "active"
