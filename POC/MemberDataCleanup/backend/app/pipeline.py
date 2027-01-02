"""M3 pipeline: cluster staged rows, allocate member IDs, and generate review candidates."""

from __future__ import annotations

import json
from collections import defaultdict
from dataclasses import dataclass
from typing import Any

from .database import get_connection, transaction
from .ids import allocate_member_code, earliest_origin, new_ulid
from .matching import blocking_keys, name_similarity, reasons_to_json, score_pair
from .parsing import ParsedRow, parse_source_record

SOURCE_PRIORITY = {"MASTER": 0, "MEMBERS_LIST": 1, "ZOOM_SS": 2, "SBI_DONORS": 3, "VOLUNTEERS": 4}
NON_IDENTIFIER_TYPES = {"mobile_from_sheet"}
AMBIGUOUS_ID_TYPES = {"zoom_ss_id"}
ZOOM_ID_NAMESPACES = ("trust_pattarai_id", "tirunelveli_id", "kutralam_id", "non_pattarai_id", "mouna_yogigal_id", "trust_member_id")
ENRICHMENT_TABLES = (
    "person_documents",
    "person_relationships",
    "subscription_eligibility",
    "donations",
    "session_attendance",
    "session_calendar",
    "mounam_sittings",
    "person_roles",
)


def form_id_namespaces(value: str) -> tuple[str, ...]:
    if value.startswith("NP-"):
        return ("non_pattarai_id",)
    if value.startswith("MY-"):
        return ("mouna_yogigal_id",)
    if value.startswith("P6-") or value.startswith("P7-"):
        return ("trust_pattarai_id", "kutralam_id")
    if value.startswith("P") and len(value) >= 4 and value[1].isdigit():
        return ("trust_pattarai_id", "tirunelveli_id")
    return ZOOM_ID_NAMESPACES


class UnionFind:
    def __init__(self, n: int):
        self.parent = list(range(n))

    def find(self, i: int) -> int:
        while self.parent[i] != i:
            self.parent[i] = self.parent[self.parent[i]]
            i = self.parent[i]
        return i

    def union(self, a: int, b: int) -> None:
        ra, rb = self.find(a), self.find(b)
        if ra != rb:
            self.parent[rb] = ra


def _compatible(a: ParsedRow, b: ParsedRow) -> bool:
    if a.phone_normalized and b.phone_normalized and a.phone_normalized != b.phone_normalized:
        return False
    if a.dob and b.dob and a.dob != b.dob:
        return False
    sim = name_similarity(a.normalized_name, b.normalized_name)
    return sim >= 0.55 or (a.phone_normalized and a.phone_normalized == b.phone_normalized)


def _best_value(rows: list[ParsedRow], attr: str) -> tuple[Any, int]:
    candidates = [getattr(r, attr) for r in rows if getattr(r, attr)]
    if not candidates:
        return None, 0
    best = min(
        rows,
        key=lambda r: (
            -r.rank,
            -(len(str(getattr(r, attr) or ""))),
            r.source_record_id,
        ),
    )
    return getattr(best, attr), best.source_record_id


@dataclass
class RunSummary:
    parsed_rows: int
    skipped_rows: int
    persons_created: int
    identifiers_created: int
    match_candidates: int
    review_items: int


def reset_generated(conn) -> None:
    with transaction(conn):
        conn.execute("DELETE FROM match_candidates")
        conn.execute("DELETE FROM review_items WHERE item_type != 'master_doubts'")
        for table in ENRICHMENT_TABLES:
            conn.execute(f"DELETE FROM {table}")
        conn.execute("DELETE FROM person")
        conn.execute("DELETE FROM code_sequences")
        conn.execute(
            """UPDATE source_records
               SET person_id = NULL, link_status = CASE WHEN COALESCE(ignored,0)=1 THEN 'ignored' ELSE 'needs_review' END,
                   highlight_reason = NULL
               WHERE manual_person_id IS NULL"""
        )


