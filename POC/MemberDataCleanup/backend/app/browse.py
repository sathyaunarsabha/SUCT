"""Read-only browse, directory and profile endpoints for Member Management Phase 1.

These endpoints turn raw canonical tables into human-readable browsing data:
friendly labels, browsable/filterable directory, structured Person 360 profile,
role timeline, source-vs-canonical conflict evidence, and meaningful overview counts.
"""

from __future__ import annotations

import json
from collections import defaultdict
from typing import Any

from fastapi import APIRouter, HTTPException, Query

from .database import transaction

router = APIRouter(prefix="/api", tags=["browse"])

ORIGIN_LABELS = {
    "THU": "Thulir", "GUR": "Gurukulam", "PAT": "Pattarai", "MYG": "Mouna yogigal",
    "NPT": "Non-pattarai", "DON": "Donor", "VOL": "Volunteer", "STF": "Staff",
    "TRS": "Trustee", "GEN": "General",
}
ROLE_LABELS = {
    "thulir": "Thulir", "gurukulam": "Gurukulam", "pattarai": "Pattarai",
    "mouna_yogigal": "Mouna yogigal", "non_pattarai": "Non-pattarai",
    "donor": "Donor", "mounam_participant": "Mounam participant",
    "visitor": "Visitor", "volunteer": "Volunteer", "staff": "Staff",
    "maintenance_staff": "Maintenance staff", "trustee": "Trustee",
}
ID_TYPE_LABELS = {
    "trust_pattarai_id": "Trust / Pattarai ID",
    "trust_member_id": "Trust member ID",
    "trust_id": "Trust ID",
    "tirunelveli_id": "Tirunelveli center ID",
    "kutralam_id": "Kutralam center ID",
    "center_id": "Center ID",
    "non_pattarai_id": "Non-pattarai ID",
    "mouna_yogigal_id": "Mouna yogigal ID",
    "master_application_id": "MASTER application ID",
    "sbi_running_no": "SBI statement row no.",
    "np_running_no": "Non-pattarai running no.",
    "zoom_ss_id": "Zoom sheet ID",
}
TRUST_ID_TYPES = ("trust_pattarai_id", "trust_member_id", "trust_id")
CENTER_ID_TYPES = ("tirunelveli_id", "kutralam_id", "center_id")
REVIEW_LABELS = {
    "unmatched_id": "Legacy ID matches nothing",
    "ambiguous_id": "Ambiguous / multiple IDs",
    "sbi_name_match": "SBI statement name to confirm",
    "master_doubts": "MASTER doubts",
    "missing_from_master": "Form image missing from MASTER",
    "form_image_no_id": "Form image has no readable ID",
    "relationship_candidate": "Possible relationship",
    "donation_unverified": "Unverified donation",
    "mysql_match_candidate": "PHP/MySQL record needs review",
    "delta_update": "New data in repeat import",
}
FIELD_LABELS = {
    "phone_normalized": "Phone (canonical)",
    "phone_raw": "Phone (as written)",
    "email": "Email",
    "address": "Address",
    "city": "City",
    "date_of_birth": "Date of birth",
    "gender": "Gender",
    "document_ref": "ID / document reference",
    "full_name": "Full name",
    "status": "Status",
    "origin_date": "Earliest verified date",
}
NAME_SOURCE_LABELS = {
    "member_data": "Member data",
    "sbi_statement": "SBI statement",
    "form_image": "Form image",
    "center_sheet": "Center sheet",
}
CATEGORY_BY_ID_TYPE = {
    "trust_pattarai_id": "trust", "trust_member_id": "trust", "trust_id": "trust",
    "tirunelveli_id": "center", "kutralam_id": "center", "center_id": "center",
}


def _in_clause(values: list[Any]) -> tuple[str, list[Any]]:
    return ",".join("?" for _ in values), list(values)


