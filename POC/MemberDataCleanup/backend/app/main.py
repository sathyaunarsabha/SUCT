"""FastAPI entry point for Member Management Phase 1 (data cleanup)."""

from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware

from .config import DB_PATH
from .admin import router as admin_router
from .browse import router as browse_router
from .database import init_db, seed_relation_types, transaction
from .review import router as review_router


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    with transaction() as conn:
        seed_relation_types(conn)
    yield


app = FastAPI(title="SUCT Member Data Cleanup (Phase 1)", version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["*"],
)
app.include_router(review_router)
app.include_router(browse_router)
app.include_router(admin_router)


@app.get("/health")
def health():
    return {"status": "ok", "db": str(DB_PATH)}


@app.get("/stats")
def stats():
    tables = [
        "person", "person_identifiers", "person_names", "import_batches",
        "source_records", "match_candidates", "review_items", "merge_audit",
        "person_roles", "mounam_sittings", "session_calendar", "session_attendance",
        "donations", "subscription_eligibility", "person_relationships",
        "relation_types", "field_provenance", "code_sequences",
        "person_documents", "policy_rules",
    ]
    with transaction() as conn:
        counts = {t: conn.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0] for t in tables}
    return counts


@app.get("/schema/tables")
def schema_tables():
    with transaction() as conn:
        rows = conn.execute(
            "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
        ).fetchall()
    return [row["name"] for row in rows]


@app.get("/persons")
def list_persons(limit: int = Query(50, le=500), offset: int = 0, origin: str | None = None):
    with transaction() as conn:
        if origin:
            rows = conn.execute(
                "SELECT * FROM person WHERE origin_code = ? ORDER BY created_at LIMIT ? OFFSET ?",
                (origin, limit, offset),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM person ORDER BY created_at LIMIT ? OFFSET ?", (limit, offset)
            ).fetchall()
    return [dict(row) for row in rows]


@app.get("/match-candidates")
def list_match_candidates(limit: int = Query(50, le=500), status: str = "pending", min_score: float = 0):
    with transaction() as conn:
        rows = conn.execute(
            """SELECT mc.*, s.source_code, s.sheet_name, s.raw_json,
                      p.member_code, p.full_name AS candidate_name
               FROM match_candidates mc
               JOIN source_records s ON s.id = mc.source_record_id
               JOIN person p ON p.person_id = mc.candidate_person_id
               WHERE mc.status = ? AND mc.score >= ?
               ORDER BY mc.score DESC LIMIT ?""",
            (status, min_score, limit),
        ).fetchall()
    return [dict(row) for row in rows]


@app.get("/api/import-batches")
def list_import_batches(limit: int = Query(50, le=200)):
    with transaction() as conn:
        rows = conn.execute(
            "SELECT * FROM import_batches ORDER BY id DESC LIMIT ?", (limit,)
        ).fetchall()
    return [dict(row) for row in rows]


@app.get("/review-items")
def list_review_items(limit: int = Query(50, le=500), item_type: str | None = None):
    with transaction() as conn:
        if item_type:
            rows = conn.execute(
                "SELECT * FROM review_items WHERE status = 'pending' AND item_type = ? ORDER BY id LIMIT ?",
                (item_type, limit),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM review_items WHERE status = 'pending' ORDER BY id LIMIT ?", (limit,)
            ).fetchall()
    return [dict(row) for row in rows]


@app.get("/api/policy-rules")
def list_policy_rules():
    with transaction() as conn:
        return [dict(r) for r in conn.execute("SELECT * FROM policy_rules ORDER BY rule_code")]


@app.get("/api/session-calendar")
def list_session_calendar(limit: int = Query(100, le=500)):
    with transaction() as conn:
        return [dict(r) for r in conn.execute(
            "SELECT * FROM session_calendar ORDER BY session_date DESC LIMIT ?", (limit,)
        )]


@app.get("/api/documents")
def list_documents(status: str | None = None, limit: int = Query(100, le=500)):
    with transaction() as conn:
        if status:
            rows = conn.execute(
                "SELECT d.*, p.member_code, p.full_name FROM person_documents d "
                "LEFT JOIN person p ON p.person_id = d.person_id "
                "WHERE d.status = ? ORDER BY d.id LIMIT ?", (status, limit)
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT d.*, p.member_code, p.full_name FROM person_documents d "
                "LEFT JOIN person p ON p.person_id = d.person_id "
                "ORDER BY d.id LIMIT ?", (limit,)
            ).fetchall()
    return [dict(r) for r in rows]
