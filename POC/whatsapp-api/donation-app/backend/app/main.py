"""Donation backend: takes the donation form, sends the donor to ICICI Eazypay, records the
result, and when the payment is confirmed asks the WhatsApp service to send the receipt.

    GET  /api/zoom/options               Zoom class fee and batches (for the form)
    POST /api/donations                  create a donation or Zoom class payment, returns the ICICI URL
    POST /api/payments/icici/return      ICICI posts the payment result here (browser POST)
    GET  /api/donations/{ref}?t=...      result page data for the donor
    GET  /api/admin/donations            (X-Admin-Token) list
    POST /api/admin/reconcile            (X-Admin-Token) ask ICICI about unfinished payments
    POST /api/admin/donations/{ref}/resend-whatsapp
    GET  /api/admin/whatsapp-messages    (X-Admin-Token) the WhatsApp log for donations
"""

import hmac
import logging
import re
from datetime import datetime, timedelta, timezone
from typing import Literal

import httpx
from fastapi import BackgroundTasks, Depends, FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, ConfigDict, Field, model_validator
from starlette.concurrency import run_in_threadpool

from . import eazypay, mock_icici
from .config import MOCK_ENCRYPTION_KEY, Settings, get_settings
from .db import ZOOM_BATCHES, Donation, make_session_factory, utcnow
from .notify import fetch_message_status, send_donation_receipt

log = logging.getLogger("donations")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
PAN_RE = re.compile(r"^[A-Z]{5}[0-9]{4}[A-Z]$")
WA_DONE = {"read", "failed", "skipped_opted_out", "not_opted_in"}