def _safe_json(raw: str | None) -> Any:
    if not raw:
        return None
    try:
        return json.loads(raw)
    except (ValueError, TypeError):
        return None


def _raw_pairs(raw: str | None) -> list[list[str]]:
    obj = _safe_json(raw)
    if not isinstance(obj, dict):
        return []
    return [[str(k), "" if v is None else str(v)] for k, v in obj.items() if not str(k).startswith("_")]


def _label(table: dict[str, str], code: str | None) -> str:
    return table.get(code or "", code or "—")


@router.get("/browse-meta")
def browse_meta():
    with transaction() as conn:
        origins = [r[0] for r in conn.execute("SELECT DISTINCT origin_code FROM person ORDER BY origin_code")]
        roles = [r[0] for r in conn.execute("SELECT DISTINCT role_type FROM person_roles ORDER BY role_type")]
        batches = [r[0] for r in conn.execute(
            "SELECT DISTINCT batch FROM person_roles WHERE batch IS NOT NULL AND batch != '' ORDER BY batch")]
        facilities = [r[0] for r in conn.execute(
            "SELECT DISTINCT facility FROM person_roles WHERE facility IS NOT NULL AND facility != '' ORDER BY facility")]
        id_types = [r[0] for r in conn.execute("SELECT DISTINCT identifier_type FROM person_identifiers ORDER BY identifier_type")]
        review_types = [r[0] for r in conn.execute("SELECT DISTINCT item_type FROM review_items ORDER BY item_type")]
    return {
        "origins": [{"code": c, "label": _label(ORIGIN_LABELS, c)} for c in origins],
        "roles": [{"code": c, "label": _label(ROLE_LABELS, c)} for c in roles],
        "batches": batches,
        "facilities": facilities,
        "id_types": [{"code": c, "label": _label(ID_TYPE_LABELS, c)} for c in id_types],
        "review_types": [{"code": c, "label": _label(REVIEW_LABELS, c)} for c in review_types],
        "labels": {
            "origins": ORIGIN_LABELS, "roles": ROLE_LABELS, "id_types": ID_TYPE_LABELS,
            "review_types": REVIEW_LABELS, "fields": FIELD_LABELS, "name_sources": NAME_SOURCE_LABELS,
        },
    }


