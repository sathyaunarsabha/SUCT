"""A fake ICICI Eazypay page, so the whole flow can run on a laptop with no real money.

It behaves like the real gateway as far as our code can tell: it decrypts the same AES fields,
and posts back the same fields with a valid SHA-512 "RS" signature. It also answers the verify
URL. Only mounted when DONATION_ICICI_MODE=mock.
"""

import html
import random
import threading
from datetime import datetime

from fastapi import APIRouter, Form, HTTPException, Request
from fastapi.responses import HTMLResponse, PlainTextResponse

from . import eazypay
from .config import Settings
from .db import IST

MODE_NAMES = {"2": "NEFT/RTGS", "3": "Net Banking", "4": "Debit Card", "5": "Credit Card", "6": "UPI"}

# reference -> what the "bank" knows about it. In memory: fine for a mock.
_store: dict[str, dict] = {}
_lock = threading.Lock()


def lookup_verify_text(reference: str) -> str:
    """What the verify URL would answer for this reference."""
    with _lock:
        t = _store.get(reference)
    if t is None:
        return f"status=NotInitiated&pgreferenceno={reference}"
    status = {"paid": "RIP", "failed": "Failed", "pending": "Transaction Initiated"}[t["state"]]
    return (f"status={status}&ezpaytranid={t['unique_ref']}&amount={t['amount']}"
            f"&trandate={t.get('date', '')}&pgreferenceno={reference}&PaymentMode={t['mode_name']}")


def _page(title: str, body: str) -> HTMLResponse:
    return HTMLResponse(f"""<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>{title}</title>
<style>
 body{{margin:0;font-family:Arial,Helvetica,sans-serif;background:#f3f3f3;color:#222}}
 header{{background:#ae282e;color:#fff;padding:14px 20px;font-size:20px;font-weight:bold}}
 header small{{font-weight:normal;opacity:.85;margin-left:8px}}
 .warn{{background:#fff3cd;border-bottom:1px solid #e0c36b;padding:10px 20px;font-size:14px}}
 main{{max-width:520px;margin:28px auto;background:#fff;border:1px solid #ddd;border-radius:6px;padding:24px}}
 table{{width:100%;border-collapse:collapse;margin:8px 0 20px}} td{{padding:7px 4px;border-bottom:1px solid #eee}}
 td:first-child{{color:#666;width:40%}} .amt{{font-size:22px;font-weight:bold;color:#ae282e}}
 button{{display:block;width:100%;padding:12px;margin:10px 0;border:0;border-radius:4px;font-size:16px;cursor:pointer}}
 .ok{{background:#f37021;color:#fff}} .bad{{background:#ddd}} .alt{{background:#fff;border:1px dashed #999}}
 code{{font-size:12px;word-break:break-all}}
</style></head><body><header>eazypay <small>ICICI Bank · MOCK</small></header>
<div class="warn"><b>Test page.</b> This is a fake bank page inside the POC backend. No real money moves.</div>
<main>{body}</main></body></html>""")


