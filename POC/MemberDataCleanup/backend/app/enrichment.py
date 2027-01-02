"""M5: derive canonical roles, attendance, donations, relationships and rules from staged rows."""

from __future__ import annotations

import datetime as dt
import json
import re
from collections import Counter, defaultdict
from typing import Any

from .database import get_connection, transaction
from .normalize import clean_text, normalize_identifier, normalize_name, parse_date, parse_donation
from .parsing import extract_form_ids, get, split_name_place
from .pipeline import form_id_namespaces

SESSION_MARKERS = {"P", "D", "SUNDAY/P"}
ATTENDANCE_DATE_HEADER = re.compile(r"^\d{4}-\d{2}-\d{2}")
ATTENDANCE_LABEL_HEADER = re.compile(
    r"^(OCT|NOV|SEP|DEC|JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|MARCH|\d{2,4}\s*&\s*\d{1,2})",
    re.I,
)
ID_TYPES = (
    "trust_pattarai_id", "tirunelveli_id", "kutralam_id", "non_pattarai_id",
    "mouna_yogigal_id", "trust_member_id", "master_application_id", "np_running_no",
)


def _review(conn, item_type: str, payload: dict[str, Any]) -> None:
    conn.execute(
        "INSERT INTO review_items (item_type, payload_json) VALUES (?, ?)",
        (item_type, json.dumps(payload, default=str, ensure_ascii=False)),
    )


def _lookup_identifier(conn, value: str) -> list[str]:
    rows = conn.execute(
        "SELECT DISTINCT person_id FROM person_identifiers WHERE identifier_value = ?",
        (value,),
    ).fetchall()
    return [r["person_id"] for r in rows]


def _lookup_person_by_id(conn, value: Any, namespaces: tuple[str, ...] = ID_TYPES) -> str | None:
    norm = normalize_identifier(value)
    if not norm:
        return None
    rows = conn.execute(
        "SELECT person_id FROM person_identifiers WHERE identifier_value = ?",
        (norm,),
    ).fetchall()
    if not rows:
        return None
    owners = {r["person_id"] for r in rows}
    if len(owners) == 1:
        return next(iter(owners))
    for ns in namespaces:
        ns_rows = conn.execute(
            "SELECT person_id FROM person_identifiers WHERE identifier_type = ? AND identifier_value = ?",
            (ns, norm),
        ).fetchall()
        if ns_rows:
            return ns_rows[0]["person_id"]
    return None


def _unique_person_by_name(conn, name: Any) -> str | None:
    norm = normalize_name(name)
    if len(norm) < 3:
        return None
    rows = conn.execute(
        "SELECT person_id FROM person WHERE normalized_name = ?", (norm,)
    ).fetchall()
    return rows[0]["person_id"] if len(rows) == 1 else None


