from __future__ import annotations

import hashlib
import os
import re
import tempfile
from pathlib import Path
from typing import Any

INVALID_WINDOWS = re.compile(r'[<>:"/\\|?*\x00-\x1f]')
RESERVED_NAMES = {
    "CON", "PRN", "AUX", "NUL",
    *(f"COM{i}" for i in range(1, 10)),
    *(f"LPT{i}" for i in range(1, 10)),
}


def sanitize_component(name: Any, max_length: int = 100) -> str:
    value = INVALID_WINDOWS.sub("-", str(name)).strip()
    value = value.rstrip(". ")
    if not value:
        value = "untitled"
    if value.upper() in RESERVED_NAMES:
        value = "_" + value
    return value[:max_length].rstrip("- .") or "untitled"


class VaultWriter:
    """Writes notes and resources directly into the Obsidian vault."""

    def __init__(self, config: Any, dry_run: bool = False) -> None:
        self.root = config.path("vaultPath")
        self.resources_dir = str(config.get("resourcesDir", "_resources"))
        self.dry_run = dry_run

    def resource_path(self, filename: str) -> Path:
        return Path(self.resources_dir) / sanitize_component(filename, 180)

    @staticmethod
    def _path_parts(value: str | None, fallback: str) -> list[str]:
        if not value:
            return [sanitize_component(fallback, 60)]
        # Evernote encodes nested stacks/notebooks with backslashes.
        return [
            sanitize_component(part, 60)
            for part in re.split(r"[\\/]+", str(value))
            if part.strip()
        ] or [sanitize_component(fallback, 60)]

    def note_path(self, stack: str | None, notebook: str | None, title: str) -> Path:
        parts: list[str] = []
        if stack:
            parts.extend(self._path_parts(stack, "Inbox"))
        parts.extend(self._path_parts(notebook, "Inbox"))
        parts.append(sanitize_component(title) + ".md")
        return Path(*parts)

    def write_note(self, relative_path: Path, content: str) -> dict[str, Any]:
        data = content.encode("utf-8")
        info = {
            "path": relative_path.as_posix(),
            "size": len(data),
            "sha256": hashlib.sha256(data).hexdigest(),
            "written": not self.dry_run,
        }
        if not self.dry_run:
            self._atomic_write(self.root / relative_path, data)
        return info

    def write_resource(self, filename: str, data: bytes) -> dict[str, Any]:
        relative = self.resource_path(filename)
        info = {
            "path": relative.as_posix(),
            "size": len(data),
            "sha256": hashlib.sha256(data).hexdigest(),
            "written": not self.dry_run,
        }
        if not self.dry_run:
            self._atomic_write(self.root / relative, data)
        return info

    @staticmethod
    def _atomic_write(target: Path, data: bytes) -> None:
        target.parent.mkdir(parents=True, exist_ok=True)
        fd, tmp_name = tempfile.mkstemp(prefix=target.name + ".", dir=target.parent)
        try:
            with os.fdopen(fd, "wb") as handle:
                handle.write(data)
                handle.flush()
                os.fsync(handle.fileno())
            os.replace(tmp_name, target)
        finally:
            if os.path.exists(tmp_name):
                os.unlink(tmp_name)
