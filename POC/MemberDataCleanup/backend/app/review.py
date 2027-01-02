"""Review actions: merge with audit/undo, candidate decisions, and review-item resolution."""

from __future__ import annotations

import json
from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from .database import get_connection, transaction
from .parsing import parse_source_record
from .pipeline import _create_person, _store_identifiers

router = APIRouter(prefix="/api", tags=["review"])

CHILD_TABLES = [
    "person_identifiers", "person_names", "field_provenance", "person_roles",
    "donations", "session_attendance", "mounam_sittings", "subscription_eligibility",
    "person_relationships", "person_documents", "source_records", "review_items",
    "match_candidates",
]
PERSON_SNAPSHOT_TABLES = ["person"] + CHILD_TABLES


class Decision(BaseModel):
    notes: str | None = None


class ResolveItem(BaseModel):
    person_id: str | None = None
    notes: str | None = None


class MergeRequest(BaseModel):
    survivor_person_id: str
    merged_person_id: str


SNAPSHOT_QUERIES = {
    "person": "SELECT * FROM person WHERE person_id = ?",
    "person_relationships": "SELECT * FROM person_relationships WHERE person_id = ? OR related_person_id = ?",
    "match_candidates": """SELECT mc.* FROM match_candidates mc
                           LEFT JOIN source_records s ON s.id = mc.source_record_id
                           WHERE mc.candidate_person_id = ? OR s.person_id = ?""",
}


def _snapshot(conn, person_id: str) -> dict[str, list[dict[str, Any]]]:
    snapshot: dict[str, list[dict[str, Any]]] = {}
    for table in PERSON_SNAPSHOT_TABLES:
        if table in SNAPSHOT_QUERIES:
            sql = SNAPSHOT_QUERIES[table]
            params = (person_id,) if table == "person" else (person_id, person_id)
        else:
            sql = f"SELECT * FROM {table} WHERE person_id = ?"
            params = (person_id,)
        snapshot[table] = [dict(r) for r in conn.execute(sql, params).fetchall()]
    return snapshot


def _restore_snapshot(conn, snapshot: dict[str, list[dict[str, Any]]]) -> None:
    """Insert rows in FK-safe order; callers should pass a combined snapshot of both people."""
    for table in PERSON_SNAPSHOT_TABLES:
        rows = snapshot.get(table, [])
        if not rows:
            continue
        cols = list(rows[0].keys())
        sql = f"INSERT OR REPLACE INTO {table} ({','.join(cols)}) VALUES ({','.join('?' for _ in cols)})"
        conn.executemany(sql, [tuple(r[c] for c in cols) for r in rows])


def _combined_snapshot(*snapshots: dict[str, list[dict[str, Any]]]) -> dict[str, list[dict[str, Any]]]:
    combined: dict[str, dict[Any, dict[str, Any]]] = {}
    for snap in snapshots:
        for table, rows in snap.items():
            bucket = combined.setdefault(table, {})
            for row in rows:
                key = row.get("id") or row.get("person_id")
                bucket[key] = row
    return {t: list(rows.values()) for t, rows in combined.items()}


def merge_persons(conn, survivor_id: str, merged_id: str) -> int:
    if survivor_id == merged_id:
        raise HTTPException(400, "Cannot merge a person into themselves")
    survivor = conn.execute("SELECT * FROM person WHERE person_id = ?", (survivor_id,)).fetchone()
    merged = conn.execute("SELECT * FROM person WHERE person_id = ?", (merged_id,)).fetchone()
    if not survivor or not merged:
        raise HTTPException(404, "Person not found")

    before = {"survivor": _snapshot(conn, survivor_id), "merged": _snapshot(conn, merged_id)}

    with transaction(conn):
        # Fill empty survivor fields from merged person
        updates = {
            k: survivor[k] or merged[k]
            for k in ("email", "date_of_birth", "gender", "phone_normalized", "phone_raw",
                      "address", "city", "document_ref", "notes")
            if not survivor[k] and merged[k]
        }
        if updates:
            sets = ", ".join(f"{k} = ?" for k in updates)
            conn.execute(f"UPDATE person SET {sets} WHERE person_id = ?", (*updates.values(), survivor_id))

        for table in CHILD_TABLES:
            if table == "person_relationships":
                conn.execute(
                    "UPDATE OR IGNORE person_relationships SET person_id = ? WHERE person_id = ?",
                    (survivor_id, merged_id),
                )
                conn.execute(
                    "UPDATE OR IGNORE person_relationships SET related_person_id = ? WHERE related_person_id = ? AND person_id != ?",
                    (survivor_id, merged_id, survivor_id),
                )
                conn.execute("DELETE FROM person_relationships WHERE person_id = ? OR related_person_id = ?", (merged_id, merged_id))
            elif table == "person_identifiers":
                conn.execute(
                    "UPDATE OR IGNORE person_identifiers SET person_id = ? WHERE person_id = ?",
                    (survivor_id, merged_id),
                )
                conn.execute("DELETE FROM person_identifiers WHERE person_id = ?", (merged_id,))
            elif table in {"source_records", "review_items"}:
                conn.execute(f"UPDATE {table} SET person_id = ? WHERE person_id = ?", (survivor_id, merged_id))
            elif table == "match_candidates":
                conn.execute(
                    "UPDATE match_candidates SET candidate_person_id = ? WHERE candidate_person_id = ?",
                    (survivor_id, merged_id),
                )
            else:
                conn.execute(f"UPDATE OR IGNORE {table} SET person_id = ? WHERE person_id = ?", (survivor_id, merged_id))
                conn.execute(f"DELETE FROM {table} WHERE person_id = ?", (merged_id,))

        conn.execute("UPDATE person SET status = 'merged', updated_at = datetime('now') WHERE person_id = ?", (merged_id,))
        conn.execute("DELETE FROM person WHERE person_id = ?", (merged_id,))
        after = {"survivor": _snapshot(conn, survivor_id)}
        cur = conn.execute(
            "INSERT INTO merge_audit (survivor_person_id, merged_person_id, before_json, after_json) VALUES (?, ?, ?, ?)",
            (survivor_id, merged_id, json.dumps(before, default=str), json.dumps(after, default=str)),
        )
        return int(cur.lastrowid)


