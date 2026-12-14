"""Database tables for the WhatsApp service (SQLite for the POC; any SQLAlchemy URL works)."""

import json
import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import (
    Boolean,
    DateTime,
    Integer,
    String,
    Text,
    UniqueConstraint,
    create_engine,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass


# Order of delivery states. A webhook can arrive late or out of order, so a message only moves
# forward ("read" is never overwritten by a late "delivered"). "failed" can replace any of them.
STATUS_RANK = {
    "queued": 0,
    "sending": 1,
    "accepted": 2,  # Meta's API took the message (HTTP 200)
    "dry_run": 2,
    "sent": 3,
    "delivered": 4,
    "read": 5,
}
FINAL_STATES = {"failed", "skipped_opted_out"}


class Message(Base):
    __tablename__ = "messages"
    __table_args__ = (UniqueConstraint("source", "event", "idempotency_key", name="uq_idempotency"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=lambda: uuid.uuid4().hex)
    source: Mapped[str] = mapped_column(String(50), index=True)
    event: Mapped[str] = mapped_column(String(100))
    idempotency_key: Mapped[str] = mapped_column(String(100))
    to_phone: Mapped[str] = mapped_column(String(20), index=True)
    template_name: Mapped[str] = mapped_column(String(100))
    language: Mapped[str] = mapped_column(String(20))
    payload_json: Mapped[str] = mapped_column(Text)  # exactly what is (or would be) sent to Meta
    status: Mapped[str] = mapped_column(String(30), default="queued", index=True)
    wa_message_id: Mapped[str | None] = mapped_column(String(200), index=True, nullable=True)
    error_code: Mapped[str | None] = mapped_column(String(20), nullable=True)
    error_title: Mapped[str | None] = mapped_column(String(200), nullable=True)
    error_detail: Mapped[str | None] = mapped_column(Text, nullable=True)
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    history_json: Mapped[str] = mapped_column(Text, default="[]")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    def add_history(self, status: str, note: str = "") -> None:
        history = json.loads(self.history_json or "[]")
        history.append({"status": status, "at": utcnow().isoformat(), "note": note})
        self.history_json = json.dumps(history)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "source": self.source,
            "event": self.event,
            "idempotency_key": self.idempotency_key,
            "to": self.to_phone,
            "template": self.template_name,
            "language": self.language,
            "status": self.status,
            "wa_message_id": self.wa_message_id,
            "error": (
                {"code": self.error_code, "title": self.error_title, "detail": self.error_detail}
                if self.error_code or self.error_title
                else None
            ),
            "attempts": self.attempts,
            "history": json.loads(self.history_json or "[]"),
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class OptOut(Base):
    """Numbers that replied STOP. Nothing is sent to them until they reply START."""

    __tablename__ = "opt_outs"

    phone: Mapped[str] = mapped_column(String(20), primary_key=True)
    reason: Mapped[str] = mapped_column(String(200), default="")
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class InboundMessage(Base):
    """Messages people send back to the Trust's number (kept so staff can see replies)."""

    __tablename__ = "inbound_messages"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    wa_message_id: Mapped[str] = mapped_column(String(200), unique=True)
    from_phone: Mapped[str] = mapped_column(String(20), index=True)
    msg_type: Mapped[str] = mapped_column(String(30))
    text: Mapped[str] = mapped_column(Text, default="")
    received_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


def make_session_factory(database_url: str) -> sessionmaker:
    connect_args = {"check_same_thread": False} if database_url.startswith("sqlite") else {}
    engine = create_engine(database_url, connect_args=connect_args)
    Base.metadata.create_all(engine)
    return sessionmaker(bind=engine, expire_on_commit=False)
