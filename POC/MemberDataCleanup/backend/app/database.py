"""SQLite connection, schema initialization, and transaction helpers."""

from __future__ import annotations

import sqlite3
from contextlib import contextmanager
from typing import Iterator

from .config import SCHEMA_PATH, DB_PATH, ensure_dirs


def get_connection() -> sqlite3.Connection:
    ensure_dirs()
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA journal_mode = WAL")
    return conn


@contextmanager
def transaction(conn: sqlite3.Connection | None = None) -> Iterator[sqlite3.Connection]:
    own = conn is None
    conn = conn or get_connection()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        if own:
            conn.close()


def init_db() -> None:
    ensure_dirs()
    conn = get_connection()
    try:
        conn.executescript(SCHEMA_PATH.read_text(encoding="utf-8"))
        _migrate_merge_audit(conn)
        _ensure_columns(conn, "session_calendar", {
            "session_label": "TEXT", "host": "TEXT", "session_by": "TEXT",
            "participants": "INTEGER", "total_donated": "INTEGER",
        })
        _ensure_columns(conn, "session_attendance", {"session_label": "TEXT"})
        _ensure_columns(conn, "source_records", {
            "ignored": "INTEGER NOT NULL DEFAULT 0",
            "ignore_reason": "TEXT",
            "detached_at": "TEXT",
            "manual_person_id": "TEXT",
            "manual_member_code": "TEXT",
        })
        _ensure_columns(conn, "person", {
            "spiritual_status": "TEXT NOT NULL DEFAULT 'none'",  # none/pending/active/rejected/on_hold
            "spiritual_batch": "TEXT",
            "alt_phone": "TEXT",
            "blood_group": "TEXT",
            "education": "TEXT",
            "occupation": "TEXT",
            "marital_status": "TEXT",
            "wedding_date": "TEXT",
            "spouse_name": "TEXT",
            "children_names": "TEXT",
            "prior_meditation_experience": "TEXT",
            "referred_by": "TEXT",
            "referee_relation": "TEXT",
            "profile_json": "TEXT",  # extensible extra fields (children details etc.)
        })
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS app_settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL,
                updated_at TEXT NOT NULL DEFAULT (datetime('now'))
            );
            CREATE TABLE IF NOT EXISTS change_log (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                actor TEXT NOT NULL DEFAULT 'admin',
                action TEXT NOT NULL,
                entity_type TEXT NOT NULL,
                entity_id TEXT,
                person_id TEXT,
                summary TEXT,
                before_json TEXT,
                after_json TEXT,
                reverted_at TEXT,
                revert_of INTEGER REFERENCES change_log(id)
            );
            CREATE INDEX IF NOT EXISTS idx_change_log_person ON change_log(person_id, id DESC);
            CREATE INDEX IF NOT EXISTS idx_change_log_created ON change_log(created_at DESC);
            """
        )
        with transaction(conn):
            seed_relation_types(conn)
            _seed_settings(conn)
    finally:
        conn.close()


def _migrate_merge_audit(conn: sqlite3.Connection) -> None:
    """Drop the FK on merged_person_id (the merged person row is deleted on merge)."""
    sql = conn.execute(
        "SELECT sql FROM sqlite_master WHERE type='table' AND name='merge_audit'"
    ).fetchone()
    if sql and "merged_person_id    TEXT NOT NULL REFERENCES person(person_id)" in sql["sql"]:
        conn.execute("PRAGMA foreign_keys = OFF")
        with transaction(conn):
            conn.execute("ALTER TABLE merge_audit RENAME TO merge_audit_old")
            conn.execute(
                """CREATE TABLE merge_audit (
                       id INTEGER PRIMARY KEY AUTOINCREMENT,
                       survivor_person_id TEXT NOT NULL REFERENCES person(person_id),
                       merged_person_id TEXT NOT NULL,
                       before_json TEXT NOT NULL,
                       after_json TEXT NOT NULL,
                       created_at TEXT NOT NULL DEFAULT (datetime('now')),
                       undo_of INTEGER REFERENCES merge_audit(id)
                   )"""
            )
            conn.execute("INSERT INTO merge_audit SELECT * FROM merge_audit_old")
            conn.execute("DROP TABLE merge_audit_old")
        conn.execute("PRAGMA foreign_keys = ON")


def _ensure_columns(conn: sqlite3.Connection, table: str, columns: dict[str, str]) -> None:
    existing = {r["name"] for r in conn.execute(f"PRAGMA table_info({table})")}
    for name, decl in columns.items():
        if name not in existing:
            conn.execute(f"ALTER TABLE {table} ADD COLUMN {name} {decl}")


DEFAULT_RELATION_TYPES = [
    ("parent_of", "Parent of", "child_of", 0, "family"),
    ("child_of", "Child of", "parent_of", 0, "family"),
    ("spouse_of", "Spouse of", "spouse_of", 1, "family"),
    ("sibling_of", "Sibling of", "sibling_of", 1, "family"),
    ("grandparent_of", "Grandparent of", "grandchild_of", 0, "family"),
    ("grandchild_of", "Grandchild of", "grandparent_of", 0, "family"),
    ("in_law_of", "In-law of", "in_law_of", 1, "family"),
    ("cousin_of", "Cousin of", "cousin_of", 1, "family"),
    ("guardian_of", "Guardian of", "ward_of", 0, "family"),
    ("ward_of", "Ward of", "guardian_of", 0, "family"),
    ("friend_of", "Friend of", "friend_of", 1, "social"),
    ("referrer_of", "Referrer of", "referred_by", 0, "referral"),
    ("referred_by", "Referred by", "referrer_of", 0, "referral"),
    ("sponsored_by", "Sponsored by", "sponsor_of", 0, "organizational"),
    ("sponsor_of", "Sponsor of", "sponsored_by", 0, "organizational"),
]


def seed_relation_types(conn: sqlite3.Connection) -> None:
    conn.executemany(
        "INSERT OR IGNORE INTO relation_types (code, label, inverse_code, is_symmetric, category) VALUES (?, ?, ?, ?, ?)",
        DEFAULT_RELATION_TYPES,
    )


DEFAULT_SETTINGS = {
    "audit_logging_enabled": "0",
    "auto_backup_every_edits": "10",
}


def _seed_settings(conn: sqlite3.Connection) -> None:
    for key, value in DEFAULT_SETTINGS.items():
        conn.execute("INSERT OR IGNORE INTO app_settings (key, value) VALUES (?, ?)", (key, value))


def get_setting(conn: sqlite3.Connection, key: str, default: str = "") -> str:
    row = conn.execute("SELECT value FROM app_settings WHERE key = ?", (key,)).fetchone()
    return str(row["value"]) if row else default


def set_setting(conn: sqlite3.Connection, key: str, value: str) -> None:
    conn.execute(
        """INSERT INTO app_settings(key, value, updated_at) VALUES (?, ?, datetime('now'))
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')""",
        (key, value),
    )
