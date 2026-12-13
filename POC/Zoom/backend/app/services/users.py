from __future__ import annotations

import csv
import io
import logging
import re
from pathlib import Path

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..config import AppConfig, Settings
from ..errors import ConflictError, NotFoundError, ValidationError
from ..models import User
from ..schemas import ImportSummary, UserCreate

logger = logging.getLogger(__name__)

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
ALIAS_UNSAFE_RE = re.compile(r"[^a-z0-9._-]+")


def sanitize_alias_local_part(value: str) -> str:
    local = ALIAS_UNSAFE_RE.sub("-", (value or "").strip().lower())
    local = local.strip("-._")
    return local or "user"


def build_alias_email(user_id: str, domain: str, template: str) -> str:
    local = sanitize_alias_local_part(user_id)
    email = template.format(user_id=local, domain=domain).strip().lower()
    if not EMAIL_RE.match(email):
        raise ValidationError(
            f"Generated alias email '{email}' is not valid. "
            "Check ALIAS_EMAIL_DOMAIN and the alias template in config.yaml."
        )
    return email


def resolve_effective_email(
    user: User, settings: Settings, app_config: AppConfig
) -> tuple[str, bool]:
    alias_config = app_config.alias_email
    if user.email and user.email.strip() and not alias_config.always_use_alias:
        email = user.email.strip().lower()
        if not EMAIL_RE.match(email):
            raise ValidationError(f"User {user.user_id} has an invalid email address: {user.email}")
        return email, False

    return (
        build_alias_email(user.user_id, settings.alias_email_domain, alias_config.template),
        True,
    )


def get_user_by_business_id(db: Session, user_id: str) -> User:
    user = db.scalar(select(User).where(User.user_id == user_id))
    if not user:
        raise NotFoundError(f"User {user_id} was not found.")
    return user


def list_users(db: Session, search: str | None = None) -> list[User]:
    stmt = select(User).order_by(User.user_id)
    if search:
        needle = f"%{search.strip().lower()}%"
        stmt = stmt.where(
            func.lower(User.user_id).like(needle)
            | func.lower(User.first_name).like(needle)
            | func.lower(func.coalesce(User.last_name, "")).like(needle)
            | func.lower(func.coalesce(User.email, "")).like(needle)
            | func.lower(func.coalesce(User.department, "")).like(needle)
        )
    return list(db.scalars(stmt).all())


def create_user(db: Session, payload: UserCreate) -> User:
    user_id = payload.user_id.strip()
    if not user_id:
        raise ValidationError("user_id is required.")
    existing = db.scalar(select(User).where(User.user_id == user_id))
    if existing:
        raise ConflictError(f"User {user_id} already exists.")

    email = payload.email.strip().lower() if payload.email and payload.email.strip() else None
    if email and not EMAIL_RE.match(email):
        raise ValidationError(f"'{payload.email}' is not a valid email address.")

    user = User(
        user_id=user_id,
        first_name=payload.first_name.strip(),
        last_name=_clean_optional(payload.last_name),
        email=email,
        phone=_clean_optional(payload.phone),
        department=_clean_optional(payload.department),
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _clean_optional(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    return cleaned or None


def _normalise_header(row: dict[str, str | None]) -> dict[str, str]:
    return {(key or "").strip().lower(): (value or "").strip() for key, value in row.items()}


def import_users_csv(db: Session, content: bytes) -> ImportSummary:
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise ValidationError("CSV must be UTF-8 encoded.") from exc

    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames:
        raise ValidationError("CSV is empty or missing a header row.")

    headers = {name.strip().lower() for name in reader.fieldnames if name}
    if "user_id" not in headers or "first_name" not in headers:
        raise ValidationError("CSV must include 'user_id' and 'first_name' columns.")

    summary = ImportSummary()

    for line_number, raw_row in enumerate(reader, start=2):
        row = _normalise_header(raw_row)
        user_id = row.get("user_id", "")
        first_name = row.get("first_name", "")

        if not user_id and not first_name:
            summary.skipped += 1
            continue
        if not user_id or not first_name:
            summary.skipped += 1
            summary.errors.append(f"Line {line_number}: user_id and first_name are required.")
            continue

        email = row.get("email") or None
        if email and not EMAIL_RE.match(email.lower()):
            summary.skipped += 1
            summary.errors.append(f"Line {line_number}: invalid email '{email}'.")
            continue

        existing = db.scalar(select(User).where(User.user_id == user_id))
        if existing:
            existing.first_name = first_name
            existing.last_name = _clean_optional(row.get("last_name"))
            existing.email = email.lower() if email else None
            existing.phone = _clean_optional(row.get("phone"))
            existing.department = _clean_optional(row.get("department"))
            summary.updated += 1
        else:
            db.add(
                User(
                    user_id=user_id,
                    first_name=first_name,
                    last_name=_clean_optional(row.get("last_name")),
                    email=email.lower() if email else None,
                    phone=_clean_optional(row.get("phone")),
                    department=_clean_optional(row.get("department")),
                )
            )
            summary.created += 1

    try:
        db.commit()
    except Exception:
        db.rollback()
        raise

    return summary


def seed_users_if_empty(db: Session, sample_path: Path) -> None:
    count = db.scalar(select(func.count()).select_from(User)) or 0
    if count or not sample_path.exists():
        return
    try:
        summary = import_users_csv(db, sample_path.read_bytes())
        logger.info(
            "Seeded sample users: %s created, %s updated, %s skipped",
            summary.created,
            summary.updated,
            summary.skipped,
        )
    except Exception:
        db.rollback()
        logger.exception("Could not seed sample users")
