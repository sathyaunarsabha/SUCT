from __future__ import annotations

import os
import shutil
import string
from pathlib import Path

from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from .downloader import DownloadManager

app = FastAPI(title="Zoom Recording Downloader")
manager = DownloadManager()
STATIC_DIR = Path(__file__).resolve().parent / "static"


class ConfigUpdate(BaseModel):
    download_root: str | None = None
    zoom_user_id: str | None = None
    delete_action: str | None = None


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/drives")
def drives():
    items = []
    for letter in string.ascii_uppercase:
        root = f"{letter}:\\"
        if not os.path.exists(root):
            continue
        item = {"path": root, "letter": letter}
        try:
            usage = shutil.disk_usage(root)
            item["total_bytes"] = usage.total
            item["free_bytes"] = usage.free
            item["used_bytes"] = usage.used
        except Exception as e:
            item["error"] = str(e)
        # label common removable/external hint: non-C drives
        item["is_system_drive"] = letter.upper() == "C"
        items.append(item)
    return {"drives": items}


@app.get("/api/config")
def get_config():
    return manager.get_config()


@app.post("/api/config")
def update_config(payload: ConfigUpdate):
    cfg = manager.update_config(**payload.model_dump(exclude_none=True))
    return manager.get_config()


@app.get("/api/sessions")
def get_sessions():
    return {"items": manager.list_sessions(), "active_session_id": manager.get_config().get("active_session_id")}


@app.post("/api/sessions/new")
def new_session():
    try:
        return manager.new_session()
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/api/sessions/switch")
def switch_session(payload: dict):
    try:
        return manager.switch_session(str(payload.get('session_id') or ''))
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.get("/api/status")
def get_status():
    return manager.status()


@app.get("/api/recordings")
def get_recordings(status: str | None = Query(default=None)):
    return {"items": manager.list(status=status)}


@app.post("/api/scan")
def scan():
    try:
        return manager.scan()
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/api/download/start")
def start_download():
    try:
        before = manager.status()
        by = ((before.get("summary") or {}).get("by_status") or {})
        pending = 0
        for k in ("pending", "failed"):
            pending += int((by.get(k) or {}).get("count") or 0)
        if pending == 0:
            return {"ok": True, "message": "No pending/failed recordings to download. Click Scan Zoom recordings first (or check filter/status)."}
        manager.start()
        return {"ok": True, "message": f"Download worker started. Pending/failed files: {pending}."}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/api/download/pause")
def pause_download():
    manager.pause()
    return {"ok": True, "message": "Pause requested. Current file will stop safely."}


@app.post("/api/recordings/{file_id}/verify")
def verify_recording(file_id: str):
    try:
        return manager.verify(file_id)
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/api/recordings/{file_id}/delete-remote")
def delete_remote_recording(file_id: str):
    try:
        return manager.delete_remote(file_id)
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/api/recordings/verify-all")
def verify_all_recordings():
    try:
        return manager.verify_all_completed()
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/api/recordings/delete-all-verified")
def delete_all_verified_recordings():
    try:
        return manager.delete_all_verified()
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.get("/")
def index():
    index_path = STATIC_DIR / "index.html"
    if not index_path.exists():
        raise HTTPException(status_code=404, detail="UI not built/found")
    return FileResponse(index_path)


if STATIC_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")
