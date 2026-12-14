import html
import json
import re
import shutil
import subprocess
import types
from urllib.parse import urlsplit

import httpx
import pytest
from fastapi.testclient import TestClient

from app import eazypay, mock_icici, notify
from app.config import Settings
from app.main import create_app

FORM = {
    "first_name": "Arul", "last_name": "Test", "email": "test@example.com", "mobile": "9876543210",
    "address": "12 Main Road | Chennai", "description": "", "need_80g": True, "pan": "abcde1234f",
    "id_type": "aadhaar", "id_number": "123412341234", "amt_education": 1000,
    "amt_amutha_bhojanam": 500, "amt_disaster_relief": 0, "amt_others": 0, "pay_mode": "UPI",
    "whatsapp_opt_in": True,
}
ADMIN = {"X-Admin-Token": "admin-test"}


# ------------------------------------------------------------------ crypto
@pytest.mark.skipif(not shutil.which("openssl"), reason="openssl CLI not installed")
def test_encrypt_matches_openssl_like_php():
    """PHP's openssl_encrypt(aes-128-ecb, OPENSSL_RAW_DATA) + base64 == our encrypt()."""
    key, text = "MockKey123456789", "SUCT1|0|0|Arul Test|9876543210|111122223333"
    out = subprocess.run(
        ["openssl", "enc", "-aes-128-ecb", "-K", key.encode().hex(), "-nosalt", "-base64", "-A"],
        input=text.encode(), capture_output=True, check=True).stdout.decode().strip()
    assert eazypay.encrypt(text, key) == out
    assert eazypay.decrypt(out, key) == text


def test_payment_url_has_php_field_layout():
    req = eazypay.PaymentRequest(reference="SUCT1", name="Arul Test", mobile="9876543210",
                                 address="12 Main | Road", description="", amt_education=1000,
                                 amt_amutha_bhojanam=500, amt_disaster_relief=0, amt_others=0,
                                 pay_mode="UPI")
    key = "MockKey123456789"
    url = eazypay.build_payment_url(req, base_url="https://x/EazyPG?", merchant_id="M1", key=key,
                                    sub_merchant_id="0", return_url="https://r/ret",
                                    trust_pan_80g="AAUTS3270J", trust_email="info@sathyaunarsabha.org")
    q = eazypay.parse_raw_query(urlsplit(url).query)
    assert q["merchantid"] == "M1"
    assert eazypay.decrypt(q["mandatory fields"], key) == (
        "SUCT1|0|0|Arul Test|9876543210|111122223333|AAABB0000C|12 Main Road|||1000|AAUTS3270J")
    assert eazypay.decrypt(q["optional fields"], key) == "info@sathyaunarsabha.org|500|0|0"
    assert eazypay.decrypt(q["transaction amount"], key) == "1500"
    assert eazypay.decrypt(q["paymode"], key) == "6"
    assert eazypay.decrypt(q["returnurl"], key) == "https://r/ret"


def test_response_signature():
    fields = {f: "x" for f in eazypay.RESPONSE_FIELDS}
    fields["RS"] = eazypay.response_signature(fields, "k")
    assert eazypay.signature_ok(fields, "k")
    fields["Total_Amount"] = "99999"
    assert not eazypay.signature_ok(fields, "k")


def test_format_inr():
    assert notify.format_inr(1500) == "1,500"
    assert notify.format_inr(150000) == "1,50,000"
    assert notify.format_inr(12345678) == "1,23,45,678"
    assert notify.format_inr(999) == "999"


# -------------------------------------------------------------- full flow
@pytest.fixture
def env(tmp_path, monkeypatch):
    """App in mock-ICICI mode, with the WhatsApp service replaced by a recorder."""
    sent = []

    def wa_handler(request: httpx.Request) -> httpx.Response:
        if request.method == "GET":  # status lookup from the result page
            return httpx.Response(200, json={"id": request.url.path.rsplit("/", 1)[-1],
                                             "status": "delivered", "error": None})
        sent.append({"url": str(request.url), "key": request.headers.get("X-API-Key"),
                     "body": json.loads(request.content)})
        return httpx.Response(202, json={"id": f"msg{len(sent)}", "status": "queued", "duplicate": False})

    real_client = httpx.Client
    fake_httpx = types.SimpleNamespace(
        Client=lambda **kw: real_client(transport=httpx.MockTransport(wa_handler)),
        HTTPError=httpx.HTTPError)
    monkeypatch.setattr(notify, "httpx", fake_httpx)
    monkeypatch.setattr(mock_icici, "_store", {})

    settings = Settings(database_url=f"sqlite:///{tmp_path}/d.db", public_base_url="http://testserver",
                        frontend_url="http://front", admin_token="admin-test",
                        whatsapp_api_url="http://wa", whatsapp_api_key="don-key")
    client = TestClient(create_app(settings), follow_redirects=False)
    return types.SimpleNamespace(client=client, sent=sent)


