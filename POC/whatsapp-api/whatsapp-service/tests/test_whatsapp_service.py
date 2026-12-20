import hashlib
import hmac
import json
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.phone import InvalidPhone, normalize_phone
from app.sender import send_message

EVENTS = str(Path(__file__).resolve().parents[1] / "events.json")
KEYS = "donations:don-key,rooms:rooms-key,admin:admin-key"
DON = {"X-API-Key": "don-key"}
ADMIN = {"X-API-Key": "admin-key"}

RECEIPT = {
    "event": "donation.receipt",
    "to": "98765 43210",
    "data": {"donor_name": "Arul", "amount": "1,500", "reference_no": "SUCT1", "paid_on": "12 Dec 2026"},
    "idempotency_key": "SUCT1",
    "opted_in": True,
}


def make_client(tmp_path, **overrides) -> TestClient:
    settings = Settings(database_url=f"sqlite:///{tmp_path}/wa.db", api_keys=KEYS,
                        events_file=EVENTS, retry_base_seconds=0, **overrides)
    return TestClient(create_app(settings))


# ---------------------------------------------------------------- phone numbers
@pytest.mark.parametrize("raw,expected", [
    ("9876543210", "919876543210"),
    ("+91 98765 43210", "919876543210"),
    ("0091-98765-43210", "919876543210"),
    ("098765 43210", "919876543210"),
    ("919876543210", "919876543210"),
])
def test_normalize_phone(raw, expected):
    assert normalize_phone(raw) == expected


@pytest.mark.parametrize("raw", ["12345", "5876543210", "98765abc10", ""])
def test_normalize_phone_rejects(raw):
    with pytest.raises(InvalidPhone):
        normalize_phone(raw)


# ---------------------------------------------------------------------- notify
def test_notify_requires_key(tmp_path):
    c = make_client(tmp_path)
    assert c.post("/v1/notify", json=RECEIPT).status_code == 401
    assert c.post("/v1/notify", json=RECEIPT, headers={"X-API-Key": "wrong"}).status_code == 401


def test_notify_dry_run_builds_template_and_is_idempotent(tmp_path):
    c = make_client(tmp_path)
    r = c.post("/v1/notify", json=RECEIPT, headers=DON)
    assert r.status_code == 202, r.text
    msg_id = r.json()["id"]
    assert r.json()["duplicate"] is False

    msg = c.get(f"/v1/messages/{msg_id}", headers=DON).json()
    assert msg["status"] == "dry_run"
    assert msg["to"] == "919876543210"
    assert msg["template"] == "donation_receipt"

    # Same idempotency key again: nothing new is sent.
    r2 = c.post("/v1/notify", json=RECEIPT, headers=DON)
    assert r2.json() == {"id": msg_id, "status": "dry_run", "duplicate": True}
    assert len(c.get("/v1/messages", headers=DON).json()) == 1


def test_notify_validation(tmp_path):
    c = make_client(tmp_path)
    bad_event = {**RECEIPT, "event": "nope"}
    assert c.post("/v1/notify", json=bad_event, headers=DON).status_code == 422
    no_consent = {**RECEIPT, "opted_in": False}
    assert "opted in" in c.post("/v1/notify", json=no_consent, headers=DON).json()["detail"]
    missing = {**RECEIPT, "data": {"donor_name": "Arul"}}
    assert "amount" in c.post("/v1/notify", json=missing, headers=DON).json()["detail"]
    bad_phone = {**RECEIPT, "to": "12345"}
    assert c.post("/v1/notify", json=bad_phone, headers=DON).status_code == 422


def test_sources_only_see_their_own_messages(tmp_path):
    c = make_client(tmp_path)
    msg_id = c.post("/v1/notify", json=RECEIPT, headers=DON).json()["id"]
    rooms = {"X-API-Key": "rooms-key"}
    assert c.get(f"/v1/messages/{msg_id}", headers=rooms).status_code == 404
    assert c.get("/v1/messages", headers=rooms).json() == []
    assert len(c.get("/v1/messages", headers=ADMIN).json()) == 1


# ------------------------------------------------------------- live sending
def test_live_payload_sent_to_meta(tmp_path):
    seen = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen["url"] = str(request.url)
        seen["auth"] = request.headers["Authorization"]
        seen["body"] = json.loads(request.content)
        return httpx.Response(200, json={"messages": [{"id": "wamid.TEST123"}]})

    settings = Settings(database_url=f"sqlite:///{tmp_path}/wa.db", api_keys=KEYS, events_file=EVENTS,
                        mode="live", phone_number_id="PNID", access_token="TOKEN", app_secret="s",
                        retry_base_seconds=0)
    app = create_app(settings)
    c = TestClient(app)
    # Stop the background task from really calling Meta; we call send_message ourselves.
    import app.main as main_mod
    original = main_mod.send_message
    main_mod.send_message = lambda *a, **k: None
    try:
        msg_id = c.post("/v1/notify", json=RECEIPT, headers=DON).json()["id"]
    finally:
        main_mod.send_message = original

    send_message(msg_id, settings, app.state.session_factory,
                 client=httpx.Client(transport=httpx.MockTransport(handler)))

    assert seen["url"] == "https://graph.facebook.com/v25.0/PNID/messages"
    assert seen["auth"] == "Bearer TOKEN"
    assert seen["body"]["to"] == "919876543210"
    assert seen["body"]["template"]["name"] == "donation_receipt"
    params = seen["body"]["template"]["components"][0]["parameters"]
    assert [p["text"] for p in params] == ["Arul", "1,500", "SUCT1", "12 Dec 2026"]
    msg = c.get(f"/v1/messages/{msg_id}", headers=DON).json()
    assert msg["status"] == "accepted" and msg["wa_message_id"] == "wamid.TEST123"