def _add_role(
    conn, person_id: str, role_type: str, *, program: str | None = None,
    batch: str | None = None, facility: str | None = None, status: str = "active",
    valid_from: str | None = None, valid_to: str | None = None,
    source_record_id: int | None = None, notes: str | None = None,
) -> None:
    conn.execute(
        """INSERT OR IGNORE INTO person_roles
           (person_id, role_type, program, batch, facility, status, valid_from, valid_to, source_record_id, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (person_id, role_type, program, batch, facility, status, valid_from, valid_to, source_record_id, notes),
    )


def _add_relationship(
    conn, person_id: str, related_person_id: str, relation_type: str,
    *, source_record_id: int | None = None, confidence: float = 0.8,
    notes: str | None = None, symmetric: bool = False,
) -> bool:
    if person_id == related_person_id:
        return False
    existing = conn.execute(
        "SELECT 1 FROM person_relationships WHERE person_id = ? AND related_person_id = ? AND relation_type = ?",
        (person_id, related_person_id, relation_type),
    ).fetchone()
    if existing:
        return False
    conn.execute(
        """INSERT INTO person_relationships
           (person_id, related_person_id, relation_type, status, source_record_id, confidence, notes)
           VALUES (?, ?, ?, 'active', ?, ?, ?)""",
        (person_id, related_person_id, relation_type, source_record_id, confidence, notes),
    )
    if symmetric:
        return _add_relationship(
            conn, related_person_id, person_id, relation_type,
            source_record_id=source_record_id, confidence=confidence, notes=notes,
        )
    return True


def reconcile_form_images(conn) -> dict[str, int]:
    """Check form image filenames against canonical identifiers (MASTER check)."""
    stats = Counter()
    for rec in conn.execute(
        "SELECT * FROM source_records WHERE source_code = 'FORM_IMAGES' ORDER BY id"
    ).fetchall():
        raw = json.loads(rec["raw_json"])
        file_name = clean_text(get(raw, "FILE_NAME"))
        folder = clean_text(get(raw, "FOLDER"))
        hints = extract_form_ids(file_name)
        resolved: list[tuple[str, str, str]] = []  # (id, person_id, name_hint)
        unresolved: list[dict[str, str]] = []

        for hint in hints:
            val = hint["identifier_value"]
            owners: dict[str, list[str]] = {}
            for ns in form_id_namespaces(val):
                row = conn.execute(
                    "SELECT person_id FROM person_identifiers WHERE identifier_type = ? AND identifier_value = ?",
                    (ns, val),
                ).fetchone()
                if row:
                    owners.setdefault(row["person_id"], []).append(ns)
            if len(owners) == 1:
                pid = next(iter(owners))
                resolved.append((val, pid, hint["name_hint"]))
            elif len(owners) > 1:
                _review(conn, "ambiguous_id", {
                    "identifier_value": val, "file_name": file_name, "folder": folder,
                    "candidate_persons": list(owners), "source_record_ids": [rec["id"]],
                    "reason": "form image ID exists in multiple person clusters",
                })
                stats["ambiguous"] += 1
            else:
                unresolved.append(hint)
                _review(conn, "missing_from_master", {
                    "identifier_value": val,
                    "name_hint": hint["name_hint"],
                    "role_hint": hint["role"],
                    "file_name": file_name,
                    "folder": folder,
                    "source_record_ids": [rec["id"]],
                    "source_code": "FORM_IMAGES",
                })
                stats["missing_from_master"] += 1

        status = "needs_review"
        primary_person = None
        primary_id = None
        if resolved:
            primary_id, primary_person, _ = resolved[0]
            status = "linked" if not unresolved else "needs_review"
        elif unresolved:
            status = "missing_from_master"
        else:
            status = "needs_review"
            _review(conn, "form_image_no_id", {
                "file_name": file_name, "folder": folder, "source_record_ids": [rec["id"]],
                "reason": "no legacy ID in filename; manual OCR/ID check required",
            })
            stats["no_id"] += 1

        conn.execute(
            """INSERT OR IGNORE INTO person_documents
               (source_record_id, person_id, archive, folder, file_name, crc, file_size,
                matched_identifier, id_hints_json, status)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                rec["id"], primary_person, clean_text(get(raw, "ARCHIVE")), folder, file_name,
                clean_text(get(raw, "CRC")), int(get(raw, "FILE_SIZE") or 0), primary_id,
                json.dumps(hints, ensure_ascii=False), status,
            ),
        )
        if primary_person:
            conn.execute(
                "UPDATE source_records SET person_id = ?, link_status = 'linked' WHERE id = ?",
                (primary_person, rec["id"]),
            )
            stats["linked_documents"] += 1
        elif unresolved:
            conn.execute(
                "UPDATE source_records SET highlight_reason = 'missing_from_master' WHERE id = ?",
                (rec["id"],),
            )
        stats["documents"] += 1

        # Two resolvable IDs in one filename usually encode applicant + spouse.
        if len(resolved) == 2:
            (_, p1, n1), (_, p2, n2) = resolved
            added = _add_relationship(
                conn, p1, p2, "spouse_of", source_record_id=rec["id"],
                confidence=0.75, notes=f"form image filename hint: {file_name}", symmetric=True,
            )
            if added:
                stats["form_spouse_links"] += 1
    return dict(stats)