def run_matching(reset: bool = True) -> RunSummary:
    conn = get_connection()
    try:
        if reset:
            reset_generated(conn)

        records = conn.execute("SELECT * FROM source_records ORDER BY id").fetchall()
        parsed: list[ParsedRow] = []
        sid_to_idx: dict[int, int] = {}
        manual_links: list[tuple[int, str]] = []  # (source_record_id, person_id)
        for rec in records:
            recd = dict(rec)
            if recd.get("ignored"):
                continue
            manual_pid = recd.get("manual_person_id") or recd.get("manual_member_code")
            if manual_pid:
                manual_links.append((int(recd["id"]), str(manual_pid)))
                continue
            p = parse_source_record(rec)
            if not p.skip:
                p.rank = SOURCE_PRIORITY.get(p.source_code, p.rank)
                sid_to_idx[p.source_record_id] = len(parsed)
                parsed.append(p)

        uf = UnionFind(len(parsed))
        by_id: dict[tuple[str, str], list[int]] = defaultdict(list)
        by_phone: dict[str, list[int]] = defaultdict(list)
        by_email: dict[str, list[int]] = defaultdict(list)
        by_name_dob: dict[tuple[str, str], list[int]] = defaultdict(list)
        ambiguous_rows: list[int] = []

        for idx, p in enumerate(parsed):
            for id_type, value in p.identifiers:
                if id_type in NON_IDENTIFIER_TYPES:
                    continue
                if id_type in AMBIGUOUS_ID_TYPES:
                    ambiguous_rows.append(idx)
                    continue
                by_id[(id_type, value)].append(idx)
            if p.phone_normalized:
                by_phone[p.phone_normalized].append(idx)
            if p.email:
                by_email[p.email.casefold()].append(idx)
            if p.normalized_name and p.dob:
                by_name_dob[(p.normalized_name, p.dob)].append(idx)

        # 1) Exact legacy ID links (skip clearly conflicting rows -> review)
        for key, idxs in by_id.items():
            if len(idxs) < 2:
                continue
            base = parsed[idxs[0]]
            for idx in idxs[1:]:
                if _compatible(base, parsed[idx]):
                    uf.union(idxs[0], idx)
                else:
                    _add_review(conn, "ambiguous_id", {
                        "identifier_type": key[0], "identifier_value": key[1],
                        "source_record_ids": [base.source_record_id, parsed[idx].source_record_id],
                    })

        # 2) Phone + similar name, or same name + DOB
        for idxs in by_phone.values():
            for pos in range(1, len(idxs)):
                a, b = parsed[idxs[0]], parsed[idxs[pos]]
                if name_similarity(a.normalized_name, b.normalized_name) >= 0.70:
                    uf.union(idxs[0], idxs[pos])
        for idxs in by_email.values():
            for idx in idxs[1:]:
                if name_similarity(parsed[idxs[0]].normalized_name, parsed[idx].normalized_name) >= 0.55:
                    uf.union(idxs[0], idx)
        for idxs in by_name_dob.values():
            for idx in idxs[1:]:
                uf.union(idxs[0], idx)

        # 3) Resolve ambiguous IDs (ZOOM_SS and form image filenames) against established IDs
        def rebuild_id_owner() -> dict[tuple[str, str], int]:
            return {
                (id_type, value): uf.find(idxs[0])
                for (id_type, value), idxs in by_id.items()
            }

        for idx in ambiguous_rows:
            p = parsed[idx]
            id_type, val = next((t, v) for t, v in p.identifiers if t in AMBIGUOUS_ID_TYPES)
            namespaces = ZOOM_ID_NAMESPACES
            id_owner = rebuild_id_owner()
            matches = [
                (t, val, root_id)
                for t in namespaces
                if (root_id := id_owner.get((t, val))) is not None
            ]
            unique_roots = sorted({m[2] for m in matches})
            if len(unique_roots) == 1:
                root = unique_roots[0]
                cluster = [i for i in range(len(parsed)) if uf.find(i) == root]
                if p.source_code == "FORM_IMAGES" or any(
                    _compatible(p, parsed[i]) for i in cluster
                ):
                    uf.union(idx, root)
                else:
                    _add_review(conn, "ambiguous_id", {
                        "identifier_value": val, "source_record_ids": [p.source_record_id],
                        "reason": "name/phone conflict with ID match",
                    })
            elif len(unique_roots) > 1:
                _add_review(conn, "ambiguous_id", {
                    "identifier_value": val,
                    "candidate_roots": unique_roots,
                    "source_record_ids": [p.source_record_id],
                    "reason": "ID exists in multiple namespaces",
                })
            else:
                item_type = "missing_from_master" if p.source_code == "FORM_IMAGES" else "unmatched_id"
                _add_review(conn, item_type, {
                    "identifier_value": val,
                    "file_name": p.raw.get("FILE_NAME"),
                    "folder": p.raw.get("FOLDER"),
                    "source_record_ids": [p.source_record_id],
                    "source_code": p.source_code,
                })
                conn.execute(
                    "UPDATE source_records SET highlight_reason = ? WHERE id = ?",
                    (item_type, p.source_record_id),
                )

        # Group final clusters
        clusters: dict[int, list[int]] = defaultdict(list)
        for idx in range(len(parsed)):
            clusters[uf.find(idx)].append(idx)

        identifiers_created = 0
        with transaction(conn):
            for root, idxs in clusters.items():
                rows = [parsed[i] for i in idxs]
                person_id, member_code = _create_person(conn, rows)
                identifiers_created += _store_identifiers(conn, person_id, rows)
                for p in rows:
                    conn.execute(
                        "UPDATE source_records SET person_id = ?, link_status = 'linked' WHERE id = ?",
                        (person_id, p.source_record_id),
                    )
            # Restore manual attachments made through the admin/detach workflow.
            for source_record_id, manual_pid in manual_links:
                pid = manual_pid
                if not conn.execute("SELECT 1 FROM person WHERE person_id=?", (pid,)).fetchone():
                    rec = conn.execute("SELECT manual_member_code FROM source_records WHERE id=?", (source_record_id,)).fetchone()
                    code = rec["manual_member_code"] if rec else None
                    if code:
                        found = conn.execute("SELECT person_id FROM person WHERE member_code=?", (code,)).fetchone()
                        pid = found["person_id"] if found else None
                if not pid or not conn.execute("SELECT 1 FROM person WHERE person_id=?", (pid,)).fetchone():
                    conn.execute(
                        "UPDATE source_records SET manual_person_id=NULL, manual_member_code=NULL, link_status='needs_review' WHERE id=?",
                        (source_record_id,),
                    )
                    continue
                conn.execute(
                    """UPDATE source_records
                       SET person_id=?, manual_person_id=?, link_status='linked_manual', ignored=0, ignore_reason=NULL, detached_at=NULL
                       WHERE id=?""",
                    (pid, pid, source_record_id),
                )
                rec = conn.execute("SELECT * FROM source_records WHERE id=?", (source_record_id,)).fetchone()
                if rec:
                    from .admin import _store_manual_source_evidence
                    _store_manual_source_evidence(conn, pid, source_record_id)

            # Seed SBI donor name match suggestions for human confirmation
            persons = [dict(r) for r in conn.execute("SELECT * FROM person").fetchall()]
            for p in parsed:
                if not p.is_sbi_name:
                    continue
                best = max((score_pair(p, cand) for cand in persons), key=lambda x: x[0], default=(0, []))
                if best[0] >= 40:
                    _add_review(conn, "sbi_name_match", {
                        "sbi_name": p.full_name,
                        "source_record_id": p.source_record_id,
                        "score": best[0],
                        "reasons": best[1],
                    })

        # 4) Generate explainable candidate pairs for GUI review (no auto-merge)
        person_rows = [dict(r) for r in conn.execute("SELECT * FROM person").fetchall()]
        person_by_id = {p["person_id"]: p for p in person_rows}
        person_ids_by_key = _build_person_index(conn, person_rows)
        with transaction(conn):
            for p in parsed:
                linked_person = conn.execute(
                    "SELECT person_id FROM source_records WHERE id = ?", (p.source_record_id,)
                ).fetchone()["person_id"]
                scores: dict[str, tuple[float, list[str], str | None]] = {}
                for key in blocking_keys(p, include_zoom_id=False):
                    for pid in person_ids_by_key.get(key, []):
                        if pid == linked_person:
                            continue
                        id_match = _id_match(p, conn, pid)
                        score, reasons = score_pair(p, person_by_id[pid], id_match)
                        if score < 40:
                            continue
                        if pid not in scores or score > scores[pid][0]:
                            scores[pid] = (score, reasons, key)
                for pid, (score, reasons, key) in scores.items():
                    conn.execute(
                        """INSERT OR IGNORE INTO match_candidates
                           (source_record_id, candidate_person_id, score, reasons_json)
                           VALUES (?, ?, ?, ?)""",
                        (p.source_record_id, pid, score, reasons_to_json(reasons, key)),
                    )

        review_count = conn.execute(
            "SELECT COUNT(*) FROM review_items WHERE item_type != 'master_doubts'"
        ).fetchone()[0]
        person_count = conn.execute("SELECT COUNT(*) FROM person").fetchone()[0]
        return RunSummary(
            parsed_rows=len(parsed),
            skipped_rows=len(records) - len(parsed),
            persons_created=person_count,
            identifiers_created=identifiers_created,
            match_candidates=conn.execute("SELECT COUNT(*) FROM match_candidates").fetchone()[0],
            review_items=review_count,
        )
    finally:
        conn.close()