def test_live_retries_then_fails_on_permanent_error(tmp_path):
    calls = {"n": 0}

    def handler(request):
        calls["n"] += 1
        if calls["n"] == 1:
            return httpx.Response(503, json={"error": {"code": 131016, "message": "Service unavailable"}})
        return httpx.Response(400, json={"error": {"code": 131030, "message": "Recipient phone number not in allowed list",
                                                   "error_data": {"details": "Add it in API Setup"}}})

    settings = Settings(database_url=f"sqlite:///{tmp_path}/wa.db", api_keys=KEYS, events_file=EVENTS,
                        mode="live", phone_number_id="PNID", access_token="TOKEN", app_secret="s",
                        retry_base_seconds=0)
    app = create_app(settings)
    import app.main as main_mod
    original = main_mod.send_message
    main_mod.send_message = lambda *a, **k: None
    try:
        c = TestClient(app)
        msg_id = c.post("/v1/notify", json=RECEIPT, headers=DON).json()["id"]
    finally:
        main_mod.send_message = original
    send_message(msg_id, settings, app.state.session_factory,
                 client=httpx.Client(transport=httpx.MockTransport(handler)))
    msg = c.get(f"/v1/messages/{msg_id}", headers=DON).json()
    assert calls["n"] == 2
    assert msg["status"] == "failed"
    assert msg["error"]["code"] == "131030"


# --------------------------------------------------------------------- webhook
def signed(body: dict, secret: str) -> tuple[bytes, dict]:
    raw = json.dumps(body).encode()
    sig = "sha256=" + hmac.new(secret.encode(), raw, hashlib.sha256).hexdigest()
    return raw, {"X-Hub-Signature-256": sig, "Content-Type": "application/json"}


def wa_body(statuses=None, messages=None) -> dict:
    value = {"messaging_product": "whatsapp"}
    if statuses:
        value["statuses"] = statuses
    if messages:
        value["messages"] = messages
    return {"object": "whatsapp_business_account", "entry": [{"changes": [{"field": "messages", "value": value}]}]}


def test_webhook_verification(tmp_path):
    c = make_client(tmp_path, webhook_verify_token="verify-me")
    ok = c.get("/webhook", params={"hub.mode": "subscribe", "hub.verify_token": "verify-me", "hub.challenge": "42"})
    assert ok.status_code == 200 and ok.text == "42"
    bad = c.get("/webhook", params={"hub.mode": "subscribe", "hub.verify_token": "x", "hub.challenge": "42"})
    assert bad.status_code == 403


def test_webhook_rejects_bad_signature(tmp_path):
    c = make_client(tmp_path, app_secret="secret")
    raw, headers = signed(wa_body(), "other-secret")
    assert c.post("/webhook", content=raw, headers=headers).status_code == 401


def test_webhook_status_updates_move_forward_only(tmp_path):
    c = make_client(tmp_path, app_secret="secret")
    msg_id = c.post("/v1/notify", json=RECEIPT, headers=DON).json()["id"]
    wamid = c.get(f"/v1/messages/{msg_id}", headers=DON).json()["wa_message_id"]

    for status in ["read", "delivered", "sent"]:  # arrives out of order
        raw, headers = signed(wa_body(statuses=[{"id": wamid, "status": status}]), "secret")
        assert c.post("/webhook", content=raw, headers=headers).status_code == 200
    assert c.get(f"/v1/messages/{msg_id}", headers=DON).json()["status"] == "read"


def test_stop_reply_blocks_future_messages_and_start_unblocks(tmp_path):
    c = make_client(tmp_path, app_secret="secret")
    stop = wa_body(messages=[{"from": "919876543210", "id": "wamid.in1", "type": "text", "text": {"body": "STOP"}}])
    raw, headers = signed(stop, "secret")
    c.post("/webhook", content=raw, headers=headers)
    assert [o["phone"] for o in c.get("/v1/opt-outs", headers=ADMIN).json()] == ["919876543210"]

    r = c.post("/v1/notify", json=RECEIPT, headers=DON).json()
    assert r["status"] == "skipped_opted_out"

    start = wa_body(messages=[{"from": "919876543210", "id": "wamid.in2", "type": "text", "text": {"body": "start"}}])
    raw, headers = signed(start, "secret")
    c.post("/webhook", content=raw, headers=headers)
    assert c.get("/v1/opt-outs", headers=ADMIN).json() == []
    r = c.post("/v1/notify", json={**RECEIPT, "idempotency_key": "SUCT2"}, headers=DON).json()
    assert r["status"] == "queued"