@router.get("/overview")
def overview():
    """Business-friendly summary of the canonical dataset and cleanup queues."""
    with transaction() as conn:
        def rows(sql: str, params: tuple = ()) -> list[dict[str, Any]]:
            return [dict(r) for r in conn.execute(sql, params).fetchall()]

        counts = {
            "persons": conn.execute("SELECT COUNT(*) FROM person").fetchone()[0],
            "identifiers": conn.execute("SELECT COUNT(*) FROM person_identifiers").fetchone()[0],
            "roles": conn.execute("SELECT COUNT(*) FROM person_roles").fetchone()[0],
            "names": conn.execute("SELECT COUNT(*) FROM person_names").fetchone()[0],
            "donations": conn.execute("SELECT COUNT(*) FROM donations").fetchone()[0],
            "relationships": conn.execute("SELECT COUNT(*) FROM person_relationships").fetchone()[0],
            "documents": conn.execute("SELECT COUNT(*) FROM person_documents").fetchone()[0],
            "source_records": conn.execute("SELECT COUNT(*) FROM source_records").fetchone()[0],
            "pending_reviews": conn.execute("SELECT COUNT(*) FROM review_items WHERE status='pending'").fetchone()[0],
            "pending_candidates": conn.execute("SELECT COUNT(*) FROM match_candidates WHERE status='pending'").fetchone()[0],
        }
        by_origin = [
            {"code": r["origin_code"], "label": _label(ORIGIN_LABELS, r["origin_code"]), "count": r["n"]}
            for r in rows("SELECT origin_code, COUNT(*) n FROM person GROUP BY origin_code ORDER BY n DESC")
        ]
        by_role = [
            {"code": r["role_type"], "label": _label(ROLE_LABELS, r["role_type"]), "count": r["n"]}
            for r in rows("SELECT role_type, COUNT(*) n FROM person_roles GROUP BY role_type ORDER BY n DESC")
        ]
        by_batch = rows(
            """SELECT COALESCE(batch,'(no batch)') batch, COALESCE(facility,'') facility,
                      COUNT(DISTINCT person_id) n
               FROM person_roles GROUP BY batch, facility ORDER BY n DESC LIMIT 12"""
        )
        review_by_type = [
            {"code": r["item_type"], "label": _label(REVIEW_LABELS, r["item_type"]), "count": r["n"]}
            for r in rows(
                "SELECT item_type, COUNT(*) n FROM review_items WHERE status='pending' GROUP BY item_type ORDER BY n DESC"
            )
        ]
        documents_by_status = rows("SELECT status, COUNT(*) n FROM person_documents GROUP BY status ORDER BY status")
        id_types = [
            {"code": r["identifier_type"], "label": _label(ID_TYPE_LABELS, r["identifier_type"]), "count": r["n"]}
            for r in rows("SELECT identifier_type, COUNT(*) n FROM person_identifiers GROUP BY identifier_type ORDER BY n DESC")
        ]
        name_sources = [
            {"code": r["name_source"], "label": _label(NAME_SOURCE_LABELS, r["name_source"]), "count": r["n"]}
            for r in rows("SELECT name_source, COUNT(*) n FROM person_names GROUP BY name_source ORDER BY n DESC")
        ]
        coverage = rows(
            """SELECT
                 SUM(CASE WHEN EXISTS (SELECT 1 FROM person_identifiers i
                       WHERE i.person_id=p.person_id AND i.identifier_type IN ('trust_pattarai_id','trust_member_id','trust_id')) THEN 1 ELSE 0 END) trust_id,
                 SUM(CASE WHEN EXISTS (SELECT 1 FROM person_identifiers i
                       WHERE i.person_id=p.person_id AND i.identifier_type IN ('tirunelveli_id','kutralam_id','center_id')) THEN 1 ELSE 0 END) center_id,
                 SUM(CASE WHEN EXISTS (SELECT 1 FROM person_names n
                       WHERE n.person_id=p.person_id AND n.name_source='sbi_statement') THEN 1 ELSE 0 END) sbi_names,
                 SUM(CASE WHEN EXISTS (SELECT 1 FROM review_items r
                       WHERE r.person_id=p.person_id AND r.status='pending') THEN 1 ELSE 0 END) flagged
               FROM person p"""
        )[0]
        donations = rows(
            """SELECT COUNT(*) n, SUM(amount) total,
                      SUM(CASE WHEN receipt_no IS NOT NULL THEN 1 ELSE 0 END) with_receipt,
                      SUM(CASE WHEN form_10be_ref IS NOT NULL THEN 1 ELSE 0 END) with_10be
               FROM donations"""
        )[0]
        recent_imports = rows(
            "SELECT id, source_code, file_name, row_count, status, imported_at FROM import_batches ORDER BY id DESC LIMIT 6"
        )
    return {
        "counts": counts, "by_origin": by_origin, "by_role": by_role, "by_batch": by_batch,
        "review_by_type": review_by_type, "documents_by_status": documents_by_status,
        "id_types": id_types, "name_sources": name_sources,
        "coverage": coverage, "donations": donations, "recent_imports": recent_imports,
    }


