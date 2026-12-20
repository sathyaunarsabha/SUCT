"""WhatsApp notification service.

One small API that any system (donations, bills, room booking, ...) calls when something
happens. It owns the WhatsApp token, the approved templates, the opt-out list and the message
log, so no other system needs to know about WhatsApp.

    POST /v1/notify            send an event's template to someone (idempotent)
    GET  /v1/messages          message log        GET /v1/messages/{id}   one message
    POST /v1/messages/{id}/retry                  GET /v1/events          known events
    GET  /v1/opt-outs          numbers that replied STOP
    GET  /webhook              Meta's one-time verification
    POST /webhook              Meta's delivery statuses and people's replies
"""

import hashlib
import hmac
import json
import logging
from contextlib import asynccontextmanager
from typing import Any

from fastapi import BackgroundTasks, Depends, FastAPI, Header, HTTPException, Query, Request, Security
from fastapi.responses import PlainTextResponse
from fastapi.security import APIKeyHeader
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from .config import Settings, get_settings
from .db import FINAL_STATES, STATUS_RANK, InboundMessage, Message, OptOut, make_session_factory
from .phone import InvalidPhone, mask_phone, normalize_phone
from .registry import MissingData, build_template_payload, load_registry
from .sender import send_message

log = logging.getLogger("whatsapp")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")

# Callers send their key in the "X-API-Key" header. Declaring it this way also adds an
# "Authorize" button to the /docs page.
api_key_header = APIKeyHeader(name="X-API-Key", auto_error=False,
                              description="Your system's key from WA_API_KEYS (e.g. the donations key)")

STOP_WORDS = {"stop", "unsubscribe", "stop all", "opt out", "optout"}
START_WORDS = {"start", "subscribe", "unstop", "opt in", "optin"}