class DonationCreate(BaseModel):
    """Same fields and rules as SUS-current/paymentgateway/index.php + validate_input(),
    plus purpose="zoom" for the yearly Zoom class fee."""

    model_config = ConfigDict(str_strip_whitespace=True)

    purpose: Literal["donation", "zoom"] = "donation"
    zoom_batch: str = ""
    first_name: str = Field(min_length=1, max_length=50, pattern=r"^[a-zA-Z ]+$")
    last_name: str = Field(min_length=1, max_length=48, pattern=r"^[a-zA-Z ]+$")
    email: str = Field(default="", max_length=50)
    mobile: str = Field(pattern=r"^[6-9][0-9]{9}$")
    address: str = Field(min_length=1, max_length=98)
    description: str = Field(default="", max_length=98)
    need_80g: bool = True
    pan: str = Field(default="", max_length=10)
    id_type: Literal["aadhaar", "driving_license", "voter_id", ""] = ""
    id_number: str = Field(default="", max_length=20)
    amt_education: int = Field(default=0, ge=0, le=9_999_999)
    amt_amutha_bhojanam: int = Field(default=0, ge=0, le=9_999_999)
    amt_disaster_relief: int = Field(default=0, ge=0, le=9_999_999)
    amt_others: int = Field(default=0, ge=0, le=9_999_999)
    pay_mode: Literal["UPI", "Netbanking", "Creditcard", "Debitcard"] = "UPI"
    whatsapp_opt_in: bool = False

    @model_validator(mode="after")
    def check(self) -> "DonationCreate":
        if self.email and not EMAIL_RE.match(self.email):
            raise ValueError("Invalid email format")
        if self.purpose == "zoom":
            # A fee for a service, not a donation: no 80G, no ID proof, no category amounts.
            # The fee itself is set by the server in create_donation(), never taken from here.
            if self.zoom_batch not in ZOOM_BATCHES:
                raise ValueError("Please select a batch for the Zoom class")
            self.need_80g, self.pan, self.id_type, self.id_number = False, "", "", ""
            self.amt_education = self.amt_amutha_bhojanam = self.amt_disaster_relief = self.amt_others = 0
            return self
        self.zoom_batch = ""
        if not self.id_type:
            raise ValueError("Please select an ID proof type")
        if not self.id_number:
            raise ValueError("ID number is required")
        self.pan = self.pan.upper()
        if self.need_80g and not self.pan:
            raise ValueError("PAN is required when claiming 80G")
        if self.pan and not PAN_RE.match(self.pan):
            raise ValueError("PAN format is invalid. It should look like ABCDE1234F")
        total = self.amt_education + self.amt_amutha_bhojanam + self.amt_disaster_relief + self.amt_others
        if total <= 0:
            raise ValueError("Enter an amount in at least one category")
        return self


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    if settings.icici_mode == "live" and settings.icici_encryption_key == MOCK_ENCRYPTION_KEY:
        raise RuntimeError("DONATION_ICICI_MODE=live needs the real merchant id and encryption key")
    session_factory = make_session_factory(settings.database_url)

    app = FastAPI(title="SUCT donations (POC)", version="0.1.0")
    app.state.settings = settings
    app.state.session_factory = session_factory
    app.add_middleware(CORSMiddleware, allow_origins=[settings.frontend_url],
                       allow_methods=["*"], allow_headers=["*"])
    if settings.icici_mode == "mock":
        app.include_router(mock_icici.build_router(settings))
        log.warning("ICICI MOCK mode: payments go to a fake bank page at /mock-icici (no real money).")

    def require_admin(x_admin_token: str | None = Header(default=None)) -> None:
        if not settings.admin_token:
            raise HTTPException(503, "admin endpoints are off (DONATION_ADMIN_TOKEN is empty)")
        if not x_admin_token or not hmac.compare_digest(x_admin_token, settings.admin_token):
            raise HTTPException(401, "wrong admin token")

    def verify_with_bank(reference: str) -> eazypay.VerifyResult | None:
        if settings.icici_mode == "mock":
            return eazypay.parse_verify_response(mock_icici.lookup_verify_text(reference))
        return eazypay.verify_payment(settings.verify_url, settings.icici_merchant_id, reference)

    def mark_success(d: Donation, detail: str) -> None:
        d.status = "Success"
        d.status_detail = detail
        d.paid_at = d.paid_at or utcnow()

    def apply_verify(d: Donation, result: eazypay.VerifyResult | None) -> None:
        if result is None:
            d.status_detail = "Could not reach ICICI to check the status; will retry."
        elif result.status == "Success":
            mark_success(d, f"Confirmed by ICICI verify ({result.raw_status})")
            d.icici_unique_ref = d.icici_unique_ref or result.ezpay_tran_id
            d.icici_payment_mode = d.icici_payment_mode or result.payment_mode
        elif result.status == "Failed":
            d.status = "Failed"
            d.status_detail = f"ICICI status: {result.raw_status}"
        else:
            d.status_detail = f"ICICI status: {result.raw_status or 'unknown'}"

    # ------------------------------------------------------------------ public
    @app.get("/health")
    def health() -> dict:
        return {"status": "ok", "icici_mode": settings.icici_mode}

    @app.get("/api/zoom/options")
    def zoom_options() -> dict:
        return {"fee": settings.zoom_fee, "valid_months": 12,
                "batches": [{"id": k, "name": v} for k, v in ZOOM_BATCHES.items()]}

    @app.post("/api/donations", status_code=201)
    def create_donation(body: DonationCreate) -> dict:
        with session_factory() as db:
            d = Donation(**body.model_dump())
            if d.purpose == "zoom":
                # The Trust's ICICI enrolment only has the four category amount fields, so the
                # fee travels in "Others". Before going live, ask the accountant/ICICI whether
                # class fees need their own sub-merchant id (they aren't 80G donations).
                d.amt_others = settings.zoom_fee
                d.description = f"Zoom class - {d.zoom_batch_name}"
            d.total = d.amt_education + d.amt_amutha_bhojanam + d.amt_disaster_relief + d.amt_others
            d.status_detail = "Initiated from SUCT"
            db.add(d)
            db.commit()
            req = eazypay.PaymentRequest(
                reference=d.reference, name=f"{d.first_name} {d.last_name}", mobile=d.mobile,
                address=d.address, description=d.description, amt_education=d.amt_education,
                amt_amutha_bhojanam=d.amt_amutha_bhojanam, amt_disaster_relief=d.amt_disaster_relief,
                amt_others=d.amt_others, pay_mode=d.pay_mode)
            url = eazypay.build_payment_url(
                req, base_url=settings.pay_url, merchant_id=settings.icici_merchant_id,
                key=settings.icici_encryption_key, sub_merchant_id=settings.icici_sub_merchant_id,
                return_url=settings.return_url, trust_pan_80g=settings.trust_pan_80g,
                trust_email=settings.trust_email)
            log.info("%s %s created: ₹%s via %s", d.purpose, d.reference, d.total, d.pay_mode)
            return {"reference": d.reference, "payment_url": url}

    @app.post("/api/payments/icici/return")
    async def icici_return(request: Request, background: BackgroundTasks) -> RedirectResponse:
        form = await request.form()
        fields = {k: str(v) for k, v in form.items()}
        reference = fields.get("ReferenceNo", "")
        with session_factory() as db:
            d = db.query(Donation).filter_by(reference=reference).one_or_none()
            if d is None:
                log.warning("ICICI return for unknown reference %r", reference)
                return RedirectResponse(f"{settings.frontend_url}/donation/result?error=unknown", 303)

            if d.status != "Success":  # a later post must never undo a confirmed payment
                code = fields.get("Response_Code", "")
                d.response_code = code
                signed = eazypay.signature_ok(fields, settings.icici_encryption_key)
                if code == "E000" and signed:
                    paid = fields.get("Total_Amount", "0") or "0"
                    if int(float(paid)) != d.total:
                        d.status = "Failed"
                        d.status_detail = f"Amount mismatch: ICICI says ₹{paid}, expected ₹{d.total}. Check by hand."
                    else:
                        mark_success(d, eazypay.RESPONSE_CODES["E000"])
                        d.icici_unique_ref = fields.get("Unique_Ref_Number", "")
                        d.icici_transaction_date = fields.get("Transaction_Date", "")
                        d.icici_payment_mode = fields.get("Payment_Mode", "")
                else:
                    # Not a clean, signed success: ask ICICI for the truth (as txreponse.php does).
                    # The bank's verify answer wins; the posted code only explains a failure.
                    result = await run_in_threadpool(verify_with_bank, reference)
                    apply_verify(d, result)
                    if d.status != "Success":
                        if code == "E000":  # claimed success, but the signature didn't match
                            log.warning("%s: E000 with a bad RS signature", reference)
                            d.status_detail = ("ICICI reported success but the signature did not match; "
                                               "waiting for ICICI to confirm.")
                        elif code:
                            # E00331 = UPI request still waiting for the donor: keep it pending.
                            if d.status == "Initiated" and code != "E00331":
                                d.status = "Failed"
                            d.status_detail = eazypay.RESPONSE_CODES.get(code, f"ICICI code {code}")
                db.commit()
            log.info("ICICI return %s → %s", reference, d.status)
            if d.status == "Success" and not d.whatsapp_message_id:
                background.add_task(send_donation_receipt, reference, settings, session_factory)
            return RedirectResponse(
                f"{settings.frontend_url}/donation/result?ref={reference}&t={d.view_token}", 303)

    @app.get("/api/donations/{reference}")
    def get_donation(reference: str, t: str = "") -> dict:
        with session_factory() as db:
            d = db.query(Donation).filter_by(reference=reference).one_or_none()
            if d is None or not t or not hmac.compare_digest(t, d.view_token):
                raise HTTPException(404, "donation not found")
            if d.whatsapp_message_id and d.whatsapp_status not in WA_DONE:
                m = fetch_message_status(d.whatsapp_message_id, settings)
                if m:
                    d.whatsapp_status = m["status"]
                    d.whatsapp_error = (m.get("error") or {}).get("title") or ""
                    db.commit()
            return d.public_dict()

    # ------------------------------------------------------------------- admin
    @app.get("/api/admin/donations", dependencies=[Depends(require_admin)])
    def admin_list(limit: int = 50) -> list[dict]:
        with session_factory() as db:
            rows = db.query(Donation).order_by(Donation.id.desc()).limit(min(limit, 500)).all()
            return [r.admin_dict() for r in rows]

    @app.post("/api/admin/reconcile", dependencies=[Depends(require_admin)])
    def reconcile(background: BackgroundTasks, older_than_seconds: int = 0) -> dict:
        """Like the PHP batch job (EazyPGVerify.php?batch=true): ask ICICI about every payment
        still 'Initiated', e.g. donors who paid and closed the tab. Run it from cron in production."""
        cutoff = datetime.now(timezone.utc) - timedelta(seconds=older_than_seconds)
        checked, confirmed = 0, []
        with session_factory() as db:
            for d in db.query(Donation).filter_by(status="Initiated").all():
                created = d.created_at if d.created_at.tzinfo else d.created_at.replace(tzinfo=timezone.utc)
                if created > cutoff:
                    continue
                checked += 1
                apply_verify(d, verify_with_bank(d.reference))
                if d.status == "Success":
                    confirmed.append(d.reference)
            db.commit()
        for ref in confirmed:
            background.add_task(send_donation_receipt, ref, settings, session_factory)
        return {"checked": checked, "confirmed": confirmed}

    @app.post("/api/admin/donations/{reference}/resend-whatsapp", dependencies=[Depends(require_admin)])
    def resend_whatsapp(reference: str, background: BackgroundTasks) -> dict:
        with session_factory() as db:
            d = db.query(Donation).filter_by(reference=reference).one_or_none()
            if d is None or d.status != "Success":
                raise HTTPException(404, "no successful donation with that reference")
            if d.whatsapp_message_id and d.whatsapp_status == "failed":
                try:
                    r = httpx.post(f"{settings.whatsapp_api_url}/v1/messages/{d.whatsapp_message_id}/retry",
                                   headers={"X-API-Key": settings.whatsapp_api_key}, timeout=10)
                except httpx.HTTPError as exc:
                    raise HTTPException(502, f"WhatsApp service unreachable: {exc}") from exc
                if r.status_code != 202:
                    raise HTTPException(502, f"WhatsApp service said {r.status_code}: {r.text[:200]}")
                d.whatsapp_status = "queued"
                db.commit()
                return {"reference": reference, "whatsapp_status": "queued"}
            if d.whatsapp_message_id:
                raise HTTPException(409, f"message is {d.whatsapp_status}; only failed ones are resent")
        background.add_task(send_donation_receipt, reference, settings, session_factory)
        return {"reference": reference, "whatsapp_status": "sending"}

    @app.get("/api/admin/whatsapp-messages", dependencies=[Depends(require_admin)])
    def admin_whatsapp_messages(limit: int = 50) -> list[dict]:
        try:
            r = httpx.get(f"{settings.whatsapp_api_url}/v1/messages", params={"limit": limit},
                          headers={"X-API-Key": settings.whatsapp_api_key}, timeout=5)
        except httpx.HTTPError as exc:
            raise HTTPException(502, f"WhatsApp service unreachable: {exc}") from exc
        if r.status_code != 200:
            raise HTTPException(502, f"WhatsApp service said {r.status_code}")
        return r.json()

    return app


app = create_app()
