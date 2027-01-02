"""Admin/edit endpoints for Phase 1 local member management.

Covers: person detail edits, role edits/dedupe, source-record detach/ignore/attach,
spiritual status, audit log, backup/restore, and NewMemberRequestForms stubs.
"""

from __future__ import annotations

import json
import re
import shutil
import sqlite3
from datetime import date, datetime
from pathlib import Path
from typing import Any

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from . import config
from .database import get_setting, set_setting, transaction
from .normalize import clean_text, normalize_name, normalize_phone, parse_date

router = APIRouter(prefix="/api", tags=["admin"])

PERSON_EDIT_FIELDS = {
    "full_name", "date_of_birth", "gender", "phone_raw", "email", "address", "city",
    "document_ref", "status", "notes",
    "spiritual_status", "spiritual_batch",
    "alt_phone", "blood_group", "education", "occupation", "marital_status",
    "wedding_date", "spouse_name", "children_names",
    "prior_meditation_experience", "referred_by", "referee_relation", "profile_json",
}
SPIRITUAL_STATUSES = {"none", "pending", "active", "rejected", "on_hold"}
REFEREE_RELATIONS = {
    "", "parent", "spouse", "sibling", "child", "friend", "relative",
    "teacher", "guru", "colleague", "neighbor", "other",
}


def _audit_enabled(conn: sqlite3.Connection) -> bool:
    return get_setting(conn, "audit_logging_enabled", "0") == "1"


