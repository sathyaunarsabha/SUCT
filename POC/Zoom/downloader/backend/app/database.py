from __future__ import annotations

import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

SCHEMA = """
PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS recordings (
  file_id TEXT PRIMARY KEY,
  meeting_id TEXT NOT NULL,
  meeting_uuid TEXT,
  meeting_topic TEXT,
  meeting_start TEXT,
  recording_type TEXT,
  file_extension TEXT,
  file_size INTEGER,
  download_url TEXT,
  play_url TEXT,
  local_path TEXT,
  relative_path TEXT,
  status TEXT NOT NULL,
  bytes_downloaded INTEGER NOT NULL DEFAULT 0,
  checksum_sha256 TEXT,
  error TEXT,
  discovered_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  completed_at TEXT,
  verified_at TEXT,
  remote_deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_recordings_status ON recordings(status);
CREATE INDEX IF NOT EXISTS idx_recordings_meeting ON recordings(meeting_id);
"""


def connect(db_path: Path) -> sqlite3.Connection:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.executescript(SCHEMA)
    return conn


@contextmanager
def db_session(db_path: Path) -> Iterator[sqlite3.Connection]:
    conn = connect(db_path)
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()
