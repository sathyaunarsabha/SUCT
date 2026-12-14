"""Settings for the donation backend (env vars starting with DONATION_, or a .env file)."""

from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict

MOCK_MERCHANT_ID = "MOCK000001"
MOCK_ENCRYPTION_KEY = "MockKey123456789"  # 16 chars, only for the mock bank page


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="DONATION_", extra="ignore")

    database_url: str = "sqlite:///./donations.db"
    # Where this backend is reachable from the donor's browser. ICICI posts the result back to
    # {public_base_url}/api/payments/icici/return.
    public_base_url: str = "http://localhost:8000"
    # The React app. After payment the donor is sent to {frontend_url}/donation/result.
    frontend_url: str = "http://localhost:5173"
    # Needed for /api/admin/*. Empty = admin endpoints disabled.
    admin_token: str = ""

    # ICICI Eazypay. "mock" uses a fake bank page inside this backend (no real money).
    # "live" uses eazypay.icicibank.com and needs the Trust's real merchant id and key. Per the
    # Trust's repo rules, real Eazypay keys never go in a local .env; test live mode on their
    # staging server (testdonate.suct.in) only.
    icici_mode: Literal["mock", "live"] = "mock"
    icici_merchant_id: str = MOCK_MERCHANT_ID
    icici_encryption_key: str = MOCK_ENCRYPTION_KEY
    icici_sub_merchant_id: str = "0"
    icici_live_pay_url: str = "https://eazypay.icicibank.com/EazyPG?"
    icici_live_verify_url: str = "https://eazypay.icicibank.com/EazyPGVerify?"
    # Values the current PHP integration sends (paymentgateway/Eazypay.php, index.php).
    trust_pan_80g: str = "AAUTS3270J"
    trust_email: str = "info@sathyaunarsabha.org"

    # Zoom class: fixed yearly fee in rupees. The server always sets it; the browser can't.
    zoom_fee: int = 1200

    # The WhatsApp service.
    whatsapp_api_url: str = "http://localhost:8001"
    whatsapp_api_key: str = ""

    @property
    def return_url(self) -> str:
        return f"{self.public_base_url}/api/payments/icici/return"

    @property
    def pay_url(self) -> str:
        if self.icici_mode == "mock":
            return f"{self.public_base_url}/mock-icici/EazyPG?"
        return self.icici_live_pay_url

    @property
    def verify_url(self) -> str:
        if self.icici_mode == "mock":
            return f"{self.public_base_url}/mock-icici/EazyPGVerify?"
        return self.icici_live_verify_url


@lru_cache
def get_settings() -> Settings:
    return Settings()
