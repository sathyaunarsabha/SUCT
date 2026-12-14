"""Sends a queued message to the WhatsApp Cloud API, with retries for temporary errors.

For the POC this runs as a FastAPI background task. In production, use a real queue/worker
(for example a database "outbox" table polled by a worker, or Redis + RQ/Celery) so messages
survive a restart.
"""

import json
import logging
import time
import uuid

import httpx
from sqlalchemy.orm import sessionmaker

from .config import Settings
from .db import FINAL_STATES, Message, OptOut
from .phone import mask_phone

log = logging.getLogger("whatsapp.sender")

# Meta error codes worth retrying (temporary). Everything else fails straight away.
# 131000 something went wrong, 131016 service unavailable, 130429 / 131048 / 131056 rate limits.
RETRYABLE_META_CODES = {131000, 131016, 130429, 131048, 131056, 1, 2}


class SendError(Exception):
    def __init__(self, code: str, title: str, detail: str, retryable: bool):
        super().__init__(f"{code} {title}: {detail}")
        self.code, self.title, self.detail, self.retryable = code, title, detail, retryable


def call_meta(settings: Settings, payload: dict, client: httpx.Client | None = None) -> str:
    """POST one message to Meta. Returns the WhatsApp message id (wamid)."""
    url = f"https://graph.facebook.com/{settings.graph_api_version}/{settings.phone_number_id}/messages"
    headers = {"Authorization": f"Bearer {settings.access_token}"}
    own_client = client is None
    client = client or httpx.Client(timeout=15)
    try:
        resp = client.post(url, json=payload, headers=headers)
    except httpx.HTTPError as exc:
        raise SendError("network", "Network error", str(exc), retryable=True) from exc
    finally:
        if own_client:
            client.close()

    try:
        body = resp.json()
    except ValueError:
        body = {}
    if resp.status_code == 200 and body.get("messages"):
        return body["messages"][0]["id"]

    err = body.get("error", {}) if isinstance(body, dict) else {}
    code = err.get("code")
    title = err.get("error_user_title") or err.get("message") or f"HTTP {resp.status_code}"
    detail = (err.get("error_data") or {}).get("details") or err.get("error_user_msg") or resp.text[:500]
    retryable = resp.status_code >= 500 or resp.status_code == 429 or code in RETRYABLE_META_CODES
    raise SendError(str(code or resp.status_code), str(title), str(detail), retryable)


def send_message(message_id: str, settings: Settings, session_factory: sessionmaker,
                 client: httpx.Client | None = None) -> None:
    """Background job: send one message (dry run or live) and record the result."""
    with session_factory() as db:
        msg = db.get(Message, message_id)
        if msg is None or msg.status in FINAL_STATES or msg.status not in ("queued", "sending"):
            return

        opt_out = db.get(OptOut, msg.to_phone)
        if opt_out and opt_out.active:
            msg.status = "skipped_opted_out"
            msg.add_history("skipped_opted_out", "recipient replied STOP earlier")
            db.commit()
            return

        payload = json.loads(msg.payload_json)

        if settings.mode == "dry_run":
            msg.attempts += 1
            msg.status = "dry_run"
            msg.wa_message_id = f"dryrun.{uuid.uuid4().hex}"
            msg.add_history("dry_run", "WA_MODE=dry_run: not sent to Meta")
            db.commit()
            log.info("[dry run] %s → %s template=%s", msg.event, mask_phone(msg.to_phone), msg.template_name)
            return

        for attempt in range(1, settings.max_attempts + 1):
            msg.status = "sending"
            msg.attempts += 1
            db.commit()
            try:
                wamid = call_meta(settings, payload, client)
            except SendError as exc:
                msg.error_code, msg.error_title, msg.error_detail = exc.code, exc.title, exc.detail
                if exc.retryable and attempt < settings.max_attempts:
                    msg.add_history("retrying", f"attempt {attempt}: {exc.code} {exc.title}")
                    db.commit()
                    time.sleep(settings.retry_base_seconds * (2 ** (attempt - 1)))
                    continue
                msg.status = "failed"
                msg.add_history("failed", f"{exc.code} {exc.title}")
                db.commit()
                log.warning("send failed %s → %s: %s", msg.event, mask_phone(msg.to_phone), exc)
                return
            msg.status = "accepted"
            msg.wa_message_id = wamid
            msg.error_code = msg.error_title = msg.error_detail = None
            msg.add_history("accepted", "Meta accepted the message")
            db.commit()
            log.info("sent %s → %s wamid=%s", msg.event, mask_phone(msg.to_phone), wamid)
            return
