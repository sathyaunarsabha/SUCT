"""Settings for the WhatsApp service, read from environment variables or a .env file.

Every variable starts with WA_ (for example WA_MODE=live). See .env.example.
"""

from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="WA_", extra="ignore")

    # dry_run: nothing is sent to Meta; the message is logged and marked "dry_run".
    # live: messages go to the WhatsApp Cloud API.
    mode: Literal["dry_run", "live"] = "dry_run"

    # WhatsApp Cloud API (Meta). Found in the Meta developer app → WhatsApp → API Setup.
    graph_api_version: str = "v25.0"
    phone_number_id: str = ""
    access_token: str = ""
    # App secret (App settings → Basic). Used to check that webhook calls really come from Meta.
    app_secret: str = ""
    # Any random string; you type the same value in the Meta webhook settings.
    webhook_verify_token: str = ""

    # Who may call this service: "source:key,source:key". The source name is stored with each
    # message. The source "admin" can read every message; other sources only see their own.
    api_keys: str = ""

    database_url: str = "sqlite:///./whatsapp.db"
    default_country_code: str = "91"
    events_file: str = "events.json"
    max_attempts: int = 3
    retry_base_seconds: float = 1.0

    def key_to_source(self) -> dict[str, str]:
        mapping: dict[str, str] = {}
        for pair in self.api_keys.split(","):
            pair = pair.strip()
            if not pair:
                continue
            source, _, key = pair.partition(":")
            if source and key:
                mapping[key.strip()] = source.strip()
        return mapping


@lru_cache
def get_settings() -> Settings:
    return Settings()
