from __future__ import annotations

import re
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx

from .config import RuntimeConfig, Settings, load_runtime_config, manifest_db_path, resolve_download_root, save_runtime_config, sessions_root
from .database import connect
from .manifest import get_recording, list_recordings, reset_downloading_to_pending, set_status, summary, update_progress, upsert_recording, utc_now
from .zoom_api import ZoomRecordingAPI, ZoomRecordingFile
from .zoom_auth import ZoomOAuth


def _safe_name(value: str, max_len: int = 80) -> str:
    value = re.sub(r"[^\w\-. ]+", "_", value, flags=re.UNICODE).strip(" ._")
    return (value[:max_len] or "recording").strip()


def _meeting_folder_name(rec: ZoomRecordingFile) -> str:
    dt = "undated"
    if rec.meeting_start:
        m = re.match(r"(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})", rec.meeting_start)
        if m:
            dt = f"{m.group(1)}_{m.group(2)}{m.group(3)}"
        else:
            dt = _safe_name(rec.meeting_start, 20)
    topic = _safe_name(rec.meeting_topic, 60)
    mid = rec.meeting_id or _safe_name(rec.meeting_uuid, 20)
    return f"{dt}_{topic}_{mid}"


def _file_name(rec: ZoomRecordingFile) -> str:
    ext = (rec.file_extension or "bin").lstrip(".").lower()
    rtype = _safe_name(rec.recording_type or "recording", 40)
    return f"{rtype}_{rec.file_id}.{ext}"


def _target_relative_path(rec: ZoomRecordingFile) -> str:
    year = "unknown"
    if rec.meeting_start and len(rec.meeting_start) >= 4 and rec.meeting_start[:4].isdigit():
        year = rec.meeting_start[:4]
    return str(Path(year) / _meeting_folder_name(rec) / _file_name(rec))


def datetime_from_mtime(path: Path) -> str | None:
    try:
        return datetime.fromtimestamp(path.stat().st_mtime, timezone.utc).replace(microsecond=0).isoformat()
    except Exception:
        return None


def _with_access_token(url: str, token: str) -> str:
    # Zoom recording download URLs commonly accept access_token as query param.
    from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit
    parts = urlsplit(url)
    q = dict(parse_qsl(parts.query, keep_blank_values=True))
    q["access_token"] = token
    return urlunsplit(parts._replace(query=urlencode(q)))


