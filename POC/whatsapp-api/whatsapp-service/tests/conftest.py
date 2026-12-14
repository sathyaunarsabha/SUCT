import os
import tempfile
from pathlib import Path

import httpx
import pytest

# app.main builds a module-level app on import; point it at a throwaway database.
os.environ.setdefault("WA_DATABASE_URL", f"sqlite:///{tempfile.mkdtemp()}/import.db")
os.environ.setdefault("WA_EVENTS_FILE", str(Path(__file__).resolve().parents[1] / "events.json"))

# Tests must never use the real .env: it may be in live mode with a real Meta token, and then a
# "dry run" test really sends a WhatsApp message (this happened once, on 14 Dec 2026). Settings
# reads environment variables before .env, so pin the risky ones here.
os.environ["WA_MODE"] = "dry_run"
os.environ["WA_ACCESS_TOKEN"] = "test-token-not-real"
os.environ["WA_PHONE_NUMBER_ID"] = "test-phone-number-id"


@pytest.fixture(autouse=True)
def no_real_network(monkeypatch):
    """Any real HTTP call from a test fails loudly. Fakes (httpx.MockTransport) still work."""
    def refuse(self, request):
        raise RuntimeError(f"a test tried to call the real network: {request.url}")
    monkeypatch.setattr(httpx.HTTPTransport, "handle_request", refuse)