def build_roles(conn) -> dict[str, int]:
    stats = Counter()
    rows = conn.execute(
        """SELECT * FROM source_records
           WHERE COALESCE(ignored, 0) = 0 AND person_id IS NOT NULL
           ORDER BY id"""
    ).fetchall()
    for rec in rows:
        raw = json.loads(rec["raw_json"])
        src, sheet, pid = rec["source_code"], rec["sheet_name"] or "", rec["person_id"]
        if src == "MASTER":
            if sheet == "Member":
                trust_id = normalize_identifier(get(raw, "mbr_id"))
                m = re.match(r"^P([1-7])", trust_id or "")
                if m:
                    _add_role(conn, pid, "pattarai", batch=f"Pattarai{m.group(1)}",
                              facility="Tirunelveli" if int(m.group(1)) <= 5 else "Kutralam",
                              valid_from=parse_date(get(raw, "mbr_date_received")) or None,
                              source_record_id=rec["id"])
                    stats["pattarai"] += 1
            elif sheet == "Non Pattarai":
                _add_role(conn, pid, "non_pattarai",
                          valid_from=parse_date(get(raw, "mbr_date_received")) or None,
                          source_record_id=rec["id"])
                stats["non_pattarai"] += 1
        elif src == "MEMBERS_LIST":
            if sheet.startswith("Pattarai"):
                num = sheet.replace("Pattarai", "")
                _add_role(conn, pid, "pattarai", batch=f"Pattarai{num}",
                          facility="Tirunelveli" if int(num) <= 5 else "Kutralam",
                          source_record_id=rec["id"])
                stats["pattarai"] += 1
            elif sheet == "NonPattarai":
                _add_role(conn, pid, "non_pattarai", source_record_id=rec["id"])
                stats["non_pattarai"] += 1
            elif sheet == "Mounigal":
                _add_role(conn, pid, "mouna_yogigal", facility="Magaragam",
                          source_record_id=rec["id"])
                stats["mouna_yogigal"] += 1
        elif src == "ZOOM_SS":
            if sheet.startswith("Pattarai-"):
                m = re.search(r"Pattarai-?(\d)", sheet)
                if m:
                    _add_role(conn, pid, "pattarai", batch=f"Pattarai{m.group(1)}",
                              facility="Tirunelveli" if int(m.group(1)) <= 5 else "Kutralam",
                              source_record_id=rec["id"])
                    stats["pattarai"] += 1
            elif sheet == "Mouna Yogigal":
                _add_role(conn, pid, "mouna_yogigal", facility="Magaragam",
                          source_record_id=rec["id"])
                stats["mouna_yogigal"] += 1
            elif sheet == "Non Pattarai":
                _add_role(conn, pid, "non_pattarai", source_record_id=rec["id"])
                stats["non_pattarai"] += 1
        elif src == "VOLUNTEERS":
            note = clean_text(get(raw, "Domain", "Willing to work in", "Area of expertise", "Strength")) or None
            _add_role(conn, pid, "volunteer", notes=note, source_record_id=rec["id"])
            stats["volunteer"] += 1
    return dict(stats)