def _add_review(conn, item_type: str, payload: dict[str, Any]) -> None:
    conn.execute(
        "INSERT INTO review_items (item_type, payload_json) VALUES (?, ?)",
        (item_type, json.dumps(payload, default=str, ensure_ascii=False)),
    )


def _create_person(conn, rows: list[ParsedRow], origin_override: str | None = None) -> tuple[str, str]:
    ordered = sorted(rows, key=lambda r: (-r.rank, r.source_record_id))
    names = [r.full_name for r in ordered if r.full_name]
    # Prefer non-SBI names for the canonical display name
    member_names = [r.full_name for r in ordered if r.full_name and not r.is_sbi_name]
    display_name = member_names[0] if member_names else (names[0] if names else "Unknown")

    origin = origin_override or earliest_origin([(r.origin_hint, r.origin_date) for r in rows])
    phone, phone_sid = _best_value(ordered, "phone_normalized")
    email, email_sid = _best_value(ordered, "email")
    dob, dob_sid = _best_value(ordered, "dob")
    gender, gender_sid = _best_value(ordered, "gender")
    address, address_sid = _best_value(ordered, "address")
    city, city_sid = _best_value(ordered, "city")
    doc, doc_sid = _best_value(ordered, "document_ref")

    person_id = new_ulid()
    member_code = allocate_member_code(conn, origin)
    origin_source = min(rows, key=lambda r: (r.rank, r.source_record_id)).source_code
    origin_dates = [r.origin_date for r in rows if r.origin_date]
    origin_date = min(origin_dates) if origin_dates else None

    conn.execute(
        """INSERT INTO person
           (person_id, member_code, origin_code, origin_source, origin_date,
            full_name, normalized_name, date_of_birth, gender,
            phone_normalized, phone_raw, email, address, city, document_ref)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (
            person_id, member_code, origin, origin_source, origin_date,
            display_name, _norm(display_name), dob, gender,
            phone, _raw_phone(ordered), email, address, city, doc,
        ),
    )

    # Store all observed names with provenance (SBI statement name vs member name)
    seen: set[tuple[str, str]] = set()
    for r in ordered:
        if not r.full_name:
            continue
        label = "sbi_statement" if r.is_sbi_name else "member_data"
        key = (r.full_name.casefold(), label)
        if key in seen:
            continue
        seen.add(key)
        conn.execute(
            "INSERT INTO person_names (person_id, full_name, name_source, is_primary, document_ref) VALUES (?, ?, ?, ?, ?)",
            (person_id, r.full_name, label, 1 if r.full_name == display_name else 0, r.document_ref),
        )

    # Field-level provenance
    for field_name, value, sid in (
        ("phone_normalized", phone, phone_sid),
        ("email", email, email_sid),
        ("date_of_birth", dob, dob_sid),
        ("gender", gender, gender_sid),
        ("address", address, address_sid),
        ("city", city, city_sid),
        ("document_ref", doc, doc_sid),
    ):
        if value and sid:
            conn.execute(
                """INSERT INTO field_provenance (person_id, field_name, value, source_record_id)
                   VALUES (?, ?, ?, ?)""",
                (person_id, field_name, str(value), sid),
            )
    return person_id, member_code


def _norm(name: str) -> str:
    from .normalize import normalize_name
    return normalize_name(name)


def _raw_phone(rows: list[ParsedRow]) -> str | None:
    return next((r.phone_raw for r in rows if r.phone_raw), None)


def _store_identifiers(conn, person_id: str, rows: list[ParsedRow]) -> int:
    unique: dict[tuple[str, str], ParsedRow] = {}
    for r in sorted(rows, key=lambda x: (x.rank, x.source_record_id)):
        for id_type, value in r.identifiers:
            if id_type in NON_IDENTIFIER_TYPES:
                continue
            unique.setdefault((id_type, value), r)
    count = 0
    for (id_type, value), r in unique.items():
        cur = conn.execute(
            """INSERT OR IGNORE INTO person_identifiers
               (person_id, source_code, identifier_type, identifier_value)
               VALUES (?, ?, ?, ?)""",
            (person_id, r.source_code, id_type, value),
        )
        count += cur.rowcount
    return count


def _build_person_index(conn, person_rows: list[dict[str, Any]]) -> dict[str, list[str]]:
    index: dict[str, list[str]] = defaultdict(list)
    ident_rows = conn.execute("SELECT person_id, identifier_type, identifier_value FROM person_identifiers").fetchall()
    ids_by_person: dict[str, list[tuple[str, str]]] = defaultdict(list)
    for r in ident_rows:
        ids_by_person[r["person_id"]].append((r["identifier_type"], r["identifier_value"]))

    for p in person_rows:
        pid = p["person_id"]
        if p.get("phone_normalized"):
            index[f"phone:{p['phone_normalized']}"].append(pid)
        if p.get("email"):
            index[f"email:{p['email'].casefold()}"].append(pid)
        if p.get("normalized_name"):
            index[f"name:{p['normalized_name']}"].append(pid)
            if p.get("date_of_birth"):
                index[f"name_dob:{p['normalized_name']}|{p['date_of_birth']}"].append(pid)
            tokens = p["normalized_name"].split()
            if len(tokens) >= 2 and p.get("phone_normalized"):
                index[f"surname_phone:{tokens[-1]}|{p['phone_normalized']}"].append(pid)
        for t, v in ids_by_person[pid]:
            index[f"id:{t}:{v}"].append(pid)
    return index


def _id_match(p: ParsedRow, conn, person_id: str) -> tuple[str, str] | None:
    for id_type, value in p.identifiers:
        if id_type in NON_IDENTIFIER_TYPES:
            continue
        row = conn.execute(
            "SELECT 1 FROM person_identifiers WHERE person_id = ? AND identifier_type = ? AND identifier_value = ?",
            (person_id, id_type, value),
        ).fetchone()
        if row:
            return (id_type, value)
    return None
