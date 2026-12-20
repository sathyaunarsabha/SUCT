import sqlite3
from pathlib import Path
from typing import Any

SCHEMA = r"""
PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;

CREATE TABLE IF NOT EXISTS app_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS files (
  file_uid TEXT PRIMARY KEY,
  relative_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  extension TEXT,
  size_bytes INTEGER,
  mtime_utc TEXT,
  media_type TEXT,
  exists_on_disk INTEGER NOT NULL DEFAULT 1,
  first_seen_at TEXT,
  last_seen_at TEXT,
  content_hash TEXT,
  partial_hash TEXT,
  audio_fingerprint TEXT,
  notes TEXT
);
CREATE INDEX IF NOT EXISTS idx_files_relative_path ON files(relative_path);
CREATE INDEX IF NOT EXISTS idx_files_exists ON files(exists_on_disk);

CREATE TABLE IF NOT EXISTS file_status (
  file_uid TEXT NOT NULL,
  dimension TEXT NOT NULL,
  value TEXT NOT NULL,
  method TEXT,
  source TEXT NOT NULL,
  confidence REAL,
  updated_at TEXT NOT NULL,
  updated_by TEXT,
  PRIMARY KEY (file_uid, dimension),
  FOREIGN KEY (file_uid) REFERENCES files(file_uid) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS status_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  file_uid TEXT NOT NULL,
  dimension TEXT NOT NULL,
  old_value TEXT,
  new_value TEXT,
  method TEXT,
  source TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  updated_by TEXT,
  details TEXT,
  FOREIGN KEY (file_uid) REFERENCES files(file_uid) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS file_path_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  file_uid TEXT NOT NULL,
  old_relative_path TEXT,
  new_relative_path TEXT,
  change_type TEXT NOT NULL,
  detected_at TEXT NOT NULL,
  approved_at TEXT,
  approved_by TEXT,
  details TEXT,
  FOREIGN KEY (file_uid) REFERENCES files(file_uid) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS import_rows (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source_file TEXT NOT NULL,
  source_sheet TEXT,
  source_row_number INTEGER,
  raw_json TEXT NOT NULL,
  parent_folder TEXT,
  sub_folder TEXT,
  file_name TEXT,
  person TEXT,
  full_text TEXT,
  tagging_status TEXT,
  other_status TEXT,
  backup_status TEXT,
  ganesh_sync_status TEXT,
  detected_green INTEGER NOT NULL DEFAULT 0,
  detected_orange INTEGER NOT NULL DEFAULT 0,
  detected_yellow INTEGER NOT NULL DEFAULT 0,
  suggested_tagging_status TEXT,
  review_status TEXT NOT NULL DEFAULT 'pending',
  review_note TEXT,
  imported_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_type TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL,
  started_at TEXT,
  finished_at TEXT,
  summary_json TEXT,
  error TEXT
);

CREATE TABLE IF NOT EXISTS backups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  target TEXT NOT NULL,
  path TEXT NOT NULL,
  created_at TEXT NOT NULL,
  size_bytes INTEGER,
  kind TEXT NOT NULL,
  status TEXT NOT NULL,
  notes TEXT
);
"""


def connect(db_path: Path) -> sqlite3.Connection:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path))
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


def init_db(db_path: Path) -> None:
    conn = connect(db_path)
    try:
        conn.executescript(SCHEMA)
        conn.commit()
    finally:
        conn.close()


def query_all(conn: sqlite3.Connection, sql: str, params: tuple[Any, ...] = ()) -> list[dict[str, Any]]:
    rows = conn.execute(sql, params).fetchall()
    return [dict(r) for r in rows]


def query_one(conn: sqlite3.Connection, sql: str, params: tuple[Any, ...] = ()) -> dict[str, Any] | None:
    row = conn.execute(sql, params).fetchone()
    return dict(row) if row else None
