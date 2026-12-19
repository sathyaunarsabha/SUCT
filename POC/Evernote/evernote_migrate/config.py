from __future__ import annotations

import json
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent


class Config:
    """Thin wrapper around config.json with path resolution helpers."""

    def __init__(self, data: dict[str, Any], base_dir: Path = ROOT) -> None:
        self.data = data
        self.base_dir = base_dir

    @classmethod
    def load(cls, path: Path | None = None) -> "Config":
        path = path or ROOT / "config.json"
        with path.open("r", encoding="utf-8") as handle:
            data = json.load(handle)
        return cls(data, path.resolve().parent)

    def get(self, key: str, default: Any = None) -> Any:
        return self.data.get(key, default)

    def path(self, key: str) -> Path:
        value = self.data[key]
        path = Path(value)
        return path if path.is_absolute() else (self.base_dir / path)

    def ensure_workspace(self) -> None:
        self.path("workspacePath").mkdir(parents=True, exist_ok=True)
