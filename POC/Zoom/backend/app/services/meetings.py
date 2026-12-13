from __future__ import annotations

from datetime import datetime, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload, selectinload

from ..config import AppConfig, Settings
from ..errors import ConflictError, NotFoundError, ValidationError
from ..integrations.zoom import (
    MeetingSpec,
    MockZoomIntegrator,
    RegistrantSpec,
    ZoomIntegrator,
)
from ..models import Meeting, MeetingParticipant, User
from ..schemas import MeetingCreate, MeetingUpdate
from .users import get_user_by_business_id, resolve_effective_email

ZoomProvider = ZoomIntegrator | MockZoomIntegrator


def parse_start_time(local_start: str, timezone_name: str) -> str:
    try:
        tz = ZoneInfo(timezone_name)
    except ZoneInfoNotFoundError as exc:
        raise ValidationError(f"Unknown timezone '{timezone_name}'.") from exc

    try:
        value = datetime.fromisoformat(local_start.strip())
    except ValueError as exc:
        raise ValidationError(
            "start_time must be an ISO date/time such as 2026-12-14T10:30."
        ) from exc

    if value.tzinfo is None:
        value = value.replace(tzinfo=tz)
    return value.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


class MeetingService:
    def __init__(
        self,
        db: Session,
        integrator: ZoomProvider,
        settings: Settings,
        app_config: AppConfig,
    ) -> None:
        self.db = db
        self.integrator = integrator
        self.settings = settings
        self.app_config = app_config

    # ------------------------------------------------------------------ reads
    def list_meetings(self) -> list[Meeting]:
        stmt = (
            select(Meeting)
            .options(selectinload(Meeting.participants))
            .order_by(Meeting.start_time_utc)
        )
        return list(self.db.scalars(stmt).all())

    def get_meeting(self, meeting_id: str) -> Meeting:
        stmt = (
            select(Meeting)
            .where(Meeting.id == meeting_id)
            .options(selectinload(Meeting.participants))
        )
        meeting = self.db.scalar(stmt)
        if not meeting:
            raise NotFoundError(f"Meeting {meeting_id} was not found.")
        return meeting

    def list_participants(self, meeting_id: str) -> list[MeetingParticipant]:
        self.get_meeting(meeting_id)
        stmt = (
            select(MeetingParticipant)
            .where(MeetingParticipant.meeting_id == meeting_id)
            .options(joinedload(MeetingParticipant.user))
            .order_by(MeetingParticipant.created_at)
        )
        return list(self.db.scalars(stmt).all())

    # ---------------------------------------------------------------- writes
    def create_meeting(self, payload: MeetingCreate) -> Meeting:
        start_utc = parse_start_time(payload.start_time, payload.timezone)
        passcode = payload.passcode or (
            self.app_config.meeting_defaults.passcode if payload.require_passcode else None
        )
        spec = MeetingSpec(
            topic=payload.topic.strip(),
            agenda=payload.agenda,
            start_time_utc=start_utc,
            duration_minutes=payload.duration_minutes,
            timezone=payload.timezone,
            waiting_room=payload.waiting_room,
            join_before_host=payload.join_before_host,
            require_passcode=payload.require_passcode,
            passcode=passcode,
            approval_type=self.app_config.meeting_defaults.approval_type,
            registration_type=self.app_config.meeting_defaults.registration_type,
            send_registration_emails=self.app_config.meeting_defaults.send_registration_emails,
            allow_multiple_devices=self.app_config.meeting_defaults.allow_multiple_devices,
        )
        zoom_meeting = self.integrator.create_meeting(spec)

        meeting = Meeting(
            zoom_meeting_id=str(zoom_meeting.id),
            topic=spec.topic,
            agenda=spec.agenda,
            start_time_utc=spec.start_time_utc,
            duration_minutes=spec.duration_minutes,
            timezone=spec.timezone,
            waiting_room=spec.waiting_room,
            join_before_host=spec.join_before_host,
            require_passcode=spec.require_passcode,
            approval_type=spec.approval_type,
            registration_type=spec.registration_type,
        )
        self.db.add(meeting)
        try:
            self.db.commit()
        except Exception:
            self.db.rollback()
            try:
                self.integrator.delete_meeting(str(zoom_meeting.id))
            except Exception:
                pass
            raise
        self.db.refresh(meeting)
        return meeting

    def update_meeting(self, meeting_id: str, payload: MeetingUpdate) -> Meeting:
        meeting = self.get_meeting(meeting_id)
        data = payload.model_dump(exclude_unset=True)

        topic = data.get("topic", meeting.topic)
        agenda = data.get("agenda", meeting.agenda)
        duration = data.get("duration_minutes", meeting.duration_minutes)
        timezone_name = data.get("timezone", meeting.timezone)
        waiting_room = data.get("waiting_room", meeting.waiting_room)
        join_before_host = data.get("join_before_host", meeting.join_before_host)
        require_passcode = data.get("require_passcode", meeting.require_passcode)
        passcode = data.get("passcode")

        if data.get("start_time") is not None:
            start_utc = parse_start_time(data["start_time"], timezone_name)
        elif timezone_name != meeting.timezone:
            # Preserve the same instant while displaying it in the new timezone.
            current = datetime.fromisoformat(meeting.start_time_utc.replace("Z", "+00:00"))
            start_utc = current.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
            try:
                ZoneInfo(timezone_name)
            except ZoneInfoNotFoundError as exc:
                raise ValidationError(f"Unknown timezone '{timezone_name}'.") from exc
        else:
            start_utc = meeting.start_time_utc

        if not require_passcode:
            passcode = None

        spec = MeetingSpec(
            topic=topic.strip(),
            agenda=agenda,
            start_time_utc=start_utc,
            duration_minutes=duration,
            timezone=timezone_name,
            waiting_room=waiting_room,
            join_before_host=join_before_host,
            require_passcode=require_passcode,
            passcode=passcode,
            approval_type=meeting.approval_type,
            registration_type=meeting.registration_type,
            send_registration_emails=self.app_config.meeting_defaults.send_registration_emails,
            allow_multiple_devices=self.app_config.meeting_defaults.allow_multiple_devices,
        )

        self.integrator.update_meeting(meeting.zoom_meeting_id, spec)

        meeting.topic = spec.topic
        meeting.agenda = spec.agenda
        meeting.start_time_utc = spec.start_time_utc
        meeting.duration_minutes = spec.duration_minutes
        meeting.timezone = spec.timezone
        meeting.waiting_room = spec.waiting_room
        meeting.join_before_host = spec.join_before_host
        meeting.require_passcode = spec.require_passcode
        self.db.commit()
        self.db.refresh(meeting)
        return meeting

    def delete_meeting(self, meeting_id: str) -> None:
        meeting = self.get_meeting(meeting_id)
        self.integrator.delete_meeting(meeting.zoom_meeting_id)
        self.db.delete(meeting)
        self.db.commit()

    # ------------------------------------------------------------ participants
    def add_participants(
        self, meeting_id: str, user_ids: list[str]
    ) -> list[MeetingParticipant]:
        meeting = self.get_meeting(meeting_id)
        unique_ids = list(dict.fromkeys(user_ids))

        users = {
            user.user_id: user
            for user in self.db.scalars(
                select(User).where(User.user_id.in_(unique_ids))
            ).all()
        }
        missing = [user_id for user_id in unique_ids if user_id not in users]
        if missing:
            raise NotFoundError(f"Users not found: {', '.join(missing)}")

        resolved_emails: dict[str, str] = {}
        email_owners: dict[str, str] = {}
        for user_id in unique_ids:
            user = users[user_id]
            email, _ = resolve_effective_email(user, self.settings, self.app_config)
            if email in email_owners:
                raise ConflictError(
                    f"Users {email_owners[email]} and {user.user_id} resolve to the same "
                    f"registrant email ({email}). Please give them distinct emails."
                )
            email_owners[email] = user.user_id
            resolved_emails[user.user_id] = email

        existing_by_user = {p.user_id: p for p in meeting.participants}
        existing_by_email = {p.registrant_email.lower(): p for p in meeting.participants}

        results: list[MeetingParticipant] = []
        for user_id in unique_ids:
            user = users[user_id]
            existing = existing_by_user.get(user.id)
            if existing:
                results.append(existing)
                continue

            email = resolved_emails[user.user_id]
            existing_email = existing_by_email.get(email)
            if existing_email:
                if existing_email.user_id != user.id:
                    raise ConflictError(
                        f"Registrant email {email} is already used by another local user "
                        "in this meeting."
                    )
                results.append(existing_email)
                continue

            registrant = self.integrator.add_registrant(
                meeting.zoom_meeting_id,
                RegistrantSpec(
                    email=email,
                    first_name=user.first_name,
                    last_name=user.last_name,
                ),
                auto_approve=meeting.approval_type == 1,
            )

            participant = MeetingParticipant(
                meeting_id=meeting.id,
                user_id=user.id,
                registrant_email=email,
                zoom_registrant_id=registrant.registrant_id,
                join_url=registrant.join_url,
                status=registrant.status,
            )
            participant.user = user
            participant.meeting = meeting
            self.db.add(participant)
            try:
                self.db.commit()
            except Exception:
                self.db.rollback()
                try:
                    self.integrator.remove_registrant(
                        meeting.zoom_meeting_id, registrant.registrant_id
                    )
                except Exception:
                    pass
                raise

            existing_by_user[user.id] = participant
            existing_by_email[email] = participant
            results.append(participant)

        return results

    def remove_participant(self, meeting_id: str, user_id: str) -> None:
        meeting = self.get_meeting(meeting_id)
        user = get_user_by_business_id(self.db, user_id)
        participant = self.db.scalar(
            select(MeetingParticipant).where(
                MeetingParticipant.meeting_id == meeting.id,
                MeetingParticipant.user_id == user.id,
            )
        )
        if not participant:
            raise NotFoundError(f"User {user_id} is not registered for this meeting.")

        self.integrator.remove_registrant(
            meeting.zoom_meeting_id, participant.zoom_registrant_id
        )
        self.db.delete(participant)
        self.db.commit()
