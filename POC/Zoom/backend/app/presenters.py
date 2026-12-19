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


def to_browser_join_url(join_url: str) -> str:
    """Convert a Zoom registrant link into a web-client join link.

    Zoom's `/w/` registrant link can hand off to the desktop/mobile app. The app
    uses whatever Zoom account is signed in on that device, so a host testing
    their own link joins as host. The web client (`/wc/`) keeps the registrant
    token and pre-fills the registered name when the browser is not signed in.
    """
    parts = urlsplit(join_url)
    prefix = "/w/"
    if not parts.path.startswith(prefix):
        return join_url

    meeting_id = parts.path[len(prefix):].strip("/").split("/")[0]
    if not meeting_id:
        return join_url

    host = parts.hostname or ""
    if host == "zoom.us" or host.endswith(".zoom.us"):
        netloc = "app.zoom.us"
    else:
        # Keep non-standard domains (for example Zoom for Government) as-is;
        # their `/wc/` web client lives on the same host.
        netloc = parts.netloc

    return urlunsplit(parts._replace(netloc=netloc, path=f"/wc/{meeting_id}/join"))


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
    join_url = join_url_with_display_name(
        participant.join_url, user.first_name, user.last_name
    )
    return ParticipantOut(
        id=participant.id,
        user_id=user.user_id,
        first_name=user.first_name,
        last_name=user.last_name,
        email=user.email,
        registrant_email=participant.registrant_email,
        join_url=join_url,
        browser_join_url=to_browser_join_url(join_url),
        status=participant.status,
        created_at=participant.created_at,
    )