def start_payment(c: TestClient, form=None) -> tuple[str, str]:
    r = c.post("/api/donations", json=form or FORM)
    assert r.status_code == 201, r.text
    url = r.json()["payment_url"]
    parts = urlsplit(url)
    page = c.get(f"{parts.path}?{parts.query}")
    assert page.status_code == 200 and "Pay to Sathya Unar Charitable Trust" in page.text
    return r.json()["reference"], page.text


def bank_outcome(c: TestClient, reference: str, outcome: str) -> httpx.Response:
    """Click a button on the mock bank page, then follow its auto-submitting form back to us."""
    r = c.post("/mock-icici/pay", data={"reference": reference, "outcome": outcome})
    if outcome == "paid_no_return":
        return r
    fields = {html.unescape(k): html.unescape(v)
              for k, v in re.findall(r'name="([^"]+)" value="([^"]*)"', r.text)}
    action = re.search(r'action="([^"]+)"', r.text).group(1)
    return c.post(urlsplit(html.unescape(action)).path, data=fields)


def result(c: TestClient, redirect: httpx.Response) -> dict:
    loc = urlsplit(redirect.headers["location"])
    params = dict(p.split("=", 1) for p in loc.query.split("&"))
    return c.get(f"/api/donations/{params['ref']}", params={"t": params["t"]}).json()


def test_success_sends_whatsapp_receipt(env):
    ref, _ = start_payment(env.client)
    back = bank_outcome(env.client, ref, "success")
    assert back.status_code == 303
    assert back.headers["location"].startswith("http://front/donation/result?ref=" + ref)

    d = result(env.client, back)
    assert d["status"] == "Success" and d["total"] == 1500
    assert d["whatsapp"]["status"] == "delivered"  # live status fetched from the WhatsApp service

    assert len(env.sent) == 1
    call = env.sent[0]
    assert call["url"] == "http://wa/v1/notify" and call["key"] == "don-key"
    assert call["body"]["event"] == "donation.receipt"
    assert call["body"]["to"] == "9876543210"
    assert call["body"]["idempotency_key"] == ref
    assert call["body"]["opted_in"] is True
    assert call["body"]["data"]["donor_name"] == "Arul Test"
    assert call["body"]["data"]["amount"] == "1,500"

    # The same result posted again (double submit / browser back) changes nothing.
    again = bank_outcome(env.client, ref, "success")
    assert again.status_code == 303 and result(env.client, again)["status"] == "Success"
    assert len(env.sent) == 1
    assert env.client.get("/api/admin/donations", headers=ADMIN).json()[0]["whatsapp_message_id"] == "msg1"


def test_failed_payment_sends_nothing(env):
    ref, _ = start_payment(env.client)
    d = result(env.client, bank_outcome(env.client, ref, "failed"))
    assert d["status"] == "Failed" and d["status_detail"] == "Transaction Failed"
    assert env.sent == []


def test_cancelled_payment(env):
    ref, _ = start_payment(env.client)
    d = result(env.client, bank_outcome(env.client, ref, "cancel"))
    assert d["status"] == "Failed" and d["status_detail"] == "Transaction Cancelled By User"


def test_forged_success_is_not_trusted(env):
    ref, _ = start_payment(env.client)
    fake = {f: "" for f in eazypay.RESPONSE_FIELDS}
    fake.update({"Response_Code": "E000", "ReferenceNo": ref, "Total_Amount": "1500", "RS": "deadbeef"})
    back = env.client.post("/api/payments/icici/return", data=fake)
    d = result(env.client, back)
    assert d["status"] == "Initiated"  # the bank's verify URL says it isn't paid
    assert env.sent == []


def test_paid_but_tab_closed_is_found_by_reconcile(env):
    ref, _ = start_payment(env.client)
    bank_outcome(env.client, ref, "paid_no_return")
    rows = env.client.get("/api/admin/donations", headers=ADMIN).json()
    assert rows[0]["status"] == "Initiated" and env.sent == []

    r = env.client.post("/api/admin/reconcile", headers=ADMIN).json()
    assert r == {"checked": 1, "confirmed": [ref]}
    assert env.client.get("/api/admin/donations", headers=ADMIN).json()[0]["status"] == "Success"
    assert [s["body"]["idempotency_key"] for s in env.sent] == [ref]