class CreateFromSource(BaseModel):
    origin_code: str | None = None


@router.post("/persons/from-source/{source_record_id}")
def create_person_from_source(source_record_id: int, body: CreateFromSource | None = None):
    """Promote one staged raw row into a new canonical person (for unmatched IDs / new members)."""
    conn = get_connection()
    try:
        rec = conn.execute("SELECT * FROM source_records WHERE id = ?", (source_record_id,)).fetchone()
        if not rec:
            raise HTTPException(404, "Source record not found")
        if rec["person_id"]:
            existing = conn.execute("SELECT person_id, member_code FROM person WHERE person_id = ?", (rec["person_id"],)).fetchone()
            if existing:
                return {"person_id": existing["person_id"], "member_code": existing["member_code"], "existing": True}
            conn.execute("UPDATE source_records SET person_id = NULL WHERE id = ?", (source_record_id,))
        parsed = parse_source_record(rec)
        if not parsed.full_name:
            raise HTTPException(400, "Cannot create a person from a row without a name")
        with transaction(conn):
            person_id, member_code = _create_person(conn, [parsed], body.origin_code if body else None)
            _store_identifiers(conn, person_id, [parsed])
            conn.execute(
                "UPDATE source_records SET person_id = ?, link_status = 'linked', highlight_reason = NULL WHERE id = ?",
                (person_id, source_record_id),
            )
        return {"person_id": person_id, "member_code": member_code, "existing": False}
    finally:
        conn.close()


