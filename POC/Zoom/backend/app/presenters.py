from __future__ import annotations

from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from .config import AppConfig, Settings
from .models import Meeting, MeetingParticipant, User
from .schemas import MeetingOut, ParticipantOut, UserOut
from .services.users import resolve_effective_email


def join_url_with_display_name(
    join_url: str, first_name: str, last_name: str | None
) -> str:
    """Add Zoom's `un` display-name hint without altering the registration token.

    Zoom registration links already identify the registrant through their `tk`
    token. The extra `un` parameter pre-fills the participant name for guests who
    open the link without being signed in to Zoom.
    """
    name = " ".join(
        part.strip() for part in (first_name, last_name or "") if part.strip()
    )
    if not name:
        return join_url

    parts = urlsplit(join_url)
    query = dict(parse_qsl(parts.query, keep_blank_values=True))
    query.setdefault("un", name)
    return urlunsplit(parts._replace(query=urlencode(query)))


def user_out(user: User, settings: Settings, app_config: AppConfig) -> UserOut:
    effective_email, is_alias = resolve_effective_email(user, settings, app_config)
    return UserOut(
        id=user.id,
        user_id=user.user_id,
        first_name=user.first_name,
        last_name=user.last_name,
        email=user.email,
        effective_email=effective_email,
        is_alias=is_alias,
        phone=user.phone,
        department=user.department,
        created_at=user.created_at,
        updated_at=user.updated_at,
    )


def meeting_out(meeting: Meeting) -> MeetingOut:
    return MeetingOut(
        id=meeting.id,
        zoom_meeting_id=meeting.zoom_meeting_id,
        topic=meeting.topic,
        agenda=meeting.agenda,
        start_time_utc=meeting.start_time_utc,
        duration_minutes=meeting.duration_minutes,
        timezone=meeting.timezone,
        waiting_room=meeting.waiting_room,
        join_before_host=meeting.join_before_host,
        require_passcode=meeting.require_passcode,
        participant_count=len(meeting.participants),
        status=meeting.status,
        created_at=meeting.created_at,
        updated_at=meeting.updated_at,
    )


def participant_out(participant: MeetingParticipant) -> ParticipantOut:
    user = participant.user
    return ParticipantOut(
        id=participant.id,
        user_id=user.user_id,
        first_name=user.first_name,
        last_name=user.last_name,
        email=user.email,
        registrant_email=participant.registrant_email,
        join_url=join_url_with_display_name(
            participant.join_url, user.first_name, user.last_name
        ),
        status=participant.status,
        created_at=participant.created_at,
    )
