"""Calls the WhatsApp service once a payment is confirmed.

This is the only file in the donation app that knows the WhatsApp service exists, and it only
knows an event name and some data, not templates or tokens. Any other system (room booking,
fees, ...) integrates the same way: POST /v1/notify with its own API key.
"""

import logging
from datetime import timezone

import httpx
from sqlalchemy.orm import sessionmaker

from .config import Settings
from .db import IST, Donation

log = logging.getLogger("donations.notify")


def format_inr(amount: int) -> str:
    """Indian digit grouping: 150000 -> '1,50,000'."""
    s = str(int(amount))
    if len(s) <= 3:
        return s
    head, tail = s[:-3], s[-3:]
    groups = []
    while len(head) > 2:
        groups.insert(0, head[-2:])
        head = head[:-2]
    if head:
        groups.insert(0, head)
    return ",".join(groups) + "," + tail


def receipt_request(d: Donation) -> dict:
    """The /v1/notify request: a donation receipt, or for a Zoom class fee the 'enrolled' message."""
    paid = d.paid_at or d.updated_at
    if paid is not None:
        if paid.tzinfo is None:  # SQLite gives back naive datetimes; they are UTC
            paid = paid.replace(tzinfo=timezone.utc)
        paid = paid.astimezone(IST)
    name = f"{d.first_name} {d.last_name}".strip()
    paid_on = paid.strftime("%d %b %Y, %I:%M %p") if paid else ""
    if d.purpose == "zoom":
        event = "zoom.enrolled"
        data = {"member_name": name, "batch": d.zoom_batch_name, "amount": format_inr(d.total),
                "reference_no": d.reference, "paid_on": paid_on}
    else:
        event = "donation.receipt"
        data = {"donor_name": name, "amount": format_inr(d.total), "reference_no": d.reference,
                "paid_on": paid_on}
    return {"event": event, "to": d.mobile, "idempotency_key": d.reference,
            "opted_in": d.whatsapp_opt_in, "data": data}


def send_donation_receipt(reference: str, settings: Settings, session_factory: sessionmaker,
                          client: httpx.Client | None = None) -> None:
    """Background job. Safe to call more than once: the reference is the idempotency key."""
    with session_factory() as db:
        d = db.query(Donation).filter_by(reference=reference).one_or_none()
        if d is None or d.status != "Success":
            return
        if not d.whatsapp_opt_in:
            d.whatsapp_status = "not_opted_in"
            db.commit()
            return
        own = client is None
        client = client or httpx.Client(timeout=10)
        try:
            resp = client.post(f"{settings.whatsapp_api_url}/v1/notify", json=receipt_request(d),
                               headers={"X-API-Key": settings.whatsapp_api_key})
            if resp.status_code in (200, 202):
                body = resp.json()
                d.whatsapp_message_id = body["id"]
                d.whatsapp_status = body["status"]
                d.whatsapp_error = ""
            else:
                d.whatsapp_status = "error"
                d.whatsapp_error = f"WhatsApp service HTTP {resp.status_code}: {resp.text[:300]}"
        except httpx.HTTPError as exc:
            # The payment is safe either way; staff can resend from the admin page.
            d.whatsapp_status = "error"
            d.whatsapp_error = f"WhatsApp service unreachable: {exc}"
        finally:
            if own:
                client.close()
        db.commit()
        log.info("receipt for %s → WhatsApp status %s", reference, d.whatsapp_status)


def fetch_message_status(message_id: str, settings: Settings) -> dict | None:
    try:
        with httpx.Client(timeout=5) as client:
            resp = client.get(f"{settings.whatsapp_api_url}/v1/messages/{message_id}",
                              headers={"X-API-Key": settings.whatsapp_api_key})
        return resp.json() if resp.status_code == 200 else None
    except httpx.HTTPError:
        return None
