from __future__ import annotations

import json
import os
import tempfile
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


def utcnow() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


class JsonStore:
    """Atomically persist JSON so a power-off cannot leave a half-written file."""

    def __init__(self, path: Path) -> None:
        self.path = path

    def load(self, default: Any | None = None) -> Any:
        if not self.path.exists():
            return default
        try:
            with self.path.open("r", encoding="utf-8") as handle:
                return json.load(handle)
        except (json.JSONDecodeError, OSError):
            return default

    def save(self, data: Any) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        fd, tmp_name = tempfile.mkstemp(prefix=self.path.name + ".", dir=self.path.parent)
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as handle:
                json.dump(data, handle, indent=2, ensure_ascii=False)
                handle.flush()
                os.fsync(handle.fileno())
            os.replace(tmp_name, self.path)
        finally:
            if os.path.exists(tmp_name):
                os.unlink(tmp_name)


def new_state(source: str, manifest_signature: str) -> dict[str, Any]:
    return {
        "version": 1,
        "run_id": uuid.uuid4().hex[:12],
        "source": source,
        "manifest_signature": manifest_signature,
        "started_at": utcnow(),
        "updated_at": utcnow(),
        "pilot": False,
        "notes": {},
        "resources": {},
        "tag_registry": {},
        "counters": {"fetched": 0, "done": 0, "failed": 0, "skipped": 0, "resources": 0},
        "last_note_guid": None,
    }


def merge_manifest_notes(state: dict[str, Any], manifest: dict[str, Any]) -> dict[str, Any]:
    """Add newly discovered notes without discarding completed work."""
    existing: dict[str, Any] = state.get("notes", {})
    for guid, note in manifest.get("notes", {}).items():
        if guid not in existing:
            existing[guid] = {
                "title": note.get("title", ""),
                "notebook": note.get("notebook", ""),
                "stack": note.get("stack", ""),
                "status": "pending",
                "fetched": False,
                "attempts": 0,
                "path": None,
                "size": None,
                "error": None,
            }
        else:
            # Keep completion state, refresh descriptive fields.
            existing[guid].update(
                title=note.get("title", existing[guid].get("title", "")),
                notebook=note.get("notebook", existing[guid].get("notebook", "")),
                stack=note.get("stack", existing[guid].get("stack", "")),
            )
    state["notes"] = existing
    state["updated_at"] = utcnow()
    return state
