import os
import tempfile

import httpx
import pytest

# app.main builds a module-level app on import; point it at a throwaway database.
os.environ.setdefault("DONATION_DATABASE_URL", f"sqlite:///{tempfile.mkdtemp()}/import.db")
# Never talk to the real WhatsApp service from a test (it may be in live mode).
os.environ["DONATION_WHATSAPP_API_URL"] = "http://whatsapp-service.invalid"
os.environ["DONATION_WHATSAPP_API_KEY"] = "test-key"


@pytest.fixture(autouse=True)
def no_real_network(monkeypatch):
    """Any real HTTP call from a test fails loudly. Fakes (httpx.MockTransport) still work."""
    def refuse(self, request):
        raise RuntimeError(f"a test tried to call the real network: {request.url}")
    monkeypatch.setattr(httpx.HTTPTransport, "handle_request", refuse)