@router.get("/directory")
def directory(
    q: str = "",
    origin: str | None = None,
    role: str | None = None,
    batch: str | None = None,
    facility: str | None = None,
    status: str | None = None,
    has_review: bool = False,
    has_trust_id: bool = False,
    has_center_id: bool = False,
    has_multi_batch: bool = False,
    spiritual_status: str | None = None,
    sort: str = "name",
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
):
    """Browsable, filterable paginated member directory with role chips and ID coverage."""
    where: list[str] = []
    params: list[Any] = []
    term = q.strip()
    if term:
        like = f"%{term}%"
        where.append(
            """(p.full_name LIKE ? OR p.member_code LIKE ? OR p.phone_normalized LIKE ?
                OR EXISTS (SELECT 1 FROM person_identifiers iq
                           WHERE iq.person_id = p.person_id AND iq.identifier_value LIKE ?))"""
        )
        params.extend([like, like, like, like])
    if origin:
        where.append("p.origin_code = ?")
        params.append(origin)
    if status:
        where.append("p.status = ?")
        params.append(status)
    if role:
        where.append("EXISTS (SELECT 1 FROM person_roles r WHERE r.person_id = p.person_id AND r.role_type = ?)")
        params.append(role)
    if batch:
        where.append("EXISTS (SELECT 1 FROM person_roles r WHERE r.person_id = p.person_id AND r.batch = ?)")
        params.append(batch)
    if facility:
        where.append("EXISTS (SELECT 1 FROM person_roles r WHERE r.person_id = p.person_id AND r.facility = ?)")
        params.append(facility)
    if has_review:
        where.append(
            """(EXISTS (SELECT 1 FROM review_items ri WHERE ri.person_id = p.person_id AND ri.status = 'pending')
                OR EXISTS (SELECT 1 FROM match_candidates mc WHERE mc.candidate_person_id = p.person_id AND mc.status = 'pending'))"""
        )
    if has_trust_id:
        where.append("EXISTS (SELECT 1 FROM person_identifiers i WHERE i.person_id = p.person_id AND i.identifier_type IN ('trust_pattarai_id','trust_member_id','trust_id'))")
    if has_center_id:
        where.append("EXISTS (SELECT 1 FROM person_identifiers i WHERE i.person_id = p.person_id AND i.identifier_type IN ('tirunelveli_id','kutralam_id','center_id'))")
    if spiritual_status:
        where.append("COALESCE(p.spiritual_status,'none') = ?")
        params.append(spiritual_status)
    if has_multi_batch:
        where.append("""EXISTS (
            SELECT 1 FROM person_roles r
            WHERE r.person_id = p.person_id AND r.batch IS NOT NULL AND TRIM(r.batch) != ''
            GROUP BY r.person_id HAVING COUNT(DISTINCT r.batch) > 1
        )""")
    clause = (" WHERE " + " AND ".join(where)) if where else ""
    order_by = {
        "name": "p.full_name COLLATE NOCASE",
        "code": "p.member_code",
        "trust_id": """COALESCE(
            (SELECT i.identifier_value FROM person_identifiers i
             WHERE i.person_id = p.person_id AND i.identifier_type IN ('trust_pattarai_id','trust_member_id','trust_id')
             ORDER BY CASE i.identifier_type WHEN 'trust_pattarai_id' THEN 0 WHEN 'trust_member_id' THEN 1 ELSE 2 END, i.id LIMIT 1),
            p.member_code) COLLATE NOCASE, p.full_name COLLATE NOCASE""",
        "origin": "p.origin_code, p.member_code",
        "recent": "p.created_at DESC, p.member_code",
    }.get(sort, "p.full_name COLLATE NOCASE")

    with transaction() as conn:
        total = conn.execute(f"SELECT COUNT(*) FROM person p{clause}", params).fetchone()[0]
        page = [dict(r) for r in conn.execute(
            f"SELECT p.person_id, p.member_code, p.origin_code, p.origin_source, p.origin_date, "
            f"p.full_name, p.phone_normalized, p.email, p.date_of_birth, p.gender, p.city, p.status, "
            f"COALESCE(p.spiritual_status,'none') AS spiritual_status, p.spiritual_batch, "
            f"(SELECT i.identifier_value FROM person_identifiers i WHERE i.person_id=p.person_id AND i.identifier_type IN ('trust_pattarai_id','trust_member_id','trust_id') ORDER BY CASE i.identifier_type WHEN 'trust_pattarai_id' THEN 0 WHEN 'trust_member_id' THEN 1 ELSE 2 END, i.id LIMIT 1) AS trust_id_primary "
            f"FROM person p{clause} ORDER BY {order_by} LIMIT ? OFFSET ?",
            [*params, limit, offset],
        ).fetchall()]
        ids = [p["person_id"] for p in page]
        if not ids:
            return {"total": total, "items": []}
        ph, idp = _in_clause(ids)

        roles_by_person: dict[str, list[dict[str, Any]]] = defaultdict(list)
        seen_roles: set[tuple] = set()
        for r in conn.execute(f"SELECT person_id, role_type, program, batch, facility, status, valid_from, valid_to FROM person_roles WHERE person_id IN ({ph})", idp):
            d = dict(r)
            key = (d["person_id"], d["role_type"], d["batch"], d["facility"], d["status"])
            if key not in seen_roles:
                seen_roles.add(key)
                d["label"] = _label(ROLE_LABELS, d["role_type"])
                roles_by_person[d["person_id"]].append(d)

        ids_by_person: dict[str, list[dict[str, Any]]] = defaultdict(list)
        for r in conn.execute(f"SELECT person_id, identifier_type, identifier_value, source_code FROM person_identifiers WHERE person_id IN ({ph}) ORDER BY identifier_type, identifier_value", idp):
            d = dict(r)
            d["label"] = _label(ID_TYPE_LABELS, d["identifier_type"])
            d["category"] = CATEGORY_BY_ID_TYPE.get(d["identifier_type"], "other")
            ids_by_person[d["person_id"]].append(d)

        review_counts = {
            r["person_id"]: r["n"] for r in conn.execute(
                f"SELECT person_id, COUNT(*) n FROM review_items WHERE status='pending' AND person_id IN ({ph}) GROUP BY person_id",
                idp,
            )
        }
        candidate_counts = {
            r["candidate_person_id"]: r["n"] for r in conn.execute(
                f"SELECT candidate_person_id, COUNT(*) n FROM match_candidates WHERE status='pending' AND candidate_person_id IN ({ph}) GROUP BY candidate_person_id",
                idp,
            )
        }
        doc_counts = {
            r["person_id"]: r["n"] for r in conn.execute(
                f"SELECT person_id, COUNT(*) n FROM person_documents WHERE person_id IN ({ph}) GROUP BY person_id",
                idp,
            )
        }
        names_by_person: dict[str, list[str]] = defaultdict(list)
        for r in conn.execute(f"SELECT person_id, name_source FROM person_names WHERE person_id IN ({ph})", idp):
            names_by_person[r["person_id"]].append(r["name_source"])

        year = __import__("datetime").date.today().year
        start, end = f"{year}-01-01", f"{year}-12-31"
        special_enabled = {
            r["person_id"] for r in conn.execute(
                f"""SELECT DISTINCT person_id FROM subscription_eligibility
                     WHERE person_id IN ({ph}) AND COALESCE(eligible_to,'9999-12-31') >= ?
                       AND COALESCE(eligible_from,'0000-01-01') <= ?""",
                [*idp, start, end],
            )
        }
        special_enabled.update(
            r["person_id"] for r in conn.execute(
                f"""SELECT DISTINCT person_id FROM source_records
                     WHERE person_id IN ({ph}) AND source_code='ZOOM_SS' AND COALESCE(ignored,0)=0""",
                idp,
            )
        )

    items = []
    for p in page:
        pid = p["person_id"]
        identifiers = ids_by_person.get(pid, [])
        roles = roles_by_person.get(pid, [])
        batches = sorted({r["batch"] for r in roles if r.get("batch")})
        items.append({
            **p,
            "origin_label": _label(ORIGIN_LABELS, p["origin_code"]),
            "roles": roles,
            "role_labels": sorted({r["label"] for r in roles}),
            "batches": batches,
            "multi_batch": len(batches) > 1,
            "special_session_enabled": pid in special_enabled,
            "effective_spiritual_status": "active" if pid in special_enabled or p.get("spiritual_status") == "active" else (p.get("spiritual_status") or "none"),
            "trust_ids": [i["identifier_value"] for i in identifiers if i["category"] == "trust"],
            "center_ids": [i["identifier_value"] for i in identifiers if i["category"] == "center"],
            "other_id_count": sum(1 for i in identifiers if i["category"] == "other"),
            "pending_reviews": review_counts.get(pid, 0),
            "pending_candidates": candidate_counts.get(pid, 0),
            "documents": doc_counts.get(pid, 0),
            "name_sources": sorted(set(names_by_person.get(pid, []))),
        })
    return {"total": total, "items": items}