def build_router(settings: Settings) -> APIRouter:
    router = APIRouter(prefix="/mock-icici", include_in_schema=False)
    key = settings.icici_encryption_key

    @router.get("/EazyPG")
    def pay_page(request: Request) -> HTMLResponse:
        q = eazypay.parse_raw_query(request.url.query)
        if q.get("merchantid") != settings.icici_merchant_id:
            return _page("Error", "<h3>E004 Unauthorized Merchant</h3>")
        try:
            mandatory = eazypay.decrypt(q["mandatory fields"], key).split("|")
            reference = eazypay.decrypt(q["Reference No"], key)
            amount = eazypay.decrypt(q["transaction amount"], key)
            return_url = eazypay.decrypt(q["returnurl"], key)
            mode = eazypay.decrypt(q["paymode"], key)
            sub_merchant = eazypay.decrypt(q["submerchantid"], key)
        except Exception:  # bad key or tampered URL
            return _page("Error", "<h3>E003 Unauthorized Packet</h3><p>Could not decrypt the request.</p>")
        if mandatory[0] != reference:
            return _page("Error", "<h3>E00334 Reference No mismatch</h3>")

        with _lock:
            existing = _store.get(reference)
            if existing and existing["state"] == "paid":
                return _page("Error", "<h3>E00325 Merchant Reference Number Duplicate</h3>")
            _store[reference] = {"state": "pending", "amount": amount, "mode": mode,
                                 "mode_name": MODE_NAMES.get(mode, mode), "return_url": return_url,
                                 "sub_merchant": sub_merchant,
                                 "unique_ref": str(random.randint(10**11, 10**12 - 1))}
        e = html.escape
        name, mobile = mandatory[3], mandatory[4]
        return _page("eazypay (mock)", f"""
<h3 style="margin-top:0">Pay to Sathya Unar Charitable Trust</h3>
<table>
 <tr><td>Reference No</td><td>{e(reference)}</td></tr>
 <tr><td>Payer</td><td>{e(name)} · {e(mobile)}</td></tr>
 <tr><td>Mode</td><td>{e(MODE_NAMES.get(mode, mode))}</td></tr>
 <tr><td>Amount</td><td class="amt">₹{e(amount)}</td></tr>
</table>
<form method="post" action="/mock-icici/pay">
 <input type="hidden" name="reference" value="{e(reference)}">
 <button class="ok" name="outcome" value="success">Pay ₹{e(amount)} (simulate success)</button>
 <button class="bad" name="outcome" value="failed">Simulate a failed payment</button>
 <button class="bad" name="outcome" value="cancel">Cancel and go back</button>
 <button class="alt" name="outcome" value="paid_no_return">Pay, then close the tab
  (donor never comes back; the admin "Check pending payments" button finds it)</button>
</form>
<p style="color:#777;font-size:12px">Decrypted with the mock key, which proves the AES fields match the PHP format.<br>
Return URL: <code>{e(return_url)}</code></p>""")

    @router.post("/pay")
    def pay(reference: str = Form(...), outcome: str = Form(...)) -> HTMLResponse:
        with _lock:
            t = _store.get(reference)
            if t is None:
                raise HTTPException(404, "unknown reference")
            now = datetime.now(IST).strftime("%d-%m-%Y %H:%M:%S")
            t["date"] = now
            t["state"] = "paid" if outcome in ("success", "paid_no_return") else "failed"

        if outcome == "paid_no_return":
            return _page("Paid", "<h3>Payment received by the bank.</h3><p>The tab was closed here, so the "
                                 "Trust's site never got the result. The admin page's "
                                 "<b>Check pending payments</b> button asks the bank (verify URL) and "
                                 "picks it up.</p>")

        code = {"success": "E000", "failed": "E007", "cancel": "E00335"}.get(outcome, "E007")
        fields = {
            "ID": settings.icici_merchant_id, "Response_Code": code,
            "Unique_Ref_Number": t["unique_ref"], "Service_Tax_Amount": "0.00",
            "Processing_Fee_Amount": "0.00", "Total_Amount": t["amount"],
            "Transaction_Amount": t["amount"], "Transaction_Date": now, "Interchange_Value": "",
            "TDR": "", "Payment_Mode": t["mode_name"], "SubMerchantId": t["sub_merchant"],
            "ReferenceNo": reference, "TPS": "Y" if code == "E000" else "N",
        }
        fields["RS"] = eazypay.response_signature(fields, key)
        inputs = "".join(f'<input type="hidden" name="{html.escape(k)}" value="{html.escape(v)}">'
                         for k, v in fields.items())
        # Same as the real bank: the browser POSTs the result to the merchant's return URL.
        return _page("Returning…", f"""<p>Returning to the merchant site…</p>
<form id="back" method="post" action="{html.escape(t['return_url'])}">{inputs}
<noscript><button class="ok">Continue</button></noscript></form>
<script>document.getElementById('back').submit()</script>""")

    @router.get("/EazyPGVerify", response_class=PlainTextResponse)
    def verify(request: Request) -> str:
        q = eazypay.parse_raw_query(request.url.query)
        if q.get("merchantid") != settings.icici_merchant_id:
            return "status=Unauthorized"
        return lookup_verify_text(q.get("pgreferenceno", ""))

    return router
