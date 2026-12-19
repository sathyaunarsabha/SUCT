from __future__ import annotations

import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .database import connect


def utc_now() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def _row_to_dict(row: sqlite3.Row | None) -> dict[str, Any] | None:
    return dict(row) if row else None


def upsert_recording(conn: sqlite3.Connection, rec: dict[str, Any]) -> None:
    now = utc_now()
    existing = conn.execute("SELECT file_id, status, bytes_downloaded, local_path, relative_path, completed_at, verified_at, remote_deleted_at, checksum_sha256 FROM recordings WHERE file_id=?", (rec["file_id"],)).fetchone()
    if existing:
        # Don't overwrite local progress/status for active/completed rows except metadata.
        conn.execute(
            """
            UPDATE recordings SET
              meeting_id=?, meeting_uuid=?, meeting_topic=?, meeting_start=?,
              recording_type=?, file_extension=?, file_size=?,
              download_url=?, play_url=?, updated_at=?
            WHERE file_id=?
            """,
            (
                rec["meeting_id"], rec.get("meeting_uuid"), rec.get("meeting_topic"), rec.get("meeting_start"),
                rec.get("recording_type"), rec.get("file_extension"), rec.get("file_size"),
                rec.get("download_url"), rec.get("play_url"), now, rec["file_id"],
            ),
        )
    else:
        conn.execute(
            """
            INSERT INTO recordings (
              file_id, meeting_id, meeting_uuid, meeting_topic, meeting_start,
              recording_type, file_extension, file_size, download_url, play_url,
              local_path, relative_path, status, bytes_downloaded, checksum_sha256, error,
              discovered_at, updated_at
            ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
            """,
            (
                rec["file_id"], rec["meeting_id"], rec.get("meeting_uuid"), rec.get("meeting_topic"), rec.get("meeting_start"),
                rec.get("recording_type"), rec.get("file_extension"), rec.get("file_size"),
                rec.get("download_url"), rec.get("play_url"),
                rec.get("local_path"), rec.get("relative_path"), "pending", 0, None, None,
                now, now,
            ),
        )


def list_recordings(conn: sqlite3.Connection, status: str | None = None) -> list[dict[str, Any]]:
    if status and status != "all":
        rows = conn.execute("SELECT * FROM recordings WHERE status=? ORDER BY meeting_start DESC, meeting_topic, recording_type", (status,)).fetchall()
    else:
        rows = conn.execute("SELECT * FROM recordings ORDER BY meeting_start DESC, meeting_topic, recording_type").fetchall()
    return [dict(r) for r in rows]


def get_recording(conn: sqlite3.Connection, file_id: str) -> dict[str, Any] | None:
    row = conn.execute("SELECT * FROM recordings WHERE file_id=?", (file_id,)).fetchone()
    return _row_to_dict(row)


def set_status(conn: sqlite3.Connection, file_id: str, status: str, *, error: str | None = None, **fields: Any) -> None:
    parts = ["status=?", "updated_at=?", "error=?"]
    vals: list[Any] = [status, utc_now(), error]
    for k, v in fields.items():
        parts.append(f"{k}=?")
        vals.append(v)
    vals.append(file_id)
    conn.execute(f"UPDATE recordings SET {', '.join(parts)} WHERE file_id=?", vals)


def update_progress(conn: sqlite3.Connection, file_id: str, bytes_downloaded: int, local_path: str | None = None) -> None:
    if local_path is not None:
        conn.execute("UPDATE recordings SET bytes_downloaded=?, local_path=?, updated_at=?, status='downloading', error=NULL WHERE file_id=?", (bytes_downloaded, local_path, utc_now(), file_id))
    else:
        conn.execute("UPDATE recordings SET bytes_downloaded=?, updated_at=?, status='downloading', error=NULL WHERE file_id=?", (bytes_downloaded, utc_now(), file_id))


def reset_downloading_to_pending(conn: sqlite3.Connection) -> int:
    cur = conn.execute("UPDATE recordings SET status='pending', updated_at=?, error=NULL WHERE status='downloading'", (utc_now(),))
    return cur.rowcount


def summary(conn: sqlite3.Connection) -> dict[str, Any]:
    rows = conn.execute("SELECT status, COUNT(*) as n, COALESCE(SUM(file_size),0) as total_size, COALESCE(SUM(bytes_downloaded),0) as downloaded FROM recordings GROUP BY status").fetchall()
    by_status = {r["status"]: {"count": r["n"], "total_size": r["total_size"], "downloaded": r["downloaded"]} for r in rows}
    total = conn.execute("SELECT COUNT(*) as n, COALESCE(SUM(file_size),0) as total_size, COALESCE(SUM(bytes_downloaded),0) as downloaded FROM recordings").fetchone()
    remaining = conn.execute("SELECT COALESCE(SUM(CASE WHEN file_size IS NOT NULL AND file_size > bytes_downloaded THEN file_size - bytes_downloaded WHEN file_size IS NULL AND status IN ('pending','downloading','failed') THEN 0 ELSE 0 END),0) as remaining FROM recordings WHERE status IN ('pending','downloading','failed')").fetchone()
    return {
        "total_count": total["n"],
        "total_size": total["total_size"],
        "downloaded_bytes": total["downloaded"],
        "remaining_bytes_known": remaining["remaining"],
        "by_status": by_status,
    }
