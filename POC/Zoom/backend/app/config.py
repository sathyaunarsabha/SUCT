from __future__ import annotations

from functools import lru_cache
from pathlib import Path

import yaml
from pydantic import BaseModel, Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"


class MeetingDefaults(BaseModel):
    timezone: str = "Asia/Kolkata"
    duration_minutes: int = 120
    waiting_room: bool = False
    join_before_host: bool = False
    require_passcode: bool = True
    passcode: str | None = None
    approval_type: int = 1
    registration_type: int = 1
    send_registration_emails: bool = False
    allow_multiple_devices: bool = False


class AliasEmailConfig(BaseModel):
    template: str = "user-{user_id}@{domain}"
    always_use_alias: bool = False


class AppConfig(BaseModel):
    meeting_defaults: MeetingDefaults = Field(default_factory=MeetingDefaults)
    alias_email: AliasEmailConfig = Field(default_factory=AliasEmailConfig)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_name: str = "Zoom Integrator POC"
    app_version: str = "0.1.0"
    database_url: str = f"sqlite:///{(DATA_DIR / 'zoom_poc.sqlite3').as_posix()}"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    log_level: str = "INFO"
    request_timeout_seconds: float = 30.0

    zoom_mock: bool = True
    zoom_account_id: str = ""
    zoom_client_id: str = ""
    zoom_client_secret: str = ""
    zoom_host_user_id: str = ""
    zoom_api_base_url: str = "https://api.zoom.us/v2"
    zoom_oauth_url: str = "https://zoom.us/oauth/token"
    alias_email_domain: str = "alias.example.com"
    seed_sample_users: bool = True

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()


@lru_cache(maxsize=1)
def get_app_config() -> AppConfig:
    config_path = BASE_DIR / "config.yaml"
    if not config_path.exists():
        return AppConfig()
    raw = yaml.safe_load(config_path.read_text(encoding="utf-8")) or {}
    return AppConfig.model_validate(raw)
