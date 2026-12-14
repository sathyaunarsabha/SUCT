"""Donation records (a trimmed version of the PHP table sus_transaction_details)."""

import secrets
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import Boolean, DateTime, Engine, Integer, String, Text, create_engine, inspect, text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker

IST = timezone(timedelta(hours=5, minutes=30))

# Zoom class batches: id saved in the database → name shown to people.
ZOOM_BATCHES = {"pattarai": "Pattarai", "mouna_yogigal": "Mouna Yogigal"}


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_reference() -> str:
    """e.g. SUCT261212153012A1B2C3: 22 characters (Eazypay allows up to 30)."""
    return "SUCT" + datetime.now(IST).strftime("%y%m%d%H%M%S") + secrets.token_hex(3).upper()


class Base(DeclarativeBase):
    pass


class Donation(Base):
    __tablename__ = "donations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    reference: Mapped[str] = mapped_column(String(30), unique=True, index=True, default=new_reference)
    # Lets the donor's browser read this donation's result page; the reference alone isn't enough.
    view_token: Mapped[str] = mapped_column(String(64), default=lambda: secrets.token_urlsafe(18))

    first_name: Mapped[str] = mapped_column(String(50))
    last_name: Mapped[str] = mapped_column(String(48))
    mobile: Mapped[str] = mapped_column(String(10))
    email: Mapped[str] = mapped_column(String(50), default="")
    address: Mapped[str] = mapped_column(String(100))
    description: Mapped[str] = mapped_column(String(100), default="")
    need_80g: Mapped[bool] = mapped_column(Boolean, default=True)
    pan: Mapped[str] = mapped_column(String(10), default="")
    id_type: Mapped[str] = mapped_column(String(20), default="")  # empty for Zoom class fees
    id_number: Mapped[str] = mapped_column(String(20), default="")

    # "donation", or "zoom" = the yearly Zoom class fee (a fee, not a donation: no 80G).
    purpose: Mapped[str] = mapped_column(String(20), default="donation")
    zoom_batch: Mapped[str] = mapped_column(String(30), default="")  # a key of ZOOM_BATCHES

    amt_education: Mapped[int] = mapped_column(Integer, default=0)
    amt_amutha_bhojanam: Mapped[int] = mapped_column(Integer, default=0)
    amt_disaster_relief: Mapped[int] = mapped_column(Integer, default=0)
    amt_others: Mapped[int] = mapped_column(Integer, default=0)
    total: Mapped[int] = mapped_column(Integer)
    pay_mode: Mapped[str] = mapped_column(String(20))

    status: Mapped[str] = mapped_column(String(20), default="Initiated", index=True)  # Initiated/Success/Failed
    status_detail: Mapped[str] = mapped_column(Text, default="")
    response_code: Mapped[str] = mapped_column(String(10), default="")
    icici_unique_ref: Mapped[str] = mapped_column(String(50), default="")
    icici_transaction_date: Mapped[str] = mapped_column(String(30), default="")
    icici_payment_mode: Mapped[str] = mapped_column(String(30), default="")
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    whatsapp_opt_in: Mapped[bool] = mapped_column(Boolean, default=False)
    whatsapp_message_id: Mapped[str] = mapped_column(String(32), default="")
    whatsapp_status: Mapped[str] = mapped_column(String(30), default="")
    whatsapp_error: Mapped[str] = mapped_column(Text, default="")

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    @property
    def zoom_batch_name(self) -> str:
        return ZOOM_BATCHES.get(self.zoom_batch, self.zoom_batch)

    @property
    def categories(self) -> dict[str, int]:
        if self.purpose == "zoom":
            return {f"Zoom class ({self.zoom_batch_name})": self.total}
        return {
            "Education": self.amt_education,
            "Amutha Bhojanam": self.amt_amutha_bhojanam,
            "Disaster Relief": self.amt_disaster_relief,
            "Others": self.amt_others,
        }

    def public_dict(self) -> dict[str, Any]:
        """What the donor's result page may see."""
        return {
            "reference": self.reference,
            "first_name": self.first_name,
            "purpose": self.purpose,
            "zoom_batch": self.zoom_batch_name,
            "total": self.total,
            "categories": {k: v for k, v in self.categories.items() if v},
            "pay_mode": self.pay_mode,
            "status": self.status,
            "status_detail": self.status_detail,
            "paid_at": self.paid_at.isoformat() if self.paid_at else None,
            "whatsapp": {
                "opted_in": self.whatsapp_opt_in,
                "status": self.whatsapp_status,
                "error": self.whatsapp_error,
                "mobile_last4": self.mobile[-4:],
            },
        }

    def admin_dict(self) -> dict[str, Any]:
        d = self.public_dict()
        d.update({
            "name": f"{self.first_name} {self.last_name}",
            "mobile": self.mobile,
            "email": self.email,
            "response_code": self.response_code,
            "icici_unique_ref": self.icici_unique_ref,
            "whatsapp_message_id": self.whatsapp_message_id,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        })
        return d


def make_session_factory(database_url: str) -> sessionmaker:
    connect_args = {"check_same_thread": False} if database_url.startswith("sqlite") else {}
    engine = create_engine(database_url, connect_args=connect_args)
    Base.metadata.create_all(engine)
    add_missing_columns(engine)
    return sessionmaker(bind=engine, expire_on_commit=False)


# Columns added after the first version. create_all() makes new tables but never changes an
# existing one, so an older donations.db gets these added here (a tiny "migration").
NEW_COLUMNS = {
    "purpose": "VARCHAR(20) NOT NULL DEFAULT 'donation'",
    "zoom_batch": "VARCHAR(30) NOT NULL DEFAULT ''",
}


def add_missing_columns(engine: Engine) -> None:
    have = {c["name"] for c in inspect(engine).get_columns("donations")}
    with engine.begin() as conn:
        for name, ddl in NEW_COLUMNS.items():
            if name not in have:
                conn.execute(text(f"ALTER TABLE donations ADD COLUMN {name} {ddl}"))