class NotifyRequest(BaseModel):
    event: str = Field(examples=["donation.receipt"])
    to: str = Field(description="Mobile number. 10-digit Indian numbers get +91 added.",
                    examples=["9876543210"])
    data: dict[str, Any] = Field(default_factory=dict,
                                 examples=[{"donor_name": "Arul", "amount": "1,500",
                                            "reference_no": "SUCT2612121530A1B2C3",
                                            "paid_on": "12 Dec 2026"}])
    idempotency_key: str = Field(min_length=1, max_length=100,
                                 description="Your own unique id for this message, e.g. the receipt "
                                             "number. Sending the same key twice sends only once.")
    opted_in: bool = Field(description="You confirm the person agreed to get WhatsApp messages "
                                       "(e.g. ticked the box on your form). Must be true.")


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    session_factory = make_session_factory(settings.database_url)
    registry = load_registry(settings.events_file)
    keys = settings.key_to_source()

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        if not keys:
            log.warning("WA_API_KEYS is empty: every /v1 call will be refused (401).")
        if settings.mode == "live" and not (settings.phone_number_id and settings.access_token):
            log.error("WA_MODE=live but WA_PHONE_NUMBER_ID / WA_ACCESS_TOKEN are not set.")
        if settings.mode == "live" and not settings.app_secret:
            log.error("WA_MODE=live but WA_APP_SECRET is not set: webhook calls will be refused.")
        log.info("WhatsApp service started in %s mode with %d events.", settings.mode, len(registry))
        yield

    app = FastAPI(title="SUCT WhatsApp service (POC)", version="0.1.0", lifespan=lifespan)
    app.state.settings = settings
    app.state.session_factory = session_factory

    # ------------------------------------------------------------------ auth
    def require_source(x_api_key: str | None = Security(api_key_header)) -> str:
        if x_api_key:
            for key, source in keys.items():
                if hmac.compare_digest(key, x_api_key):
                    return source
        raise HTTPException(status_code=401, detail="missing or wrong X-API-Key")

    def visible_to(source: str, msg: Message) -> bool:
        return source == "admin" or msg.source == source

    # --------------------------------------------------------------- general
    @app.get("/health")
    def health() -> dict:
        return {"status": "ok", "mode": settings.mode, "events": sorted(registry)}

    @app.get("/v1/events")
    def list_events(_source: str = Depends(require_source)) -> list[dict]:
        return [
            {"event": e.name, "template": e.template, "language": e.language,
             "category": e.category, "data_fields": e.body_params, "description": e.description}
            for e in registry.values()
        ]

    # ---------------------------------------------------------------- notify
    @app.post("/v1/notify", status_code=202)
    def notify(req: NotifyRequest, background: BackgroundTasks,
               source: str = Depends(require_source)) -> dict:
        event = registry.get(req.event)
        if event is None:
            raise HTTPException(422, f"unknown event {req.event!r}. Known: {sorted(registry)}")
        if not req.opted_in:
            raise HTTPException(422, "recipient has not opted in to WhatsApp messages; nothing sent")
        try:
            to_phone = normalize_phone(req.to, settings.default_country_code)
        except InvalidPhone as exc:
            raise HTTPException(422, str(exc)) from exc
        try:
            payload = build_template_payload(event, to_phone, req.data)
        except MissingData as exc:
            raise HTTPException(422, str(exc)) from exc

        with session_factory() as db:
            existing = db.scalar(select(Message).where(
                Message.source == source, Message.event == req.event,
                Message.idempotency_key == req.idempotency_key))
            if existing:
                return {"id": existing.id, "status": existing.status, "duplicate": True}

            opt_out = db.get(OptOut, to_phone)
            msg = Message(source=source, event=req.event, idempotency_key=req.idempotency_key,
                          to_phone=to_phone, template_name=event.template, language=event.language,
                          payload_json=json.dumps(payload, ensure_ascii=False))
            if opt_out and opt_out.active:
                msg.status = "skipped_opted_out"
                msg.add_history("skipped_opted_out", "recipient replied STOP earlier")
            else:
                msg.add_history("queued", f"from {source}")
            db.add(msg)
            try:
                db.commit()
            except IntegrityError:  # two identical requests at the same moment
                db.rollback()
                existing = db.scalar(select(Message).where(
                    Message.source == source, Message.event == req.event,
                    Message.idempotency_key == req.idempotency_key))
                return {"id": existing.id, "status": existing.status, "duplicate": True}

        if msg.status == "queued":
            background.add_task(send_message, msg.id, settings, session_factory)
        log.info("%s %s for %s (source=%s, key=%s)", msg.status, req.event, mask_phone(to_phone),
                 source, req.idempotency_key)
        return {"id": msg.id, "status": msg.status, "duplicate": False}

    # -------------------------------------------------------------- messages
    @app.get("/v1/messages")
    def list_messages(source: str = Depends(require_source),
                      limit: int = Query(50, ge=1, le=500),
                      status: str | None = None, event: str | None = None) -> list[dict]:
        with session_factory() as db:
            q = select(Message).order_by(Message.created_at.desc()).limit(limit)
            if source != "admin":
                q = q.where(Message.source == source)
            if status:
                q = q.where(Message.status == status)
            if event:
                q = q.where(Message.event == event)
            return [m.to_dict() for m in db.scalars(q)]

    @app.get("/v1/messages/{message_id}")
    def get_message(message_id: str, source: str = Depends(require_source)) -> dict:
        with session_factory() as db:
            msg = db.get(Message, message_id)
            if msg is None or not visible_to(source, msg):
                raise HTTPException(404, "message not found")
            return msg.to_dict()

    @app.post("/v1/messages/{message_id}/retry", status_code=202)
    def retry_message(message_id: str, background: BackgroundTasks,
                      source: str = Depends(require_source)) -> dict:
        with session_factory() as db:
            msg = db.get(Message, message_id)
            if msg is None or not visible_to(source, msg):
                raise HTTPException(404, "message not found")
            if msg.status != "failed":
                raise HTTPException(409, f"only failed messages can be retried (this one is {msg.status})")
            msg.status = "queued"
            msg.add_history("queued", f"manual retry by {source}")
            db.commit()
        background.add_task(send_message, message_id, settings, session_factory)
        return {"id": message_id, "status": "queued"}

    @app.get("/v1/opt-outs")
    def list_opt_outs(source: str = Depends(require_source)) -> list[dict]:
        if source != "admin":
            raise HTTPException(403, "admin key needed")
        with session_factory() as db:
            rows = db.scalars(select(OptOut).where(OptOut.active.is_(True)))
            return [{"phone": r.phone, "reason": r.reason, "since": r.updated_at.isoformat()} for r in rows]

    # --------------------------------------------------------------- webhook
    @app.get("/webhook", response_class=PlainTextResponse)
    def webhook_verify(mode: str = Query("", alias="hub.mode"),
                       token: str = Query("", alias="hub.verify_token"),
                       challenge: str = Query("", alias="hub.challenge")) -> str:
        """Meta calls this once when you save the webhook URL in the developer app."""
        if (mode == "subscribe" and settings.webhook_verify_token
                and hmac.compare_digest(token, settings.webhook_verify_token)):
            return challenge
        raise HTTPException(403, "verification failed")

    @app.post("/webhook")
    async def webhook_receive(request: Request,
                              x_hub_signature_256: str | None = Header(default=None)) -> dict:
        raw = await request.body()
        if settings.app_secret:
            expected = "sha256=" + hmac.new(settings.app_secret.encode(), raw, hashlib.sha256).hexdigest()
            if not x_hub_signature_256 or not hmac.compare_digest(expected, x_hub_signature_256):
                raise HTTPException(401, "bad signature")
        elif settings.mode == "live":
            raise HTTPException(401, "WA_APP_SECRET not configured")
        try:
            body = json.loads(raw or b"{}")
        except ValueError as exc:
            raise HTTPException(400, "invalid JSON") from exc

        counts = {"statuses": 0, "messages": 0}
        with session_factory() as db:
            for entry in body.get("entry", []):
                for change in entry.get("changes", []):
                    value = change.get("value", {})
                    for st in value.get("statuses", []):
                        counts["statuses"] += _apply_status(db, st)
                    for m in value.get("messages", []):
                        counts["messages"] += _record_inbound(db, m)
            db.commit()
        return {"ok": True, **counts}

    def _apply_status(db, st: dict) -> int:
        msg = db.scalar(select(Message).where(Message.wa_message_id == st.get("id")))
        if msg is None:
            return 0
        new = st.get("status", "")
        if new == "failed":
            err = (st.get("errors") or [{}])[0]
            msg.status = "failed"
            msg.error_code = str(err.get("code", ""))
            msg.error_title = err.get("title") or err.get("message")
            msg.error_detail = (err.get("error_data") or {}).get("details")
            msg.add_history("failed", f"webhook: {msg.error_code} {msg.error_title}")
            return 1
        if msg.status in FINAL_STATES:
            return 0
        if STATUS_RANK.get(new, -1) > STATUS_RANK.get(msg.status, -1):
            msg.status = new
            msg.add_history(new, "webhook")
            return 1
        return 0

    def _record_inbound(db, m: dict) -> int:
        wamid = m.get("id", "")
        if not wamid or db.scalar(select(InboundMessage).where(InboundMessage.wa_message_id == wamid)):
            return 0
        msg_type = m.get("type", "")
        if msg_type == "text":
            text = (m.get("text") or {}).get("body", "")
        elif msg_type == "button":
            text = (m.get("button") or {}).get("text", "")
        else:
            text = ""
        phone = m.get("from", "")
        db.add(InboundMessage(wa_message_id=wamid, from_phone=phone, msg_type=msg_type, text=text))

        word = text.strip().strip(".!").lower()
        if phone and word in STOP_WORDS | START_WORDS:
            row = db.get(OptOut, phone) or OptOut(phone=phone)
            row.active = word in STOP_WORDS
            row.reason = f"replied {text.strip()!r}"
            db.add(row)
            log.info("%s %s", mask_phone(phone), "opted out" if row.active else "opted back in")
        return 1

    return app


app = create_app()