@router.get("/search-persons")
def search_persons(q: str = "", limit: int = 25):
    """Search by name, member_code, phone, or any legacy identifier."""
    term = q.strip()
    if not term:
        return []
    limit = min(max(int(limit), 1), 100)
    like = f"%{term}%"
    conn = get_connection()
    try:
        rows = conn.execute(
            """SELECT DISTINCT p.person_id, p.member_code, p.full_name, p.phone_normalized,
                      p.origin_code, p.status
               FROM person p
               LEFT JOIN person_identifiers i ON i.person_id = p.person_id
               WHERE p.full_name LIKE ? OR p.member_code LIKE ? OR p.phone_normalized LIKE ?
                  OR i.identifier_value LIKE ?
               ORDER BY p.full_name LIMIT ?""",
            (like, like, like, like, limit),
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


@router.get("/persons/{person_id}")
def get_person(person_id: str):
    conn = get_connection()
    try:
        person = conn.execute("SELECT * FROM person WHERE person_id = ?", (person_id,)).fetchone()
        if not person:
            raise HTTPException(404, "Person not found")
        result = dict(person)
        for key, sql in (
            ("identifiers", "SELECT * FROM person_identifiers WHERE person_id = ?"),
            ("names", "SELECT * FROM person_names WHERE person_id = ?"),
            ("roles", "SELECT * FROM person_roles WHERE person_id = ?"),
            ("donations", "SELECT * FROM donations WHERE person_id = ?"),
            ("eligibility", "SELECT * FROM subscription_eligibility WHERE person_id = ?"),
            ("attendance", "SELECT * FROM session_attendance WHERE person_id = ? ORDER BY session_date"),
            ("documents", "SELECT * FROM person_documents WHERE person_id = ?"),
            ("relationships", """SELECT r.*, p.full_name AS related_name, p.member_code AS related_code
                                 FROM person_relationships r JOIN person p ON p.person_id = r.related_person_id
                                 WHERE r.person_id = ?"""),
            ("source_records", "SELECT id, source_code, sheet_name, row_number, link_status, highlight_reason FROM source_records WHERE person_id = ?"),
            ("provenance", "SELECT * FROM field_provenance WHERE person_id = ?"),
        ):
            result[key] = [dict(r) for r in conn.execute(sql, (person_id,)).fetchall()]
        return result
    finally:
        conn.close()


@router.post("/merge")
def api_merge(req: MergeRequest):
    conn = get_connection()
    try:
        audit_id = merge_persons(conn, req.survivor_person_id, req.merged_person_id)
        return {"audit_id": audit_id, "status": "merged"}
    finally:
        conn.close()


@router.post("/merge/{audit_id}/undo")
def undo_merge(audit_id: int):
    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM merge_audit WHERE id = ?", (audit_id,)).fetchone()
        if not row:
            raise HTTPException(404, "Merge audit not found")
        before = json.loads(row["before_json"])
        with transaction(conn):
            conn.execute("DELETE FROM merge_audit WHERE id = ?", (audit_id,))
            # Remove current state for both people, then restore snapshots
            for pid in (row["survivor_person_id"], row["merged_person_id"]):
                snap = _snapshot(conn, pid)
                for table in reversed(CHILD_TABLES):
                    rows = snap[table]
                    if rows and "id" in rows[0]:
                        ids = [r["id"] for r in rows]
                        conn.execute(f"DELETE FROM {table} WHERE id IN ({','.join('?' for _ in ids)})", ids)
                conn.execute("DELETE FROM person WHERE person_id = ?", (pid,))
            _restore_snapshot(conn, _combined_snapshot(before["survivor"], before["merged"]))
        return {"status": "undone", "audit_id": audit_id}
    finally:
        conn.close()


def _decide_candidate(conn, candidate_id: int, decision: str, notes: str | None) -> dict[str, Any]:
    row = conn.execute("SELECT * FROM match_candidates WHERE id = ?", (candidate_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Candidate not found")
    with transaction(conn):
        conn.execute(
            "UPDATE match_candidates SET status = ?, reviewed_at = datetime('now'), review_notes = ? WHERE id = ?",
            (decision, notes, candidate_id),
        )
        if decision == "accepted":
            rec = conn.execute("SELECT * FROM source_records WHERE id = ?", (row["source_record_id"],)).fetchone()
            linked = rec["person_id"]
            target = row["candidate_person_id"]
            if linked and linked != target:
                merge_persons(conn, target, linked)
            elif not linked:
                conn.execute("UPDATE source_records SET person_id = ?, link_status = 'linked' WHERE id = ?", (target, rec["id"]))
                parsed = parse_source_record(rec)
                _store_identifiers(conn, target, [parsed])
        elif decision == "rejected":
            conn.execute("UPDATE match_candidates SET status = 'rejected' WHERE source_record_id = ?", (row["source_record_id"],))
    return {"id": candidate_id, "status": decision}


@router.post("/match-candidates/{candidate_id}/accept")
def accept_candidate(candidate_id: int, body: Decision | None = None):
    conn = get_connection()
    try:
        return _decide_candidate(conn, candidate_id, "accepted", body.notes if body else None)
    finally:
        conn.close()


@router.post("/match-candidates/{candidate_id}/reject")
def reject_candidate(candidate_id: int, body: Decision | None = None):
    conn = get_connection()
    try:
        return _decide_candidate(conn, candidate_id, "rejected", body.notes if body else None)
    finally:
        conn.close()


@router.post("/review-items/{item_id}/resolve")
def resolve_review_item(item_id: int, body: ResolveItem):
    conn = get_connection()
    try:
        item = conn.execute("SELECT * FROM review_items WHERE id = ?", (item_id,)).fetchone()
        if not item:
            raise HTTPException(404, "Review item not found")
        payload = json.loads(item["payload_json"])
        with transaction(conn):
            conn.execute(
                "UPDATE review_items SET status = 'resolved', person_id = ?, reviewed_at = datetime('now'), review_notes = ? WHERE id = ?",
                (body.person_id, body.notes, item_id),
            )
            sid = payload.get("source_record_id")
            if sid:
                conn.execute("UPDATE source_records SET person_id = ?, link_status = 'linked' WHERE id = ?", (body.person_id, sid))
            if item["item_type"] == "sbi_name_match" and body.person_id and payload.get("sbi_name"):
                conn.execute(
                    "INSERT OR IGNORE INTO person_names (person_id, full_name, name_source) VALUES (?, ?, 'sbi_statement')",
                    (body.person_id, payload["sbi_name"]),
                )
            if item["item_type"] == "unmatched_id" and body.person_id and payload.get("identifier_value"):
                conn.execute(
                    """INSERT OR IGNORE INTO person_identifiers (person_id, source_code, identifier_type, identifier_value)
                       VALUES (?, 'ZOOM_SS', 'zoom_ss_id', ?)""",
                    (body.person_id, payload["identifier_value"]),
                )
            if item["item_type"] == "missing_from_master" and body.person_id and payload.get("identifier_value"):
                val = payload["identifier_value"]
                ns = "non_pattarai_id" if val.startswith("NP-") else (
                    "mouna_yogigal_id" if val.startswith("MY-") else "trust_pattarai_id"
                )
                conn.execute(
                    """INSERT OR IGNORE INTO person_identifiers (person_id, source_code, identifier_type, identifier_value)
                       VALUES (?, 'FORM_IMAGES', ?, ?)""",
                    (body.person_id, ns, val),
                )
                sids = payload.get("source_record_ids") or []
                if sids:
                    conn.execute(
                        "UPDATE person_documents SET person_id = ?, status = 'linked' WHERE source_record_id = ?",
                        (body.person_id, sids[0]),
                    )
            if item["item_type"] == "relationship_candidate" and body.person_id and payload.get("relation_type"):
                if payload.get("relation_type") == "referrer_of":
                    a, b = body.person_id, payload.get("person_id")
                else:
                    a, b = payload.get("person_id"), body.person_id
                sids = payload.get("source_record_ids") or []
                if a and b and a != b:
                    conn.execute(
                        """INSERT INTO person_relationships
                           (person_id, related_person_id, relation_type, status, source_record_id, confidence, notes)
                           VALUES (?, ?, ?, 'active', ?, 1.0, 'confirmed from review')""",
                        (a, b, payload["relation_type"], sids[0] if sids else None),
                    )
        return {"id": item_id, "status": "resolved", "person_id": body.person_id}
    finally:
        conn.close()


@router.post("/review-items/{item_id}/dismiss")
def dismiss_review_item(item_id: int, body: Decision | None = None):
    conn = get_connection()
    try:
        with transaction(conn):
            conn.execute(
                "UPDATE review_items SET status = 'dismissed', reviewed_at = datetime('now'), review_notes = ? WHERE id = ?",
                (body.notes if body else None, item_id),
            )
        return {"id": item_id, "status": "dismissed"}
    finally:
        conn.close()


@router.get("/merge-audit")
def list_merge_audit(limit: int = 50):
    limit = min(max(int(limit), 1), 200)
    conn = get_connection()
    try:
        rows = conn.execute(
            """SELECT a.id, a.survivor_person_id, a.merged_person_id, a.created_at, a.before_json,
                      s.member_code AS survivor_code, s.full_name AS survivor_name
               FROM merge_audit a
               JOIN person s ON s.person_id = a.survivor_person_id
               ORDER BY a.id DESC LIMIT ?""",
            (limit,),
        ).fetchall()
        result = []
        for r in rows:
            before = json.loads(r["before_json"])
            merged_rows = before.get("merged", {}).get("person", [])
            merged = merged_rows[0] if merged_rows else {}
            result.append({
                "id": r["id"],
                "survivor_person_id": r["survivor_person_id"],
                "survivor_code": r["survivor_code"],
                "survivor_name": r["survivor_name"],
                "merged_person_id": r["merged_person_id"],
                "merged_code": merged.get("member_code"),
                "merged_name": merged.get("full_name"),
                "created_at": r["created_at"],
            })
        return result
    finally:
        conn.close()


class RelationshipCreate(BaseModel):
    person_id: str
    related_person_id: str
    relation_type: str
    valid_from: str | None = None
    referral_program: str | None = None
    notes: str | None = None


@router.get("/relation-types")
def relation_types():
    conn = get_connection()
    try:
        return [dict(r) for r in conn.execute("SELECT * FROM relation_types ORDER BY category, code")]
    finally:
        conn.close()


@router.post("/relationships")
def add_relationship(req: RelationshipCreate):
    conn = get_connection()
    try:
        with transaction(conn):
            cur = conn.execute(
                """INSERT INTO person_relationships
                   (person_id, related_person_id, relation_type, valid_from, referral_program, notes)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (req.person_id, req.related_person_id, req.relation_type, req.valid_from, req.referral_program, req.notes),
            )
        return {"id": int(cur.lastrowid), "status": "created"}
    finally:
        conn.close()
