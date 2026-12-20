import json
import os
import threading
import time
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from .backups import backup_catalog, backup_obsidian, list_backups
from .config import load_config, resolve_path, save_config
from .db import connect, init_db, query_one
from .disk import check_disk, create_signature_file
from .import_excel import parse_excel
from .web import DASHBOARD_HTML

MEDIA_EXTS = {".mp3", ".wav", ".m4a", ".aac", ".flac", ".ogg", ".opus", ".wma", ".mp4", ".mkv", ".webm", ".mov", ".avi", ".dvf", ".msv"}


def _json(handler: BaseHTTPRequestHandler, status: int, payload: Any) -> None:
    data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json; charset=utf-8")
    handler.send_header("Content-Length", str(len(data)))
    handler.end_headers()
    handler.wfile.write(data)


def _read_json(handler: BaseHTTPRequestHandler) -> dict[str, Any]:
    length = int(handler.headers.get("Content-Length", "0") or "0")
    raw = handler.rfile.read(length) if length > 0 else b"{}"
    if not raw:
        return {}
    data = json.loads(raw.decode("utf-8"))
    return data if isinstance(data, dict) else {}


def _catalog_counts(base_dir: Path, config: dict[str, Any]) -> dict[str, int]:
    db_path = resolve_path(base_dir, config["catalog"]["db_path"])
    conn = connect(db_path)
    try:
        def count(sql: str) -> int:
            row = query_one(conn, sql)
            return int(list(row.values())[0]) if row else 0
        return {
            "files": count("SELECT COUNT(*) FROM files"),
            "import_rows": count("SELECT COUNT(*) FROM import_rows"),
            "backups": count("SELECT COUNT(*) FROM backups"),
        }
    finally:
        conn.close()


def _safe_scan_preview(root: Path, limit: int = 5000) -> dict[str, Any]:
    if not root.exists():
        return {"ok": False, "error": f"Root not found: {root}", "root": str(root)}
    counts: dict[str, int] = {}
    total = 0
    total_bytes = 0
    sample = []
    errors = []
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames.sort(key=str.lower)
        filenames.sort(key=str.lower)
        for name in filenames:
            p = Path(dirpath) / name
            ext = p.suffix.lower()
            if ext not in MEDIA_EXTS:
                continue
            total += 1
            counts[ext] = counts.get(ext, 0) + 1
            try:
                st = p.stat()
                total_bytes += st.st_size
                if len(sample) < 25:
                    sample.append({
                        "relative_path": str(p.relative_to(root)),
                        "size_bytes": st.st_size,
                        "ext": ext,
                    })
            except Exception as e:
                errors.append({"path": str(p), "error": str(e)})
                if len(errors) > 50:
                    errors = errors[:50]
            if total >= limit:
                return {
                    "ok": True,
                    "root": str(root),
                    "partial": True,
                    "limit": limit,
                    "media_files_seen": total,
                    "total_bytes_seen": total_bytes,
                    "extension_counts": dict(sorted(counts.items())),
                    "sample": sample,
                    "errors": errors,
                    "note": "Preview limited for responsiveness. Full scan/apply workflow will be added in Phase 2.",
                }
    return {
        "ok": True,
        "root": str(root),
        "partial": False,
        "media_files_seen": total,
        "total_bytes_seen": total_bytes,
        "extension_counts": dict(sorted(counts.items())),
        "sample": sample,
        "errors": errors,
        "note": "Read-only preview. No catalog/media changes applied.",
    }