def build_session_calendar(conn) -> dict[str, int]:
    stats = Counter()
    for rec in conn.execute(
        "SELECT * FROM source_records WHERE source_code = 'ZOOM_SS' "
        "AND sheet_name IN ('Planning_2025', 'Planning_2026') ORDER BY id"
    ).fetchall():
        raw = json.loads(rec["raw_json"])
        date_val = get(raw, "Date")
        session_date = parse_date(date_val)
        cancelled = "cancel" in clean_text(date_val).casefold()
        if not session_date:
            if cancelled:
                label = clean_text(get(raw, "Zoom Special session"))
                conn.execute(
                    """INSERT OR IGNORE INTO session_calendar
                       (session_date, status, session_label, host, notes)
                       VALUES (?, 'cancelled', ?, ?, ?)""",
                    ("cancelled:" + label, label, clean_text(get(raw, "Host")) or None,
                     "session cancelled in planning sheet"),
                )
                stats["cancelled"] += 1
            continue
        label = clean_text(get(raw, "Zoom Special session"))
        batch = clean_text(get(raw, "Physical Pattarai")) or None
        weekday = dt.date.fromisoformat(session_date).strftime("%A")
        conn.execute(
            """INSERT OR IGNORE INTO session_calendar
               (session_date, batch, weekday, status, session_label, host, session_by, participants, total_donated, notes)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                session_date, batch, weekday, "cancelled" if cancelled else "scheduled",
                label, clean_text(get(raw, "Host")) or None,
                clean_text(get(raw, "Session by")) or None,
                int(float(get(raw, "Participants") or 0)) or None,
                int(float(get(raw, "Total donated") or 0)) or None,
                clean_text(get(raw, "Time")) or None,
            ),
        )
        stats["scheduled" if not cancelled else "cancelled"] += 1
    return dict(stats)


def build_attendance_and_donations(conn) -> dict[str, int]:
    stats = Counter()
    unverified_donations: list[int] = []
    for rec in conn.execute(
        "SELECT * FROM source_records WHERE source_code = 'ZOOM_SS' AND person_id IS NOT NULL ORDER BY id"
    ).fetchall():
        sheet = rec["sheet_name"] or ""
        if not any(tag in sheet for tag in ("Pattarai", "Mouna Yogigal", "Non Pattarai")):
            continue
        raw = json.loads(rec["raw_json"])
        pid = rec["person_id"]
        facility = "Tirunelveli" if sheet.endswith(("1234", "5")) else (
            "Kutralam" if sheet.endswith(("6", "7")) else None
        )
        for col, val in raw.items():
            if col.startswith("_") or val is None:
                continue
            text = clean_text(val)
            if not text or text in {"-", "--", "NA", "N/A", "#DIV/0!"}:
                continue
            header = clean_text(col)
            if "Amount Donated/Date" in header:
                amount, don_date = parse_donation(text)
                if amount is None and don_date is None:
                    if text.casefold() in {"donated", "paid", "yes", "y"}:
                        unverified_donations.append(rec["id"])
                    continue
                cycle = "2025-2026" if "2025-2026" in header else (
                    "2024-2025" if "2024-2025" in header else None
                )
                conn.execute(
                    """INSERT INTO donations
                       (person_id, amount, donation_date, source_record_id, notes)
                       VALUES (?, ?, ?, ?, ?)""",
                    (pid, amount, don_date, rec["id"], f"{sheet} | {header} | {text}"),
                )
                if don_date:
                    year = int(don_date[:4])
                    end = f"{dt.date(year + 1, int(don_date[5:7]), int(don_date[8:10])).isoformat()}"
                    conn.execute(
                        """INSERT INTO subscription_eligibility
                           (person_id, year, eligible_from, eligible_to, notes)
                           VALUES (?, ?, ?, ?, ?)""",
                        (pid, year, don_date, end, f"yearly special-session donation ({cycle or 'unknown cycle'})"),
                    )
                stats["donations"] += 1
                continue

            marker = text.upper()
            if marker in SESSION_MARKERS and (
                ATTENDANCE_DATE_HEADER.match(header) or ATTENDANCE_LABEL_HEADER.match(header)
            ):
                if ATTENDANCE_DATE_HEADER.match(header):
                    session_date = header[:10]
                    label = header
                else:
                    session_date = header
                    label = header
                conn.execute(
                    """INSERT OR IGNORE INTO session_attendance
                       (person_id, session_date, session_label, session_type, facility, present, source_record_id)
                       VALUES (?, ?, ?, 'special', ?, 1, ?)""",
                    (pid, session_date, label, facility, rec["id"]),
                )
                stats["attendance"] += 1

    # Donor role from observed donations
    conn.execute(
        """INSERT INTO person_roles (person_id, role_type, status, source_record_id, notes)
           SELECT DISTINCT d.person_id, 'donor', 'active', MIN(d.source_record_id),
                  'derived from parsed donation records'
           FROM donations d GROUP BY d.person_id"""
    )
    stats["donors"] = conn.execute(
        "SELECT COUNT(*) FROM person_roles WHERE role_type = 'donor'"
    ).fetchone()[0]
    if unverified_donations:
        _review(conn, "donation_unverified", {
            "count": len(unverified_donations),
            "source_record_ids": sorted(set(unverified_donations))[:50],
            "reason": "donation marker without amount or date; manual verification needed",
        })
        stats["donation_unverified_groups"] = 1
    return dict(stats)


def build_relationships(conn) -> dict[str, int]:
    stats = Counter()
    rows = conn.execute(
        "SELECT * FROM source_records WHERE source_code = 'MASTER' "
        "AND sheet_name IN ('Member', 'Non Pattarai') AND person_id IS NOT NULL ORDER BY id"
    ).fetchall()
    for rec in rows:
        raw = json.loads(rec["raw_json"])
        pid = rec["person_id"]
        spouse_id = normalize_identifier(get(raw, "Spouse ID", "Spouse id"))
        spouse_pid = _lookup_person_by_id(conn, spouse_id) if spouse_id else None
        if not spouse_pid:
            spouse_name = get(raw, "Spouse name")
            if spouse_name and clean_text(spouse_name) not in {"-", "--", "NA"}:
                spouse_pid = _unique_person_by_name(conn, spouse_name)
                if not spouse_pid:
                    _review(conn, "relationship_candidate", {
                        "person_id": pid, "person_name": clean_text(get(raw, "mbr_fname")),
                        "relation_type": "spouse_of", "candidate_name": clean_text(spouse_name),
                        "candidate_id": spouse_id, "source_record_ids": [rec["id"]],
                    })
                    stats["spouse_candidates"] += 1
        if spouse_pid:
            added = _add_relationship(
                conn, pid, spouse_pid, "spouse_of", source_record_id=rec["id"],
                confidence=0.9 if spouse_id else 0.7, symmetric=True,
            )
            stats["spouse_links"] += int(added)

        for col, rel in (
            ("mbr_children1_name", "parent_of"),
            ("mbr_children2_name", "parent_of"),
            ("3rd Children", "parent_of"),
            ("3rd child name", "parent_of"),
        ):
            child_name = get(raw, col)
            if not child_name or clean_text(child_name) in {"-", "--", "NA"}:
                continue
            child_pid = _unique_person_by_name(conn, child_name)
            if child_pid:
                added = _add_relationship(
                    conn, pid, child_pid, rel, source_record_id=rec["id"],
                    confidence=0.7, notes=f"MASTER {col}",
                )
                stats["child_links"] += int(added)
            else:
                _review(conn, "relationship_candidate", {
                    "person_id": pid, "person_name": clean_text(get(raw, "mbr_fname")),
                    "relation_type": rel, "candidate_name": clean_text(child_name),
                    "source_record_ids": [rec["id"]],
                })
                stats["child_candidates"] += 1

        referrer = get(raw, "mbr_refered_by")
        if referrer and clean_text(referrer) not in {"-", "--", "NA"}:
            ref_pid = _unique_person_by_name(conn, referrer)
            if ref_pid:
                added = _add_relationship(
                    conn, ref_pid, pid, "referrer_of", source_record_id=rec["id"],
                    confidence=0.65, notes="MASTER mbr_refered_by",
                )
                stats["referrer_links"] += int(added)
            else:
                _review(conn, "relationship_candidate", {
                    "person_id": pid, "person_name": clean_text(get(raw, "mbr_fname")),
                    "relation_type": "referrer_of", "candidate_name": clean_text(referrer),
                    "source_record_ids": [rec["id"]],
                })
                stats["referrer_candidates"] += 1
    return dict(stats)


def seed_policy_rules(conn) -> int:
    """Encode time-dependent rules as data (Phase 2 APIs evaluate these)."""
    rules = [
        ("annual_donation_special_sessions", "Yearly donation for special-session eligibility",
         {"requires_annual_donation": True, "session_type": "special", "validity_months": 12},
         None, None, "requirements"),
        ("special_session_weekday_from_2027", "Thursday special sessions move to Friday from 2027",
         {"before": "2027-01-01", "weekday_before": "Thursday", "from": "2027-01-01", "weekday_from": "Friday"},
         "2027-01-01", None, "requirements"),
        ("non_pattarai_special_sessions", "Non-pattarai had special sessions earlier but not from 2027",
         {"eligible_until": "2026-12-31", "eligible_from_2027": False},
         None, "2026-12-31", "requirements"),
        ("cancelled_sessions", "Cancelled sessions are recorded with status=cancelled",
         {"marker": "Session cancelled", "handling": "exclude_from_attendance_and_eligibility"},
         None, None, "ZOOM_SS/Planning_2025,Planning_2026"),
        ("zoom_general_attendance", "General Zoom attendance comes from the Zoom integrator",
         {"source": "zoom_integrator", "session_type": "general"},
         None, None, "requirements"),
        ("hardcopy_applications_on_hold", "Hard-copy applications on hold (not digitised yet)",
         {"status": "on_hold"}, None, None, "requirements"),
        ("center_id_inference_note", "Pattarai 6/7 center IDs were inferred from forms where missing",
         {"batches": ["Pattarai6", "Pattarai7"], "inferred": True},
         None, None, "MASTER/Doubts"),
    ]
    for code, title, payload, eff_from, eff_to, source in rules:
        conn.execute(
            """INSERT OR IGNORE INTO policy_rules
               (rule_code, title, rule_json, effective_from, effective_to, status, source)
               VALUES (?, ?, ?, ?, ?, 'active', ?)""",
            (code, title, json.dumps(payload, ensure_ascii=False), eff_from, eff_to, source),
        )
    return len(rules)


def run_enrichment() -> dict[str, Any]:
    conn = get_connection()
    try:
        with transaction(conn):
            result = {
                "documents": reconcile_form_images(conn),
                "roles": build_roles(conn),
                "role_dedupe": dedupe_roles(conn),
                "calendar": build_session_calendar(conn),
                "participation": build_attendance_and_donations(conn),
                "relationships": build_relationships(conn),
                "policy_rules": seed_policy_rules(conn),
            }
        return result
    finally:
        conn.close()


def dedupe_roles(conn) -> int:
    """Remove exact duplicate role rows (same person/type/program/batch/facility/status/dates)."""
    removed = 0
    rows = conn.execute("SELECT * FROM person_roles ORDER BY person_id, id").fetchall()
    seen: dict[tuple, int] = {}
    for r in rows:
        d = dict(r)
        key = (
            d["person_id"], d["role_type"], d.get("program") or "", d.get("batch") or "",
            d.get("facility") or "", d.get("status") or "", d.get("valid_from") or "",
            d.get("valid_to") or "",
        )
        if key in seen:
            conn.execute("DELETE FROM person_roles WHERE id=?", (d["id"],))
            removed += 1
        else:
            seen[key] = d["id"]
    return removed
