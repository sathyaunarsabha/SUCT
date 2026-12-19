from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from pydantic import BaseModel
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
CONFIG_PATH = DATA_DIR / "config.json"
# Reuse the existing Zoom POC credentials by default.
EXISTING_ZOOM_ENV = BASE_DIR.parent.parent / "backend" / ".env"


class RuntimeConfig(BaseModel):
    download_root: str = ""
    zoom_user_id: str = ""  # empty => use ZOOM_HOST_USER_ID / "me"
    delete_action: str = "trash"  # trash | delete
    concurrency: int = 1
    active_session_id: str = "default"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(EXISTING_ZOOM_ENV, BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_name: str = "Zoom Recording Downloader"
    zoom_account_id: str = ""
    zoom_client_id: str = ""
    zoom_client_secret: str = ""
    zoom_host_user_id: str = "me"
    zoom_api_base_url: str = "https://api.zoom.us/v2"
    zoom_oauth_url: str = "https://zoom.us/oauth/token"
    request_timeout_seconds: float = 60.0


def load_runtime_config() -> RuntimeConfig:
    if CONFIG_PATH.exists():
        try:
            return RuntimeConfig.model_validate_json(CONFIG_PATH.read_text(encoding="utf-8"))
        except Exception:
            return RuntimeConfig()
    return RuntimeConfig()


def save_runtime_config(config: RuntimeConfig) -> RuntimeConfig:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    CONFIG_PATH.write_text(config.model_dump_json(indent=2), encoding="utf-8")
    return config


def resolve_download_root(config: RuntimeConfig) -> Path | None:
    value = (config.download_root or "").strip()
    if not value:
        return None
    return Path(value).expanduser()


def sessions_root(config: RuntimeConfig) -> Path:
    root = resolve_download_root(config)
    base = DATA_DIR if root is None else (root / ".zoom_downloader")
    return base / "sessions"


def manifest_db_path(config: RuntimeConfig) -> Path:
    session_id = (config.active_session_id or "default").strip() or "default"
    return sessions_root(config) / session_id / "manifest.sqlite3"