class CatalogHandler(BaseHTTPRequestHandler):
    server_version = "AudioCatalog/0.1"

    @property
    def base_dir(self) -> Path:
        return self.server.base_dir  # type: ignore[attr-defined]

    def _config(self) -> dict[str, Any]:
        return load_config(self.base_dir)

    def log_message(self, format: str, *args: Any) -> None:
        # quiet console; keep basic line
        print(f"[{self.log_date_time_string()}] {self.address_string()} {format % args}")

    def do_GET(self) -> None:  # noqa: N802
        parsed = urlparse(self.path)
        path = parsed.path
        try:
            if path == "/" or path == "/index.html":
                data = DASHBOARD_HTML.encode("utf-8")
                self.send_response(HTTPStatus.OK)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)
                return

            if path == "/api/overview":
                config = self._config()
                db_path = resolve_path(self.base_dir, config["catalog"]["db_path"])
                excel_path = resolve_path(self.base_dir, config["import_sources"]["excel_path"])
                disk = check_disk(config)
                payload = {
                    "ok": True,
                    "config": config,
                    "config_path": config["_config_path"],
                    "db_path": str(db_path),
                    "db_exists": db_path.exists(),
                    "excel_path": str(excel_path),
                    "excel_exists": excel_path.exists(),
                    "catalog_backup_dir": str(resolve_path(self.base_dir, config["catalog"]["backup_dir"])),
                    "obsidian_exists": Path(config["obsidian"]["vault_path"]).exists(),
                    "counts": _catalog_counts(self.base_dir, config),
                    "disk": disk,
                    "safety": config["safety"],
                    "backups": config["backups"],
                }
                _json(self, 200, payload)
                return

            if path == "/api/config":
                config = self._config()
                _json(self, 200, {"ok": True, "config": config})
                return

            if path == "/api/backups":
                config = self._config()
                _json(self, 200, {"ok": True, "items": list_backups(self.base_dir, config)})
                return

            if path == "/api/catalog/stats":
                config = self._config()
                conn = connect(resolve_path(self.base_dir, config["catalog"]["db_path"]))
                try:
                    rows = conn.execute("SELECT dimension, value, COUNT(*) as count FROM file_status GROUP BY dimension, value ORDER BY dimension, count DESC").fetchall()
                    by_status = [dict(r) for r in rows]
                finally:
                    conn.close()
                _json(self, 200, {"ok": True, "counts": _catalog_counts(self.base_dir, config), "status_breakdown": by_status, "note": "Phase 1: catalog will be populated by scan/import apply in later phases."})
                return

            if path == "/api/import/excel/preview":
                config = self._config()
                excel_path = resolve_path(self.base_dir, config["import_sources"]["excel_path"])
                result = parse_excel(excel_path)
                _json(self, 200, result)
                return

            _json(self, 404, {"ok": False, "error": "Not found"})
        except Exception as e:
            _json(self, 500, {"ok": False, "error": str(e)})

    def do_POST(self) -> None:  # noqa: N802
        parsed = urlparse(self.path)
        path = parsed.path
        try:
            if path == "/api/config":
                config = _read_json(self)
                # Basic safety guard: do not allow signature folder inside media root.
                media_root = str(Path(config.get("disk", {}).get("hdd_root", "")).resolve()) if config.get("disk", {}).get("hdd_root") else ""
                sig_folder = str(Path(config.get("disk", {}).get("signature_folder", "")).resolve()) if config.get("disk", {}).get("signature_folder") else ""
                if media_root and sig_folder and sig_folder.lower().startswith(media_root.lower().rstrip("\\") + "\\"):
                    _json(self, 400, {"ok": False, "error": "Signature folder must not be inside HDD media root (Ganesh anna)."})
                    return
                saved = save_config(self.base_dir, config)
                _json(self, 200, {"ok": True, "path": str(saved)})
                return

            if path == "/api/backups/catalog":
                config = self._config()
                result = backup_catalog(self.base_dir, config, reason="manual-dashboard")
                _json(self, 200, result)
                return

            if path == "/api/backups/obsidian":
                config = self._config()
                result = backup_obsidian(self.base_dir, config, reason="manual-dashboard")
                _json(self, 200, result)
                return

            if path == "/api/signature/create":
                config = self._config()
                result = create_signature_file(config)
                _json(self, 200 if result.get("ok") else 400, result)
                return

            if path == "/api/scan/preview":
                config = self._config()
                root = Path(config["disk"].get("hdd_root") or "")
                result = _safe_scan_preview(root)
                _json(self, 200, result)
                return

            _json(self, 404, {"ok": False, "error": "Not found"})
        except Exception as e:
            _json(self, 500, {"ok": False, "error": str(e)})


def run_server(base_dir: Path, host: str = "127.0.0.1", port: int = 8765) -> None:
    config = load_config(base_dir)
    db_path = resolve_path(base_dir, config["catalog"]["db_path"])
    init_db(db_path)

    server = ThreadingHTTPServer((host, port), CatalogHandler)
    server.base_dir = base_dir  # type: ignore[attr-defined]

    stop_event = threading.Event()

    def auto_backup_loop() -> None:
        while not stop_event.is_set():
            cfg = load_config(base_dir)
            enabled = bool(cfg["backups"].get("catalog_auto_enabled", True))
            minutes = max(1, int(cfg["backups"].get("catalog_interval_minutes", 30)))
            # sleep in short steps so shutdown is responsive
            for _ in range(minutes * 60):
                if stop_event.is_set():
                    return
                time.sleep(1)
            if stop_event.is_set():
                return
            cfg = load_config(base_dir)
            if bool(cfg["backups"].get("catalog_auto_enabled", True)):
                try:
                    backup_catalog(base_dir, cfg, reason="auto-interval")
                    print("[auto-backup] catalog backup created")
                except Exception as e:
                    print(f"[auto-backup] failed: {e}")

    t = threading.Thread(target=auto_backup_loop, daemon=True)
    t.start()

    print(f"Audio Catalog Dashboard running at http://{host}:{port}")
    print(f"Base dir: {base_dir}")
    print("Press Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        stop_event.set()
        server.server_close()
        print("Server stopped.")