def test_no_opt_in_no_whatsapp(env):
    ref, _ = start_payment(env.client, {**FORM, "whatsapp_opt_in": False})
    d = result(env.client, bank_outcome(env.client, ref, "success"))
    assert d["status"] == "Success"
    assert d["whatsapp"]["status"] == "not_opted_in"
    assert env.sent == []


# ------------------------------------------------------------- Zoom class
ZOOM_FORM = {
    "purpose": "zoom", "zoom_batch": "mouna_yogigal", "first_name": "Priya", "last_name": "Test",
    "email": "", "mobile": "9876543210", "address": "Chennai", "pay_mode": "UPI",
    "whatsapp_opt_in": True,
    # A tampered browser trying to change the amount or claim 80G: all ignored for Zoom.
    "amt_education": 5, "amt_others": 1, "need_80g": True, "pan": "",
}


def test_zoom_options(env):
    r = env.client.get("/api/zoom/options").json()
    assert r["fee"] == 1200
    assert [b["name"] for b in r["batches"]] == ["Pattarai", "Mouna Yogigal"]


def test_zoom_class_fee_is_fixed_and_sends_enrolled(env):
    ref, page = start_payment(env.client, ZOOM_FORM)
    assert "₹1200" in page  # the bank is asked for the fixed fee, whatever the browser sent
    d = result(env.client, bank_outcome(env.client, ref, "success"))
    assert d["status"] == "Success" and d["total"] == 1200
    assert d["purpose"] == "zoom" and d["zoom_batch"] == "Mouna Yogigal"
    assert d["categories"] == {"Zoom class (Mouna Yogigal)": 1200}

    assert len(env.sent) == 1
    body = env.sent[0]["body"]
    assert body["event"] == "zoom.enrolled" and body["idempotency_key"] == ref
    assert body["data"]["member_name"] == "Priya Test"
    assert body["data"]["batch"] == "Mouna Yogigal"
    assert body["data"]["amount"] == "1,200"


def test_zoom_needs_a_known_batch(env):
    for batch in ("", "batch9"):
        r = env.client.post("/api/donations", json={**ZOOM_FORM, "zoom_batch": batch})
        assert r.status_code == 422 and "select a batch" in r.text


def test_old_database_gets_new_columns(tmp_path):
    """A donations.db made before the Zoom option still opens, and old rows count as donations."""
    import sqlite3

    from app.db import Donation, make_session_factory
    path = tmp_path / "old.db"
    con = sqlite3.connect(path)
    con.execute("CREATE TABLE donations (id INTEGER PRIMARY KEY, reference VARCHAR(30))")
    con.execute("INSERT INTO donations (reference) VALUES ('SUCTOLD1')")
    con.commit()
    con.close()
    sf = make_session_factory(f"sqlite:///{path}")
    with sf() as db:
        cols = {r[1] for r in db.connection().exec_driver_sql("PRAGMA table_info(donations)")}
        assert {"purpose", "zoom_batch"} <= cols
        purpose = db.connection().exec_driver_sql("SELECT purpose FROM donations").scalar()
        assert purpose == "donation"
    assert Donation.__tablename__ == "donations"


@pytest.mark.parametrize("change,msg", [
    ({"pan": ""}, "PAN is required"),
    ({"pan": "BAD"}, "PAN format"),
    ({"mobile": "5876543210"}, "mobile"),
    ({"amt_education": 0, "amt_amutha_bhojanam": 0}, "at least one category"),
    ({"email": "nope"}, "email"),
    ({"id_type": ""}, "ID proof"),
    ({"id_number": ""}, "ID number is required"),
])
def test_validation(env, change, msg):
    r = env.client.post("/api/donations", json={**FORM, **change})
    assert r.status_code == 422
    assert msg.lower() in r.text.lower()


def test_result_needs_view_token(env):
    ref, _ = start_payment(env.client)
    assert env.client.get(f"/api/donations/{ref}").status_code == 404
    assert env.client.get(f"/api/donations/{ref}", params={"t": "wrong"}).status_code == 404


def test_admin_needs_token(env):
    assert env.client.get("/api/admin/donations").status_code == 401
    assert env.client.get("/api/admin/donations", headers={"X-Admin-Token": "x"}).status_code == 401