class DownloadManager:
    def __init__(self) -> None:
        self.settings = Settings()
        self.config = load_runtime_config()
        self.oauth = ZoomOAuth(
            account_id=self.settings.zoom_account_id,
            client_id=self.settings.zoom_client_id,
            client_secret=self.settings.zoom_client_secret,
            token_url=self.settings.zoom_oauth_url,
            timeout_seconds=self.settings.request_timeout_seconds,
        )
        self.api = ZoomRecordingAPI(self.oauth, base_url=self.settings.zoom_api_base_url, timeout_seconds=self.settings.request_timeout_seconds)
        self._lock = threading.Lock()
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None
        self._current_file_id: str | None = None
        self._last_error: str | None = None
        self._speed_bps: float = 0.0
        self._last_progress_sample: tuple[float, int] | None = None
        self._scan_status: str = "idle"
        self._scan_error: str | None = None
        self._scan_started_at: str | None = None
        self._scan_finished_at: str | None = None
        self._ensure_manifest_ready()

    def _legacy_manifest_db_path(self) -> Path:
        root = resolve_download_root(self.config)
        from .config import DATA_DIR
        base_dir = DATA_DIR if root is None else (root / ".zoom_downloader")
        return base_dir / "manifest.sqlite3"

    def _db_has_record_rows(self, db: Path) -> bool:
        if not db.exists():
            return False
        try:
            import sqlite3
            conn = sqlite3.connect(str(db))
            try:
                row = conn.execute("SELECT COUNT(*) FROM recordings").fetchone()
                return bool(row and int(row[0]) > 0)
            finally:
                conn.close()
        except Exception:
            return False

    def _migrate_legacy_manifest_if_needed(self) -> None:
        cfg = self.config
        if (cfg.active_session_id or "default") != "default":
            return
        legacy = self._legacy_manifest_db_path()
        new = manifest_db_path(cfg)
        if not legacy.exists():
            return
        # Don't migrate if legacy is already the same path.
        try:
            same = str(legacy.resolve()) == str(new.resolve())
        except Exception:
            same = str(legacy) == str(new)
        if same:
            return
        # Migrate if target missing, or target exists but is empty while legacy has data.
        if new.exists() and not (not self._db_has_record_rows(new) and self._db_has_record_rows(legacy)):
            return
        new.parent.mkdir(parents=True, exist_ok=True)
        import shutil
        for suffix in ["", "-wal", "-shm"]:
            src = Path(str(legacy) + suffix)
            dst = Path(str(new) + suffix)
            if src.exists():
                shutil.copy2(src, dst)

    def _ensure_manifest_ready(self) -> None:
        self._migrate_legacy_manifest_if_needed()
        conn = connect(manifest_db_path(self.config))
        try:
            reset_downloading_to_pending(conn)
            conn.commit()
        finally:
            conn.close()

    def update_config(self, **updates: Any) -> RuntimeConfig:
        data = self.config.model_dump()
        data.update({k: v for k, v in updates.items() if v is not None})
        if isinstance(data.get("download_root"), str):
            data["download_root"] = data["download_root"].strip()
        if isinstance(data.get("zoom_user_id"), str):
            data["zoom_user_id"] = data["zoom_user_id"].strip()
        if data.get("delete_action") not in ("trash", "delete"):
            data["delete_action"] = "trash"
        data["concurrency"] = 1
        self.config = save_runtime_config(RuntimeConfig.model_validate(data))
        self._ensure_manifest_ready()
        return self.config

    def list_sessions(self) -> list[dict[str, Any]]:
        root = sessions_root(self.config)
        root.mkdir(parents=True, exist_ok=True)
        sessions: list[dict[str, Any]] = []
        for p in root.iterdir():
            if not p.is_dir():
                continue
            db = p / "manifest.sqlite3"
            if not db.exists():
                continue
            item: dict[str, Any] = {
                "session_id": p.name,
                "manifest_db_path": str(db),
                "modified_at": datetime_from_mtime(db),
                "is_active": p.name == self.config.active_session_id,
            }
            try:
                conn = connect(db)
                try:
                    item["summary"] = summary(conn)
                finally:
                    conn.close()
            except Exception:
                item["summary"] = None
            sessions.append(item)
        sessions.sort(key=lambda x: str(x.get("modified_at") or ""), reverse=True)
        # Ensure active session appears even if no DB yet.
        if not any(s["session_id"] == self.config.active_session_id for s in sessions):
            sessions.insert(0, {
                "session_id": self.config.active_session_id,
                "manifest_db_path": str(manifest_db_path(self.config)),
                "modified_at": None,
                "is_active": True,
                "summary": None,
            })
        return sessions

    def new_session(self) -> dict[str, Any]:
        with self._lock:
            running = self._thread is not None and self._thread.is_alive()
        if running:
            raise RuntimeError("Pause downloads before starting a new session.")
        session_id = "session-" + utc_now().replace(":", "").replace("-", "").replace("T", "_").replace("Z", "Z")
        self.update_config(active_session_id=session_id)
        with self._lock:
            self._last_error = None
            self._scan_status = "idle"
            self._scan_error = None
            self._scan_started_at = None
            self._scan_finished_at = None
        return {"ok": True, "session_id": session_id, "config": self.get_config()}

    def switch_session(self, session_id: str) -> dict[str, Any]:
        session_id = (session_id or "").strip()
        if not session_id:
            raise RuntimeError("session_id is required")
        with self._lock:
            running = self._thread is not None and self._thread.is_alive()
        if running:
            raise RuntimeError("Pause downloads before switching sessions.")
        db = sessions_root(self.config) / session_id / "manifest.sqlite3"
        if not db.exists():
            raise RuntimeError("Session not found")
        self.update_config(active_session_id=session_id)
        with self._lock:
            self._last_error = None
        return {"ok": True, "session_id": session_id, "config": self.get_config()}

    def get_config(self) -> dict[str, Any]:
        root = resolve_download_root(self.config)
        return {
            **self.config.model_dump(),
            "resolved_download_root": str(root) if root else None,
            "manifest_db_path": str(manifest_db_path(self.config)),
            "sessions_root": str(sessions_root(self.config)),
            "zoom_configured": self.oauth.configured(),
            "zoom_user_effective": (self.config.zoom_user_id or self.settings.zoom_host_user_id or "me").strip(),
        }

    def status(self) -> dict[str, Any]:
        with self._lock:
            running = self._thread is not None and self._thread.is_alive()
            current = self._current_file_id
            err = self._last_error
            speed = self._speed_bps
            scan_status = self._scan_status
            scan_error = self._scan_error
            scan_started_at = self._scan_started_at
            scan_finished_at = self._scan_finished_at
        conn = connect(manifest_db_path(self.config))
        try:
            s = summary(conn)
            current_row = get_recording(conn, current) if current else None
        finally:
            conn.close()
        remaining = s.get("remaining_bytes_known") or 0
        eta_seconds = int(remaining / speed) if speed > 0 and remaining > 0 else None
        return {
            "running": running,
            "current_file_id": current,
            "current_file": current_row,
            "last_error": err,
            "speed_bps": speed,
            "eta_seconds": eta_seconds,
            "scan_status": scan_status,
            "scan_error": scan_error,
            "scan_started_at": scan_started_at,
            "scan_finished_at": scan_finished_at,
            "summary": s,
            "config": self.get_config(),
        }

    def list(self, status: str | None = None) -> list[dict[str, Any]]:
        conn = connect(manifest_db_path(self.config))
        try:
            rows = list_recordings(conn, status)
        finally:
            conn.close()
        root = resolve_download_root(self.config)
        for r in rows:
            size = r.get("file_size") or 0
            done = r.get("bytes_downloaded") or 0
            r["progress_percent"] = min(100.0, (done / size) * 100.0) if size else (100.0 if r.get("status") in ("completed", "verified", "deleted_remote") else 0.0)
            local = Path(r["local_path"]) if r.get("local_path") else (root / r["relative_path"] if root and r.get("relative_path") else None)
            r["local_path"] = str(local) if local else None
            r["local_exists"] = bool(local and local.exists())
        return rows

    def scan(self) -> dict[str, Any]:
        cfg = self.get_config()
        if not cfg["zoom_configured"]:
            raise RuntimeError("Zoom credentials are not configured. Set ZOOM_ACCOUNT_ID/CLIENT_ID/CLIENT_SECRET (defaults to POC/Zoom/backend/.env).")
        root = resolve_download_root(self.config)
        if root is None:
            raise RuntimeError("Download location is not set.")
        root.mkdir(parents=True, exist_ok=True)
        user_id = cfg["zoom_user_effective"]
        with self._lock:
            self._scan_status = "scanning"
            self._scan_error = None
            self._scan_started_at = utc_now()
            self._scan_finished_at = None
        try:
            files = self.api.list_all_recordings(user_id)
            conn = connect(manifest_db_path(self.config))
            try:
                for rec in files:
                    rel = _target_relative_path(rec)
                    upsert_recording(conn, {
                        "file_id": rec.file_id,
                        "meeting_id": rec.meeting_id,
                        "meeting_uuid": rec.meeting_uuid,
                        "meeting_topic": rec.meeting_topic,
                        "meeting_start": rec.meeting_start,
                        "recording_type": rec.recording_type,
                        "file_extension": rec.file_extension,
                        "file_size": rec.file_size,
                        "download_url": rec.download_url,
                        "play_url": rec.play_url,
                        "local_path": str(root / rel),
                        "relative_path": rel,
                    })
                conn.commit()
            finally:
                conn.close()
            with self._lock:
                self._scan_status = "idle"
                self._scan_finished_at = utc_now()
            return {"discovered": len(files), "user_id": user_id, "session_id": self.config.active_session_id}
        except Exception as e:
            with self._lock:
                self._scan_status = "error"
                self._scan_error = str(e)
                self._scan_finished_at = utc_now()
            raise

    def start(self) -> None:
        root = resolve_download_root(self.config)
        if root is None:
            raise RuntimeError("Download location is not set.")
        if not root.exists():
            raise RuntimeError(f"Download location does not exist: {root}")
        with self._lock:
            if self._thread and self._thread.is_alive():
                return
            self._stop.clear()
            self._last_error = None
            self._thread = threading.Thread(target=self._run_loop, daemon=True)
            self._thread.start()

    def pause(self) -> None:
        self._stop.set()

    def _run_loop(self) -> None:
        try:
            while not self._stop.is_set():
                conn = connect(manifest_db_path(self.config))
                try:
                    row = conn.execute(
                        "SELECT file_id FROM recordings WHERE status IN ('pending','failed') ORDER BY meeting_start DESC LIMIT 1"
                    ).fetchone()
                finally:
                    conn.close()
                if not row:
                    break
                file_id = row["file_id"]
                try:
                    self._download_one(file_id)
                except Exception as e:
                    conn = connect(manifest_db_path(self.config))
                    try:
                        set_status(conn, file_id, "failed", error=str(e))
                        conn.commit()
                    finally:
                        conn.close()
                    with self._lock:
                        self._last_error = str(e)
        except Exception as e:
            with self._lock:
                self._last_error = f"Worker error: {e}"
        finally:
            with self._lock:
                self._current_file_id = None
                self._speed_bps = 0.0

    def _download_one(self, file_id: str) -> None:
        root = resolve_download_root(self.config)
        if root is None:
            raise RuntimeError("Download location is not set.")
        conn = connect(manifest_db_path(self.config))
        try:
            rec = get_recording(conn, file_id)
        finally:
            conn.close()
        if not rec:
            return
        with self._lock:
            self._current_file_id = file_id
            self._last_error = None
            self._last_progress_sample = None
            self._speed_bps = 0.0

        rel = rec.get("relative_path") or (_safe_name(rec.get("meeting_topic") or "meeting") + "/" + file_id)
        target = root / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        part = target.with_suffix(target.suffix + ".part")

        existing = part.stat().st_size if part.exists() else (target.stat().st_size if target.exists() and not part.exists() else 0)
        if target.exists() and not part.exists():
            size = target.stat().st_size
            conn = connect(manifest_db_path(self.config))
            try:
                set_status(conn, file_id, "completed", error=None, bytes_downloaded=size, local_path=str(target), completed_at=utc_now())
                conn.commit()
            finally:
                conn.close()
            return

        bytes_downloaded = existing
        conn = connect(manifest_db_path(self.config))
        try:
            update_progress(conn, file_id, bytes_downloaded, str(target))
            conn.commit()
        finally:
            conn.close()

        url = self.api.refresh_download_url(rec.get("meeting_id") or "", rec.get("meeting_uuid") or "", file_id) or rec.get("download_url")
        if not url:
            raise RuntimeError("No download URL available for this recording file.")

        token = self.oauth.get_access_token()
        url = _with_access_token(url, token)
        headers = {}
        mode = "ab" if bytes_downloaded > 0 else "wb"
        if bytes_downloaded > 0:
            headers["Range"] = f"bytes={bytes_downloaded}-"

        with httpx.Client(timeout=None, follow_redirects=True) as client:
            with client.stream("GET", url, headers=headers) as resp:
                if resp.status_code in (401, 403):
                    self.oauth.invalidate()
                    token = self.oauth.get_access_token(force_refresh=True)
                    url = self.api.refresh_download_url(rec.get("meeting_id") or "", rec.get("meeting_uuid") or "", file_id) or rec.get("download_url") or url
                    url = _with_access_token(url, token)
                    with client.stream("GET", url, headers=headers) as resp2:
                        self._consume_response(resp2, file_id, part, mode, bytes_downloaded)
                        return
                self._consume_response(resp, file_id, part, mode, bytes_downloaded)

    def _consume_response(self, resp: httpx.Response, file_id: str, part: Path, mode: str, bytes_downloaded: int) -> None:
        if resp.status_code == 416:
            self._finalize(file_id, part, bytes_downloaded=bytes_downloaded)
            return
        if resp.status_code not in (200, 206):
            # If URL expired, try refreshing once.
            if resp.status_code in (403, 404) and bytes_downloaded >= 0:
                conn = connect(manifest_db_path(self.config))
                try:
                    rec = get_recording(conn, file_id)
                finally:
                    conn.close()
                if rec:
                    fresh = self.api.refresh_download_url(rec.get("meeting_id") or "", rec.get("meeting_uuid") or "", file_id)
                    if fresh:
                        token = self.oauth.get_access_token(force_refresh=True)
                        fresh = _with_access_token(fresh, token)
                        headers = {}
                        if bytes_downloaded > 0:
                            headers["Range"] = f"bytes={bytes_downloaded}-"
                        with httpx.Client(timeout=None, follow_redirects=True) as client:
                            with client.stream("GET", fresh, headers=headers) as resp2:
                                if resp2.status_code not in (200, 206, 416):
                                    raise RuntimeError(f"Download failed ({resp2.status_code}): {resp2.text[:300]}")
                                if resp2.status_code == 416:
                                    self._finalize(file_id, part, bytes_downloaded=bytes_downloaded)
                                    return
                                if bytes_downloaded > 0 and resp2.status_code == 200:
                                    mode = "wb"
                                    bytes_downloaded = 0
                                self._write_stream(resp2, file_id, part, mode, bytes_downloaded)
                                return
            raise RuntimeError(f"Download failed ({resp.status_code}): {resp.text[:300]}")
        if bytes_downloaded > 0 and resp.status_code == 200:
            mode = "wb"
            bytes_downloaded = 0
        self._write_stream(resp, file_id, part, mode, bytes_downloaded)

    def _write_stream(self, resp: httpx.Response, file_id: str, part: Path, mode: str, bytes_downloaded: int) -> None:
        part.parent.mkdir(parents=True, exist_ok=True)
        last_db_write = time.time()
        with open(part, mode) as f:
            for chunk in resp.iter_bytes(chunk_size=1024 * 1024):
                if self._stop.is_set():
                    conn = connect(manifest_db_path(self.config))
                    try:
                        set_status(conn, file_id, "pending", error=None, bytes_downloaded=bytes_downloaded, local_path=str(part.with_suffix("")))
                        conn.commit()
                    finally:
                        conn.close()
                    return
                if not chunk:
                    continue
                f.write(chunk)
                bytes_downloaded += len(chunk)
                now = time.time()
                with self._lock:
                    sample = self._last_progress_sample
                    if sample is None:
                        self._last_progress_sample = (now, bytes_downloaded)
                    else:
                        dt = now - sample[0]
                        db = bytes_downloaded - sample[1]
                        if dt >= 1.0:
                            inst = db / dt if dt > 0 else 0.0
                            self._speed_bps = (self._speed_bps * 0.7 + inst * 0.3) if self._speed_bps else inst
                            self._last_progress_sample = (now, bytes_downloaded)
                if now - last_db_write >= 2.0:
                    conn = connect(manifest_db_path(self.config))
                    try:
                        update_progress(conn, file_id, bytes_downloaded, str(part.with_suffix("")))
                        conn.commit()
                    finally:
                        conn.close()
                    last_db_write = now
        self._finalize(file_id, part, bytes_downloaded=bytes_downloaded)

    def _finalize(self, file_id: str, part: Path, bytes_downloaded: int | None = None) -> None:
        target = part.with_suffix("")
        if part.exists():
            part.replace(target)
        size = target.stat().st_size if target.exists() else (bytes_downloaded or 0)
        conn = connect(manifest_db_path(self.config))
        try:
            set_status(conn, file_id, "completed", error=None, bytes_downloaded=size, local_path=str(target), completed_at=utc_now())
            conn.commit()
        finally:
            conn.close()

    def verify(self, file_id: str) -> dict[str, Any]:
        root = resolve_download_root(self.config)
        conn = connect(manifest_db_path(self.config))
        try:
            rec = get_recording(conn, file_id)
            if not rec:
                raise RuntimeError("Recording not found")
            path = Path(rec["local_path"]) if rec.get("local_path") else (root / rec["relative_path"] if root and rec.get("relative_path") else None)
            if not path or not path.exists():
                raise RuntimeError("Local file does not exist")
            size = path.stat().st_size
            expected = rec.get("file_size")
            ok = expected is None or int(expected) == size
            reason = None if ok else f"Size mismatch: expected {expected}, got {size}"
            if ok:
                set_status(conn, file_id, "verified", error=None, bytes_downloaded=size, local_path=str(path), verified_at=utc_now())
            else:
                set_status(conn, file_id, "failed", error=reason, bytes_downloaded=size, local_path=str(path))
            conn.commit()
            return {"ok": ok, "size": size, "expected": expected, "reason": reason, "path": str(path)}
        finally:
            conn.close()

    def delete_remote(self, file_id: str) -> dict[str, Any]:
        conn = connect(manifest_db_path(self.config))
        try:
            rec = get_recording(conn, file_id)
        finally:
            conn.close()
        if not rec:
            raise RuntimeError("Recording not found")
        if rec.get("status") != "verified":
            raise RuntimeError("Only verified recordings can be deleted from Zoom.")
        action = self.config.delete_action or "trash"
        result = self.api.delete_recording_file(rec.get("meeting_id") or "", rec.get("meeting_uuid") or "", file_id, action=action)
        conn = connect(manifest_db_path(self.config))
        try:
            note = result.get("note") if isinstance(result, dict) else None
            set_status(conn, file_id, "deleted_remote", error=note, remote_deleted_at=utc_now())
            conn.commit()
        finally:
            conn.close()
        return {"ok": True, "action": action, **(result if isinstance(result, dict) else {})}

    def verify_all_completed(self) -> dict[str, Any]:
        conn = connect(manifest_db_path(self.config))
        try:
            rows = conn.execute("SELECT file_id FROM recordings WHERE status='completed' ORDER BY meeting_start DESC").fetchall()
            ids = [r["file_id"] for r in rows]
        finally:
            conn.close()
        verified = 0
        failed = 0
        errors: list[dict[str, str]] = []
        for file_id in ids:
            try:
                result = self.verify(file_id)
                if result.get("ok"):
                    verified += 1
                else:
                    failed += 1
                    errors.append({"file_id": file_id, "error": str(result.get("reason") or "Verification failed")})
            except Exception as e:
                failed += 1
                errors.append({"file_id": file_id, "error": str(e)})
        return {"checked": len(ids), "verified": verified, "failed": failed, "errors": errors[:20]}

    def delete_all_verified(self) -> dict[str, Any]:
        conn = connect(manifest_db_path(self.config))
        try:
            rows = conn.execute("SELECT file_id FROM recordings WHERE status='verified' ORDER BY meeting_start DESC").fetchall()
            ids = [r["file_id"] for r in rows]
        finally:
            conn.close()
        deleted = 0
        failed = 0
        errors: list[dict[str, str]] = []
        for file_id in ids:
            try:
                self.delete_remote(file_id)
                deleted += 1
            except Exception as e:
                failed += 1
                errors.append({"file_id": file_id, "error": str(e)})
        return {"checked": len(ids), "deleted": deleted, "failed": failed, "errors": errors[:20], "action": self.config.delete_action or "trash"}