def _log(conn: sqlite3.Connection, *, action: str, entity_type: str, entity_id: str | None = None,
         person_id: str | None = None, summary: str = "", before: Any = None, after: Any = None,
         actor: str = "admin/local") -> int | None:
    if not _audit_enabled(conn) and action not in {"settings_change", "restore_backup"}:
        return None
    cur = conn.execute(
        """INSERT INTO change_log(actor, action, entity_type, entity_id, person_id, summary, before_json, after_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
        (actor, action, entity_type, str(entity_id) if entity_id is not None else None,
         person_id, summary,
         json.dumps(before, ensure_ascii=False, default=str) if before is not None else None,
         json.dumps(after, ensure_ascii=False, default=str) if after is not None else None),
    )
    return int(cur.lastrowid)


def _edits_since_backup(conn: sqlite3.Connection) -> int:
    # count logged edits since last backup marker
    row = conn.execute(
        """SELECT COUNT(*) FROM change_log
           WHERE action NOT IN ('backup_created','restore_backup','settings_change')
             AND id > COALESCE((SELECT MAX(CAST(entity_id AS INTEGER)) FROM change_log WHERE action='backup_created'), 0)"""
    ).fetchone()
    return int(row[0]) if row else 0


def _backup_db(reason: str = "manual", actor: str = "admin/local") -> dict[str, Any]:
    backup_dir = config.DB_PATH.parent / "backups"
    backup_dir.mkdir(parents=True, exist_ok=True)
    ts = datetime.now().strftime("%Y%m%d-%H%M%S")
    target = backup_dir / f"member_cleanup-{ts}-{reason}.zip"
    # zip contains the db file; use shutil.make_archive style manually for single-file zip
    import zipfile
    with zipfile.ZipFile(target, "w", compression=zipfile.ZIP_DEFLATED) as z:
        if config.DB_PATH.exists():
            z.write(config.DB_PATH, arcname=config.DB_PATH.name)
        # include wal/shm if present
        for suffix in ("-wal", "-shm"):
            p = Path(str(config.DB_PATH) + suffix)
            if p.exists():
                z.write(p, arcname=p.name)
    with transaction() as conn:
        conn.execute(
            """INSERT INTO change_log(actor, action, entity_type, entity_id, summary, after_json)
               VALUES (?, 'backup_created', 'database', ?, ?, ?)""",
            (actor, None, f"Backup created ({reason})", json.dumps({"path": str(target), "reason": reason})),
        )
        # store last backup id as marker in entity_id
        last_id = conn.execute("SELECT last_insert_rowid()").fetchone()[0]
        conn.execute("UPDATE change_log SET entity_id=? WHERE id=?", (str(last_id), last_id))
    return {"path": str(target), "name": target.name, "reason": reason}


def maybe_auto_backup(conn: sqlite3.Connection, actor: str = "admin/local") -> dict[str, Any] | None:
    try:
        every = int(get_setting(conn, "auto_backup_every_edits", "10") or "10")
    except ValueError:
        every = 10
    if every <= 0:
        return None
    if _edits_since_backup(conn) >= every:
        # create backup outside current transaction by returning signal; caller handles.
        return {"needed": True, "every": every}
    return None


def _ensure_person(conn: sqlite3.Connection, person_id: str) -> dict[str, Any]:
    row = conn.execute("SELECT * FROM person WHERE person_id=?", (person_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Person not found")
    return dict(row)


def _normalize_person_patch(payload: dict[str, Any]) -> dict[str, Any]:
    out: dict[str, Any] = {}
    for k, v in payload.items():
        if k not in PERSON_EDIT_FIELDS:
            continue
        if isinstance(v, str):
            v = clean_text(v)
        if k == "spiritual_status":
            v = (v or "none").strip().lower()
            if v not in SPIRITUAL_STATUSES:
                raise HTTPException(400, f"Invalid spiritual_status: {v}")
        if k == "referee_relation":
            v = (v or "").strip().lower().replace(" ", "_")
            if v not in REFEREE_RELATIONS:
                # allow custom but keep normalized
                v = clean_text(v)
        if k in {"date_of_birth", "wedding_date"} and v:
            parsed = parse_date(v)
            v = parsed or v
        if k == "phone_raw" and v:
            # keep raw but also normalize
            pass
        if k == "alt_phone" and v:
            v = clean_text(v)
        if k == "profile_json" and isinstance(v, (dict, list)):
            v = json.dumps(v, ensure_ascii=False)
        out[k] = v
    return out


class PersonPatch(BaseModel):
    full_name: str | None = None
    date_of_birth: str | None = None
    gender: str | None = None
    phone_raw: str | None = None
    email: str | None = None
    address: str | None = None
    city: str | None = None
    document_ref: str | None = None
    status: str | None = None
    notes: str | None = None
    spiritual_status: str | None = None
    spiritual_batch: str | None = None
    alt_phone: str | None = None
    blood_group: str | None = None
    education: str | None = None
    occupation: str | None = None
    marital_status: str | None = None
    wedding_date: str | None = None
    spouse_name: str | None = None
    children_names: str | None = None
    prior_meditation_experience: str | None = None
    referred_by: str | None = None
    referee_relation: str | None = None
    profile_json: Any | None = None
    actor: str = "admin/local"


@router.get("/admin/settings")
def get_settings():
    with transaction() as conn:
        rows = conn.execute("SELECT key, value, updated_at FROM app_settings ORDER BY key").fetchall()
        return {r["key"]: {"value": r["value"], "updated_at": r["updated_at"]} for r in rows}


class SettingPatch(BaseModel):
    audit_logging_enabled: bool | None = None
    auto_backup_every_edits: int | None = Field(default=None, ge=0, le=10000)
    actor: str = "admin/local"


@router.post("/admin/settings")
def update_settings(body: SettingPatch):
    with transaction() as conn:
        before = {r["key"]: r["value"] for r in conn.execute("SELECT key,value FROM app_settings").fetchall()}
        if body.audit_logging_enabled is not None:
            set_setting(conn, "audit_logging_enabled", "1" if body.audit_logging_enabled else "0")
        if body.auto_backup_every_edits is not None:
            set_setting(conn, "auto_backup_every_edits", str(body.auto_backup_every_edits))
        after = {r["key"]: r["value"] for r in conn.execute("SELECT key,value FROM app_settings").fetchall()}
        _log(conn, action="settings_change", entity_type="app_settings", summary="Updated admin settings",
             before=before, after=after, actor=body.actor)
        return {"ok": True, "settings": after}


@router.get("/admin/change-log")
def list_change_log(limit: int = Query(100, ge=1, le=500), person_id: str | None = None):
    with transaction() as conn:
        if person_id:
            rows = conn.execute(
                "SELECT * FROM change_log WHERE person_id=? ORDER BY id DESC LIMIT ?", (person_id, limit)
            ).fetchall()
        else:
            rows = conn.execute("SELECT * FROM change_log ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            for k in ("before_json", "after_json"):
                if d.get(k):
                    try:
                        d[k] = json.loads(d[k])
                    except Exception:
                        pass
            out.append(d)
        return out


@router.post("/persons/{person_id}")
def update_person(person_id: str, body: PersonPatch):
    payload = _normalize_person_patch(body.model_dump(exclude_none=True))
    actor = payload.pop("actor", body.actor) or "admin/local"
    if not payload:
        return {"ok": True, "updated": []}
    backup_needed = None
    with transaction() as conn:
        before = _ensure_person(conn, person_id)
        updates = {}
        for k, v in payload.items():
            if k == "phone_raw":
                updates["phone_raw"] = v
                updates["phone_normalized"] = normalize_phone(v)
            elif k == "full_name":
                updates["full_name"] = v
                # keep normalized_name aligned
                from .normalize import normalize_name
                updates["normalized_name"] = normalize_name(v)
            else:
                updates[k] = v
        sets = ", ".join([f"{k}=?" for k in updates.keys()])
        params = list(updates.values()) + [person_id]
        conn.execute(f"UPDATE person SET {sets}, updated_at=datetime('now') WHERE person_id=?", params)
        after = _ensure_person(conn, person_id)
        changed = {k: {"before": before.get(k), "after": after.get(k)} for k in updates.keys() if before.get(k) != after.get(k)}
        log_id = _log(conn, action="person_update", entity_type="person", entity_id=person_id, person_id=person_id,
                      summary=f"Updated person fields: {', '.join(sorted(changed.keys()))}", before={k:v['before'] for k,v in changed.items()},
                      after={k:v['after'] for k,v in changed.items()}, actor=actor)
        backup_needed = maybe_auto_backup(conn, actor=actor)
        # if name changed, add alias record
        if "full_name" in changed and after.get("full_name"):
            conn.execute(
                "INSERT INTO person_names(person_id, full_name, name_source, is_primary, document_ref) VALUES (?,?,?,?,?)",
                (person_id, after["full_name"], "portal_edit", 0, "portal-edit"),
            )
    backup = _backup_db("auto-10-edits", actor) if backup_needed else None
    return {"ok": True, "person_id": person_id, "updated": sorted(changed.keys()), "backup": backup}

class RoleIn(BaseModel):
    role_type: str
    program: str | None = None
    batch: str | None = None
    facility: str | None = None
    status: str = "active"
    valid_from: str | None = None
    valid_to: str | None = None
    notes: str | None = None
    actor: str = "admin/local"


def _role_row(conn, role_id: int) -> dict[str, Any] | None:
    row = conn.execute("SELECT * FROM person_roles WHERE id=?", (role_id,)).fetchone()
    return dict(row) if row else None


@router.post("/persons/{person_id}/roles")
def add_role(person_id: str, body: RoleIn):
    backup_needed = None
    with transaction() as conn:
        _ensure_person(conn, person_id)
        cur = conn.execute(
            """INSERT INTO person_roles(person_id, role_type, program, batch, facility, status, valid_from, valid_to, notes)
               VALUES (?,?,?,?,?,?,?,?,?)""",
            (person_id, body.role_type.strip(), body.program, body.batch, body.facility, body.status,
             body.valid_from, body.valid_to, body.notes),
        )
        rid = int(cur.lastrowid)
        after = _role_row(conn, rid)
        _log(conn, action="role_add", entity_type="person_role", entity_id=str(rid), person_id=person_id,
             summary=f"Added role {body.role_type} {body.batch or ''}".strip(), after=after, actor=body.actor)
        backup_needed = maybe_auto_backup(conn, body.actor)
    backup = _backup_db("auto-10-edits", body.actor) if backup_needed else None
    return {"ok": True, "role_id": rid, "backup": backup}


@router.post("/roles/{role_id}")
def update_role(role_id: int, body: RoleIn):
    backup_needed = None
    with transaction() as conn:
        before = _role_row(conn, role_id)
        if not before:
            raise HTTPException(404, "Role not found")
        conn.execute(
            """UPDATE person_roles SET role_type=?, program=?, batch=?, facility=?, status=?, valid_from=?, valid_to=?, notes=?
               WHERE id=?""",
            (body.role_type.strip(), body.program, body.batch, body.facility, body.status,
             body.valid_from, body.valid_to, body.notes, role_id),
        )
        after = _role_row(conn, role_id)
        _log(conn, action="role_update", entity_type="person_role", entity_id=str(role_id), person_id=before["person_id"],
             summary=f"Updated role {role_id}", before=before, after=after, actor=body.actor)
        backup_needed = maybe_auto_backup(conn, body.actor)
    backup = _backup_db("auto-10-edits", body.actor) if backup_needed else None
    return {"ok": True, "role": after, "backup": backup}


class ActorBody(BaseModel):
    actor: str = "admin/local"
    reason: str | None = None


@router.delete("/roles/{role_id}")
def delete_role(role_id: int, actor: str = "admin/local"):
    backup_needed = None
    with transaction() as conn:
        before = _role_row(conn, role_id)
        if not before:
            raise HTTPException(404, "Role not found")
        conn.execute("DELETE FROM person_roles WHERE id=?", (role_id,))
        _log(conn, action="role_delete", entity_type="person_role", entity_id=str(role_id), person_id=before["person_id"],
             summary=f"Deleted role {before.get('role_type')} {before.get('batch') or ''}".strip(), before=before, actor=actor)
        backup_needed = maybe_auto_backup(conn, actor)
    backup = _backup_db("auto-10-edits", actor) if backup_needed else None
    return {"ok": True, "deleted": role_id, "backup": backup}


@router.post("/persons/{person_id}/roles/dedupe")
def dedupe_person_roles(person_id: str, body: ActorBody | None = None):
    actor = (body.actor if body else None) or "admin/local"
    backup_needed = None
    removed = []
    with transaction() as conn:
        _ensure_person(conn, person_id)
        rows = conn.execute("SELECT * FROM person_roles WHERE person_id=? ORDER BY id", (person_id,)).fetchall()
        seen = {}
        for r in rows:
            d = dict(r)
            key = (d.get("role_type"), d.get("program"), d.get("batch"), d.get("facility"), d.get("status"), d.get("valid_from"), d.get("valid_to"))
            if key in seen:
                conn.execute("DELETE FROM person_roles WHERE id=?", (d["id"],))
                removed.append(d)
            else:
                seen[key] = d["id"]
        if removed:
            _log(conn, action="role_dedupe", entity_type="person", entity_id=person_id, person_id=person_id,
                 summary=f"Removed {len(removed)} duplicate role rows", before={"removed": removed}, actor=actor)
            backup_needed = maybe_auto_backup(conn, actor)
    backup = _backup_db("auto-10-edits", actor) if backup_needed else None
    return {"ok": True, "removed_count": len(removed), "removed": [r["id"] for r in removed], "backup": backup}


@router.post("/admin/roles/dedupe")
def dedupe_all_roles(body: ActorBody | None = None):
    actor = (body.actor if body else None) or "admin/local"
    removed_total = 0
    affected = 0
    with transaction() as conn:
        person_ids = [r[0] for r in conn.execute("SELECT person_id FROM person GROUP BY person_id").fetchall()]
        for pid in person_ids:
            rows = conn.execute("SELECT * FROM person_roles WHERE person_id=? ORDER BY id", (pid,)).fetchall()
            seen = set()
            for r in rows:
                d = dict(r)
                key = (d.get("role_type"), d.get("program"), d.get("batch"), d.get("facility"), d.get("status"), d.get("valid_from"), d.get("valid_to"))
                if key in seen:
                    conn.execute("DELETE FROM person_roles WHERE id=?", (d["id"],))
                    removed_total += 1
                else:
                    seen.add(key)
            # rough affected count
        if removed_total:
            _log(conn, action="role_dedupe_all", entity_type="person_roles", summary=f"Removed {removed_total} duplicate role rows globally", after={"removed_total": removed_total}, actor=actor)
    return {"ok": True, "removed_total": removed_total}

class DetachBody(BaseModel):
    actor: str = "admin/local"
    reason: str | None = None
    ignore: bool = True


@router.get("/persons/{person_id}/source-records")
def person_source_records(person_id: str):
    with transaction() as conn:
        _ensure_person(conn, person_id)
        rows = conn.execute(
            """SELECT id, source_code, sheet_name, row_number, external_key, link_status, ignored, ignore_reason, detached_at, manual_person_id, manual_member_code, raw_json
               FROM source_records WHERE person_id=? OR manual_person_id=? ORDER BY id DESC""",
            (person_id, person_id),
        ).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            try:
                d["raw_json"] = json.loads(d["raw_json"]) if d.get("raw_json") else {}
            except Exception:
                pass
            out.append(d)
        return out



def _store_manual_source_evidence(conn: sqlite3.Connection, person_id: str, source_record_id: int) -> None:
    """Store identifiers/names/provenance for a manually attached raw source row."""
    from .parsing import parse_source_record
    from .pipeline import _store_identifiers

    rec = conn.execute("SELECT * FROM source_records WHERE id=?", (source_record_id,)).fetchone()
    if not rec:
        return
    pr = parse_source_record(rec)
    if pr.skip:
        return
    _store_identifiers(conn, person_id, [pr])
    if pr.full_name:
        label = "sbi_statement" if pr.is_sbi_name else "form_image"
        exists = conn.execute(
            "SELECT 1 FROM person_names WHERE person_id=? AND full_name=? AND name_source=?",
            (person_id, pr.full_name, label),
        ).fetchone()
        if not exists:
            conn.execute(
                "INSERT INTO person_names(person_id, full_name, name_source, is_primary, document_ref) VALUES (?,?,?,0,?)",
                (person_id, pr.full_name, label, pr.document_ref),
            )
    fields = {
        "full_name": pr.full_name, "phone_normalized": pr.phone_normalized, "email": pr.email,
        "date_of_birth": pr.dob, "gender": pr.gender, "address": pr.address,
        "city": pr.city, "document_ref": pr.document_ref,
    }
    for field_name, value in fields.items():
        if not value:
            continue
        exists = conn.execute(
            "SELECT 1 FROM field_provenance WHERE person_id=? AND field_name=? AND source_record_id=?",
            (person_id, field_name, source_record_id),
        ).fetchone()
        if not exists:
            conn.execute(
                "INSERT INTO field_provenance(person_id, field_name, value, source_record_id, is_current) VALUES (?,?,?,?,0)",
                (person_id, field_name, str(value), source_record_id),
            )


def _suggest_person_matches(conn: sqlite3.Connection, raw: dict[str, Any], *, limit: int = 8) -> list[dict[str, Any]]:
    # lightweight suggestions by phone/email/name token overlap; safe/local.
    from .normalize import normalize_name, normalize_phone
    name = ""
    for k in ("name", "mbr_fname", "Name ", "MemberName", "Members Name", "full_name"):
        v = raw.get(k)
        if v and str(v).strip() and str(v).strip().lower() != "nan":
            name = str(v).strip()
            break
    phone = ""
    for k in ("mbr_primobile", "Mobile No", "Phone", "phone", "mobile"):
        v = raw.get(k)
        if v and str(v).strip() and str(v).strip().lower() != "nan":
            phone = str(v).strip(); break
    norm_name = normalize_name(name)
    norm_phone = normalize_phone(phone)
    candidates = []
    seen = set()
    def add_rows(rows, reason):
        for r in rows:
            pid = r["person_id"]
            if pid in seen: continue
            seen.add(pid)
            candidates.append({**dict(r), "reason": reason})
    if norm_phone:
        add_rows(conn.execute(
            """SELECT person_id, member_code, full_name, phone_normalized, city, origin_code
               FROM person WHERE phone_normalized=? LIMIT ?""", (norm_phone, limit)).fetchall(), "same phone")
    if norm_name:
        like = f"%{norm_name.split()[0]}%" if norm_name.split() else None
        if like:
            add_rows(conn.execute(
                """SELECT person_id, member_code, full_name, phone_normalized, city, origin_code
                   FROM person WHERE normalized_name LIKE ? OR full_name LIKE ? LIMIT ?""",
                (like, like, limit)).fetchall(), "name match")
    return candidates[:limit]


@router.post("/source-records/{source_record_id}/detach")
def detach_source_record(source_record_id: int, body: DetachBody):
    backup_needed = None
    with transaction() as conn:
        row = conn.execute("SELECT * FROM source_records WHERE id=?", (source_record_id,)).fetchone()
        if not row:
            raise HTTPException(404, "Source record not found")
        before = dict(row)
        raw = {}
        try:
            raw = json.loads(before.get("raw_json") or "{}")
        except Exception:
            raw = {}
        person_id = before.get("person_id") or before.get("manual_person_id")
        conn.execute(
            """UPDATE source_records
               SET person_id=NULL, link_status=?, ignored=?, ignore_reason=?, detached_at=datetime('now'), manual_person_id=NULL, manual_member_code=NULL
               WHERE id=?""",
            ("ignored" if body.ignore else "detached", 1 if body.ignore else 0, body.reason, source_record_id),
        )
        # remove provenance tied to this source record so detached data doesn't show as current evidence
        prov_deleted = conn.execute("DELETE FROM field_provenance WHERE source_record_id=?", (source_record_id,)).rowcount
        # remove role rows sourced from this record
        roles = conn.execute("SELECT * FROM person_roles WHERE source_record_id=?", (source_record_id,)).fetchall()
        roles_deleted = conn.execute("DELETE FROM person_roles WHERE source_record_id=?", (source_record_id,)).rowcount
        # remove names linked only by this source? names table has no source_record_id; keep manual review.
        after = dict(conn.execute("SELECT * FROM source_records WHERE id=?", (source_record_id,)).fetchone())
        suggestions = _suggest_person_matches(conn, raw)
        _log(conn, action="source_detach", entity_type="source_record", entity_id=str(source_record_id), person_id=person_id,
             summary=f"Detached source record {source_record_id} ({'ignored' if body.ignore else 'detached'})",
             before={"person_id": person_id, "link_status": before.get("link_status"), "ignored": before.get("ignored")},
             after={"link_status": after.get("link_status"), "ignored": after.get("ignored"), "ignore_reason": after.get("ignore_reason"),
                    "provenance_deleted": prov_deleted, "roles_deleted": roles_deleted}, actor=body.actor)
        backup_needed = maybe_auto_backup(conn, body.actor)
    backup = _backup_db("auto-10-edits", body.actor) if backup_needed else None
    return {"ok": True, "source_record_id": source_record_id, "suggestions": suggestions,
            "provenance_deleted": prov_deleted, "roles_deleted": roles_deleted, "backup": backup}


class AttachBody(BaseModel):
    person_id: str
    actor: str = "admin/local"
    note: str | None = None


@router.post("/source-records/{source_record_id}/attach")
def attach_source_record(source_record_id: int, body: AttachBody):
    backup_needed = None
    with transaction() as conn:
        row = conn.execute("SELECT * FROM source_records WHERE id=?", (source_record_id,)).fetchone()
        if not row:
            raise HTTPException(404, "Source record not found")
        person = _ensure_person(conn, body.person_id)
        before = dict(row)
        conn.execute(
            """UPDATE source_records
               SET person_id=?, manual_person_id=?, manual_member_code=?, ignored=0, ignore_reason=NULL, detached_at=NULL, link_status='linked_manual'
               WHERE id=?""",
            (body.person_id, body.person_id, person.get("member_code"), source_record_id),
        )
        # add provenance/name/ids from this raw row now
        _store_manual_source_evidence(conn, body.person_id, source_record_id)
        after = dict(conn.execute("SELECT * FROM source_records WHERE id=?", (source_record_id,)).fetchone())
        _log(conn, action="source_attach", entity_type="source_record", entity_id=str(source_record_id), person_id=body.person_id,
             summary=f"Attached source record {source_record_id} to {person.get('member_code')}",
             before={"person_id": before.get("person_id"), "ignored": before.get("ignored")},
             after={"person_id": after.get("person_id"), "link_status": after.get("link_status")}, actor=body.actor)
        backup_needed = maybe_auto_backup(conn, body.actor)
    backup = _backup_db("auto-10-edits", body.actor) if backup_needed else None
    return {"ok": True, "source_record_id": source_record_id, "person_id": body.person_id, "backup": backup}


class ReattachSuggestionBody(BaseModel):
    source_record_id: int


@router.get("/source-records/{source_record_id}/suggestions")
def source_record_suggestions(source_record_id: int):
    with transaction() as conn:
        row = conn.execute("SELECT * FROM source_records WHERE id=?", (source_record_id,)).fetchone()
        if not row:
            raise HTTPException(404, "Source record not found")
        raw = {}
        try: raw = json.loads(row["raw_json"] or "{}")
        except Exception: pass
        return {"source_record_id": source_record_id, "suggestions": _suggest_person_matches(conn, raw)}

@router.post("/admin/backup")
def create_backup(body: ActorBody | None = None):
    actor = (body.actor if body else None) or "admin/local"
    b = _backup_db("manual", actor)
    return {"ok": True, "backup": b}


@router.get("/admin/backups")
def list_backups():
    backup_dir = config.DB_PATH.parent / "backups"
    backup_dir.mkdir(parents=True, exist_ok=True)
    items = []
    for p in sorted(backup_dir.glob("member_cleanup-*.zip"), reverse=True):
        st = p.stat()
        items.append({"name": p.name, "path": str(p), "size": st.st_size, "modified_at": datetime.fromtimestamp(st.st_mtime).isoformat(timespec='seconds')})
    return items


class RestoreBody(BaseModel):
    name: str
    actor: str = "admin/local"
    confirm: str


@router.post("/admin/restore")
def restore_backup(body: RestoreBody):
    if body.confirm != body.name:
        raise HTTPException(400, "confirm must equal backup name")
    backup_dir = config.DB_PATH.parent / "backups"
    src = (backup_dir / body.name).resolve()
    if backup_dir.resolve() not in src.parents and src.parent != backup_dir.resolve():
        raise HTTPException(400, "Invalid backup name")
    if not src.exists():
        raise HTTPException(404, "Backup not found")
    # safety copy before restore
    safety = _backup_db("before-restore", body.actor)
    import zipfile
    with zipfile.ZipFile(src, 'r') as z:
        names = set(z.namelist())
        if config.DB_PATH.name not in names:
            raise HTTPException(400, "Backup does not contain member_cleanup.db")
        # extract db and sidecars
        for name in names:
            if name in {config.DB_PATH.name, config.DB_PATH.name + '-wal', config.DB_PATH.name + '-shm'}:
                z.extract(name, path=config.DB_PATH.parent)
    # remove stale wal/shm if not in backup
    with zipfile.ZipFile(src, 'r') as z:
        names = set(z.namelist())
    for suffix in ('-wal','-shm'):
        p = Path(str(config.DB_PATH) + suffix)
        if p.name not in names and p.exists():
            p.unlink()
    with transaction() as conn:
        conn.execute(
            """INSERT INTO change_log(actor, action, entity_type, entity_id, summary, after_json)
               VALUES (?, 'restore_backup', 'database', ?, ?, ?)""",
            (body.actor, body.name, f"Restored backup {body.name}", json.dumps({"restored": body.name, "safety_backup": safety["name"]})),
        )
    return {"ok": True, "restored": body.name, "safety_backup": safety}


@router.post("/admin/import-new-member-stubs")
def import_new_member_stubs(body: ActorBody | None = None):
    """Create pending spiritual/member stubs from NewMemberRequestForms_WithoutID filenames.
    These are local form files; we only capture filename-derived name and mark as pending.
    """
    actor = (body.actor if body else None) or "admin/local"
    folder = config.GDRIVE_DIR / "Membership forms-20261229T123854Z-1-001" / "Membership forms" / "NewMemberRequestForms_WithoutID"
    if not folder.exists():
        raise HTTPException(404, f"Folder not found: {folder}")
    created = []
    skipped = []
    with transaction() as conn:
        for p in sorted(folder.iterdir()):
            if not p.is_file(): continue
            base = p.stem
            # normalize filename into a name
            name = re.sub(r'[_\-]+', ' ', base)
            name = re.sub(r'\{[^}]+\}', ' ', name)
            name = re.sub(r'\b(membership form|np|member|form|img|wa|pdf|jpg|jpeg|docx)\b', ' ', name, flags=re.I)
            name = re.sub(r'\b\d+\b', ' ', name)
            name = re.sub(r'\s+', ' ', name).strip(' ,.-')
            if not name or len(name) < 2:
                skipped.append({"file": p.name, "reason": "no-name"})
                continue
            norm = normalize_name(name)
            # check existing person/non-pattarai/any
            existing = conn.execute(
                """SELECT person_id, member_code, full_name, COALESCE(spiritual_status,'none') spiritual_status
                   FROM person WHERE normalized_name LIKE ? OR normalized_name = ? LIMIT 8""",
                (f"%{norm.split()[0]}%", norm),
            ).fetchall() if norm else []
            exact = [dict(r) for r in existing if normalize_name(r["full_name"]) == norm]
            np_match = None
            for r in existing:
                role = conn.execute("SELECT 1 FROM person_roles WHERE person_id=? AND role_type='non_pattarai' LIMIT 1", (r["person_id"],)).fetchone()
                if role:
                    np_match = dict(r); break
            # always record a review item; create stub only when no exact match
            if exact:
                _log(conn, action="new_member_stub_exists", entity_type="form_file", entity_id=p.name, person_id=exact[0]["person_id"],
                     summary=f"New-member form {p.name} matches existing person {exact[0]['member_code']}", after={"matches": [dict(r) for r in existing]}, actor=actor)
                skipped.append({"file": p.name, "reason": "existing-person", "matches": [dict(r) for r in existing], "non_pattarai_match": np_match})
                continue
            # create stub person
            from .ids import allocate_member_code, new_ulid
            pid = new_ulid()
            member_code = allocate_member_code(conn, 'GEN')
            conn.execute(
                """INSERT INTO person(person_id, member_code, origin_code, origin_source, full_name, normalized_name, status, spiritual_status, notes)
                   VALUES (?,?,?,?,?,?,?,?,?)""",
                (pid, member_code, 'GEN', 'NEW_MEMBER_FORM', name, norm, 'active', 'pending',
                 f"Stub from NewMemberRequestForms_WithoutID/{p.name}; membership form submitted; spiritual approval pending"),
            )
            conn.execute(
                "INSERT INTO person_names(person_id, full_name, name_source, is_primary, document_ref) VALUES (?,?,?,?,?)",
                (pid, name, 'new_member_form', 1, p.name),
            )
            conn.execute(
                """INSERT INTO review_items(item_type, person_id, payload_json)
                   VALUES ('new_member_form_stub', ?, ?)""",
                (pid, json.dumps({"file": p.name, "name": name, "non_pattarai_match": np_match, "candidates": [dict(r) for r in existing]}, ensure_ascii=False)),
            )
            _log(conn, action="new_member_stub_create", entity_type="person", entity_id=pid, person_id=pid,
                 summary=f"Created pending spiritual stub from {p.name}", after={"file": p.name, "member_code": member_code, "non_pattarai_match": np_match}, actor=actor)
            created.append({"file": p.name, "person_id": pid, "member_code": member_code, "name": name, "non_pattarai_match": np_match, "candidates": [dict(r) for r in existing]})
    return {"ok": True, "folder": str(folder), "created": created, "skipped": skipped}

class RevertBody(BaseModel):
    actor: str = "admin/local"


@router.post("/admin/change-log/{log_id}/revert")
def revert_change(log_id: int, body: RevertBody | None = None):
    actor = (body.actor if body else None) or "admin/local"
    backup_needed = None
    with transaction() as conn:
        entry = conn.execute("SELECT * FROM change_log WHERE id=?", (log_id,)).fetchone()
        if not entry:
            raise HTTPException(404, "Change log entry not found")
        d = dict(entry)
        if d.get("reverted_at"):
            raise HTTPException(400, "Already reverted")
        before = json.loads(d["before_json"]) if d.get("before_json") else None
        after = json.loads(d["after_json"]) if d.get("after_json") else None
        reverted = False
        if d["action"] == "person_update" and d["entity_type"] == "person" and isinstance(before, dict) and d.get("person_id"):
            sets = ", ".join([f"{k}=?" for k in before.keys()])
            if sets:
                conn.execute(f"UPDATE person SET {sets}, updated_at=datetime('now') WHERE person_id=?",
                             [*before.values(), d["person_id"]])
                reverted = True
        elif d["action"] == "role_update" and isinstance(before, dict) and d.get("entity_id"):
            conn.execute(
                """UPDATE person_roles SET role_type=?, program=?, batch=?, facility=?, status=?, valid_from=?, valid_to=?, notes=?
                   WHERE id=?""",
                (before.get("role_type"), before.get("program"), before.get("batch"), before.get("facility"),
                 before.get("status"), before.get("valid_from"), before.get("valid_to"), before.get("notes"), d["entity_id"]),
            )
            reverted = True
        elif d["action"] == "role_delete" and isinstance(before, dict):
            conn.execute(
                """INSERT OR IGNORE INTO person_roles(person_id, role_type, program, batch, facility, status, valid_from, valid_to, source_record_id, notes)
                   VALUES (?,?,?,?,?,?,?,?,?,?)""",
                (before.get("person_id"), before.get("role_type"), before.get("program"), before.get("batch"),
                 before.get("facility"), before.get("status"), before.get("valid_from"), before.get("valid_to"),
                 before.get("source_record_id"), before.get("notes")),
            )
            reverted = True
        elif d["action"] == "role_add" and d.get("entity_id"):
            conn.execute("DELETE FROM person_roles WHERE id=?", (d["entity_id"],))
            reverted = True
        elif d["action"] == "source_detach" and isinstance(after, dict) and isinstance(before, dict) and d.get("entity_id"):
            conn.execute(
                """UPDATE source_records SET person_id=?, link_status=?, ignored=?, ignore_reason=NULL, detached_at=NULL WHERE id=?""",
                (before.get("person_id"), before.get("link_status"), before.get("ignored"), d["entity_id"]),
            )
            reverted = True
        elif d["action"] == "source_attach" and isinstance(before, dict) and d.get("entity_id"):
            conn.execute(
                """UPDATE source_records SET person_id=?, link_status=?, ignored=?, ignore_reason=NULL, manual_person_id=NULL, manual_member_code=NULL WHERE id=?""",
                (before.get("person_id"), before.get("link_status"), before.get("ignored"), d["entity_id"]),
            )
            reverted = True
        if not reverted:
            raise HTTPException(400, f"Revert not supported for action={d['action']}")
        conn.execute("UPDATE change_log SET reverted_at=datetime('now') WHERE id=?", (log_id,))
        _log(conn, action="revert", entity_type=d["entity_type"], entity_id=d["entity_id"], person_id=d.get("person_id"),
             summary=f"Reverted change log #{log_id} ({d['action']})", before=after, after=before, actor=actor)
        backup_needed = maybe_auto_backup(conn, actor)
    backup = _backup_db("auto-10-edits", actor) if backup_needed else None
    return {"ok": True, "reverted_log_id": log_id, "backup": backup}