def _special_session_status(conn, person_id: str, year: int | None = None) -> dict[str, Any]:
    """Computed status for the current Jan-Dec special-session window (not a stored role)."""
    year = year or __import__("datetime").date.today().year
    start, end = f"{year}-01-01", f"{year}-12-31"
    elig = conn.execute(
        """SELECT id, year, eligible_from, eligible_to, notes FROM subscription_eligibility
           WHERE person_id = ? AND COALESCE(eligible_to, '9999-12-31') >= ?
             AND COALESCE(eligible_from, '0000-01-01') <= ?""",
        (person_id, start, end),
    ).fetchall()
    zoom = conn.execute(
        """SELECT id, sheet_name, row_number, external_key FROM source_records
           WHERE person_id = ? AND source_code = 'ZOOM_SS' AND COALESCE(ignored, 0) = 0""",
        (person_id,),
    ).fetchall()
    enabled = bool(elig) or bool(zoom)
    return {
        "year": year,
        "window": f"{start}..{end}",
        "enabled": enabled,
        "eligibility_rows": [dict(r) for r in elig],
        "zoom_ss_rows": [dict(r) for r in zoom],
        "source": "eligibility" if elig else ("zoom_ss" if zoom else None),
    }


@router.get("/persons/{person_id}/profile")
def person_profile(person_id: str):
    """Structured Person 360 view: identity, legacy IDs, role timeline, evidence and review flags."""
    with transaction() as conn:
        person = conn.execute("SELECT * FROM person WHERE person_id = ?", (person_id,)).fetchone()
        if not person:
            raise HTTPException(404, "Person not found")
        result = dict(person)
        result["origin_label"] = _label(ORIGIN_LABELS, person["origin_code"])
        result["special_session"] = _special_session_status(conn, person_id)
        stored_spiritual = person["spiritual_status"] or "none"
        effective_spiritual = "active" if (result["special_session"]["enabled"] or stored_spiritual == "active") else stored_spiritual
        result["effective_spiritual_status"] = effective_spiritual

        def fetch(sql: str, params: tuple = ()) -> list[dict[str, Any]]:
            return [dict(r) for r in conn.execute(sql, params).fetchall()]

        identifiers = fetch("SELECT * FROM person_identifiers WHERE person_id = ? ORDER BY identifier_type, identifier_value", (person_id,))
        for i in identifiers:
            i["label"] = _label(ID_TYPE_LABELS, i["identifier_type"])
            i["category"] = CATEGORY_BY_ID_TYPE.get(i["identifier_type"], "other")
        result["identifiers"] = identifiers
        result["legacy"] = {
            "trust_ids": [i for i in identifiers if i["category"] == "trust"],
            "center_ids": [i for i in identifiers if i["category"] == "center"],
            "other_ids": [i for i in identifiers if i["category"] == "other"],
        }

        names = fetch("SELECT * FROM person_names WHERE person_id = ? ORDER BY is_primary DESC, name_source, full_name", (person_id,))
        for n in names:
            n["source_label"] = _label(NAME_SOURCE_LABELS, n["name_source"])
        result["names"] = names

        roles = fetch("SELECT * FROM person_roles WHERE person_id = ? ORDER BY COALESCE(valid_from,'9999'), role_type, batch", (person_id,))
        for r in roles:
            r["label"] = _label(ROLE_LABELS, r["role_type"])
        result["roles"] = roles
        role_batches = sorted({r["batch"] for r in roles if r.get("batch")})
        result["batches"] = role_batches
        result["multi_batch_warning"] = (
            f"Person appears in multiple batches ({', '.join(role_batches)}) - verify roles"
            if len(role_batches) > 1 else None
        )
        result["duplicate_role_count"] = sum(1 for r in roles if r.get("duplicate_of"))

        donations = fetch("SELECT * FROM donations WHERE person_id = ? ORDER BY COALESCE(donation_date,'9999') DESC", (person_id,))
        result["donations"] = donations
        eligibility = fetch("SELECT * FROM subscription_eligibility WHERE person_id = ? ORDER BY COALESCE(year,0) DESC", (person_id,))
        result["eligibility"] = eligibility

        cancelled_dates = {
            r["session_date"] for r in conn.execute("SELECT session_date FROM session_calendar WHERE status='cancelled'")
        }
        attendance = fetch("SELECT * FROM session_attendance WHERE person_id = ? ORDER BY session_date", (person_id,))
        for a in attendance:
            a["session_status"] = "cancelled" if a["session_date"] in cancelled_dates else "held"
            a["present_label"] = "Present" if a["present"] else "Absent"
        result["attendance"] = attendance
        result["sittings"] = fetch("SELECT * FROM mounam_sittings WHERE person_id = ? ORDER BY sitting_no, batch_date", (person_id,))
        result["documents"] = fetch("SELECT * FROM person_documents WHERE person_id = ? ORDER BY status, file_name", (person_id,))

        relation_labels = {r["code"]: dict(r) for r in conn.execute("SELECT * FROM relation_types")}
        relationships = fetch(
            """SELECT r.*, p.full_name AS related_name, p.member_code AS related_code,
                      p.origin_code AS related_origin
               FROM person_relationships r JOIN person p ON p.person_id = r.related_person_id
               WHERE r.person_id = ? ORDER BY r.relation_type""",
            (person_id,),
        )
        related_from = fetch(
            """SELECT r.*, p.full_name AS related_name, p.member_code AS related_code,
                      p.origin_code AS related_origin
               FROM person_relationships r JOIN person p ON p.person_id = r.person_id
               WHERE r.related_person_id = ? ORDER BY r.relation_type""",
            (person_id,),
        )
        for rel in relationships + related_from:
            rt = relation_labels.get(rel["relation_type"], {})
            rel["relation_label"] = rt.get("label", rel["relation_type"])
            rel["category"] = rt.get("category", "other")
        result["relationships"] = relationships
        result["related_from"] = related_from

        result["review_items"] = fetch(
            """SELECT id, item_type, status, payload_json, reviewed_at, review_notes
               FROM review_items WHERE person_id = ? ORDER BY status DESC, id DESC""",
            (person_id,),
        )
        for ri in result["review_items"]:
            ri["label"] = _label(REVIEW_LABELS, ri["item_type"])
            ri["payload"] = _safe_json(ri["payload_json"])
        result["match_candidates"] = fetch(
            """SELECT mc.id, mc.score, mc.status, mc.reasons_json, s.source_code, s.sheet_name,
                      s.row_number, s.raw_json
               FROM match_candidates mc JOIN source_records s ON s.id = mc.source_record_id
               WHERE mc.candidate_person_id = ? ORDER BY mc.score DESC""",
            (person_id,),
        )
        for mc in result["match_candidates"]:
            mc["reasons"] = _safe_json(mc["reasons_json"])
            mc["raw_pairs"] = _raw_pairs(mc["raw_json"])

        sources = fetch(
            """SELECT id, source_code, sheet_name, row_number, link_status, highlight_reason,
                      raw_json, external_key
               FROM source_records WHERE person_id = ? ORDER BY source_code, sheet_name, row_number""",
            (person_id,),
        )
        for s in sources:
            s["raw_pairs"] = _raw_pairs(s["raw_json"])
        result["source_records"] = sources
        source_by_id = {s["id"]: s for s in sources}

        provenance = fetch("SELECT * FROM field_provenance WHERE person_id = ? ORDER BY field_name, is_current DESC, id DESC", (person_id,))
        for pr in provenance:
            src = source_by_id.get(pr["source_record_id"])
            pr["field_label"] = _label(FIELD_LABELS, pr["field_name"])
            pr["source_code"] = src["source_code"] if src else None
            pr["sheet_name"] = src["sheet_name"] if src else None
            pr["row_number"] = src["row_number"] if src else None
        result["provenance"] = provenance

        # Conflict evidence: field values seen from more than one source/value
        variants: dict[str, list[dict[str, Any]]] = defaultdict(list)
        for pr in provenance:
            val = pr["value"]
            if val is None or str(val).strip() == "":
                continue
            origin = pr["source_code"] or "unknown source"
            entry = {"value": val, "source": origin, "sheet": pr["sheet_name"], "row": pr["row_number"], "current": bool(pr["is_current"])}
            if entry not in variants[pr["field_name"]]:
                variants[pr["field_name"]].append(entry)
        for n in names:
            variants["full_name"].append({
                "value": n["full_name"], "source": n["source_label"],
                "sheet": None, "row": None, "current": bool(n["is_primary"]),
            })
        result["conflicts"] = [
            {"field_name": field, "field_label": _label(FIELD_LABELS, field), "values": vals}
            for field, vals in sorted(variants.items())
            if len({str(v["value"]) for v in vals}) > 1 or (field == "full_name" and len(vals) > 1)
        ]

        # Chronological story: roles, donations, eligibility, attendance, sittings
        timeline: list[dict[str, Any]] = []
        for r in roles:
            detail = " / ".join(str(x) for x in (r["batch"], r["facility"], r["program"]) if x)
            timeline.append({"date": r["valid_from"], "end_date": r["valid_to"], "kind": "role",
                             "label": r["label"], "detail": detail, "status": r["status"]})
        for d in donations:
            amount = f"₹{d['amount']:,.0f}" if d.get("amount") is not None else "Amount not captured"
            detail = " · ".join(str(x) for x in (d["mode"], d["receipt_no"], d["notes"]) if x)
            timeline.append({"date": d["donation_date"], "end_date": None, "kind": "donation",
                             "label": amount, "detail": detail, "status": "recorded"})
        for e in eligibility:
            timeline.append({"date": e["eligible_from"], "end_date": e["eligible_to"], "kind": "eligibility",
                             "label": f"Eligible {e['year'] or ''}".strip(), "detail": e["notes"] or "", "status": "eligible"})
        for a in attendance:
            timeline.append({"date": a["session_date"], "end_date": None, "kind": "attendance",
                             "label": f"{a['session_type']} session ({a['present_label']})",
                             "detail": a["session_label"] or a["facility"] or "", "status": a["session_status"]})
        for s in result["sittings"]:
            timeline.append({"date": s["batch_date"], "end_date": None, "kind": "sitting",
                             "label": f"Mounam sitting {s['sitting_no']}", "detail": "", "status": "recorded"})
        timeline.sort(key=lambda t: (t["date"] is None, t["date"] or "", t["kind"]))
        result["timeline"] = timeline
        result["labels"] = {
            "origin": result["origin_label"], "roles": ROLE_LABELS,
            "id_types": ID_TYPE_LABELS, "review_types": REVIEW_LABELS,
            "fields": FIELD_LABELS, "name_sources": NAME_SOURCE_LABELS,
        }
    return result
