from __future__ import annotations

import time
from typing import Any

from ...config import Settings
from .auth import ZoomOAuth
from .client import ZoomHttpClient
from .errors import ZoomApiError
from .meetings import ZoomMeetingsAPI
from .registrants import ZoomRegistrantsAPI
from .schemas import MeetingSpec, RegistrantSpec, ZoomMeeting, ZoomRegistrant


def build_meeting_payload(spec: MeetingSpec, *, updating: bool = False) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "topic": spec.topic,
        "type": 2,
        "start_time": spec.start_time_utc,
        "duration": spec.duration_minutes,
        "timezone": spec.timezone,
        "agenda": spec.agenda or "",
        "settings": {
            "approval_type": spec.approval_type,
            "registration_type": spec.registration_type,
            "registrants_confirmation_email": spec.send_registration_emails,
            "registrants_email_notification": spec.send_registration_emails,
            "waiting_room": spec.waiting_room,
            "join_before_host": spec.join_before_host,
            "allow_multiple_devices": spec.allow_multiple_devices,
            "mute_upon_entry": True,
            "auto_recording": "none",
            "email_notification": False,
        },
    }
    # On create, optionally ask Zoom to generate a passcode. On update, leave an
    # existing passcode untouched unless a new one is supplied, so registrant
    # join URLs that embed the passcode keep working.
    if not updating:
        payload["default_password"] = bool(spec.require_passcode and not spec.passcode)
    if spec.passcode:
        payload["password"] = spec.passcode
    return payload


class ZoomIntegrator:
    """Facade over the Zoom meeting and registrant APIs."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        oauth = ZoomOAuth(
            account_id=settings.zoom_account_id,
            client_id=settings.zoom_client_id,
            client_secret=settings.zoom_client_secret,
            token_url=settings.zoom_oauth_url,
            timeout_seconds=settings.request_timeout_seconds,
        )
        client = ZoomHttpClient(
            oauth,
            base_url=settings.zoom_api_base_url,
            timeout_seconds=settings.request_timeout_seconds,
        )
        self._meetings = ZoomMeetingsAPI(client, settings.zoom_host_user_id)
        self._registrants = ZoomRegistrantsAPI(client)

    def _require_host(self) -> None:
        if not self._settings.zoom_host_user_id:
            raise ZoomApiError(
                "ZOOM_HOST_USER_ID is not configured. Set the licensed host's email or Zoom user ID.",
                status_code=500,
                code="zoom_host_not_configured",
            )

    def create_meeting(self, spec: MeetingSpec) -> ZoomMeeting:
        self._require_host()
        data = self._meetings.create(build_meeting_payload(spec))
        return ZoomMeeting.model_validate(data)

    def update_meeting(self, meeting_id: str, spec: MeetingSpec) -> None:
        self._require_host()
        self._meetings.update(meeting_id, build_meeting_payload(spec, updating=True))

    def delete_meeting(self, meeting_id: str) -> None:
        self._require_host()
        try:
            self._meetings.delete(meeting_id)
        except ZoomApiError as exc:
            # Treat "already gone" as success, so deleting twice is safe.
            if exc.upstream_status == 404:
                return
            raise

    def add_registrant(
        self,
        meeting_id: str,
        registrant: RegistrantSpec,
        *,
        auto_approve: bool = True,
    ) -> ZoomRegistrant:
        payload = registrant.model_dump(exclude_none=True)
        if auto_approve:
            payload["auto_approve"] = True

        data = self._registrants.add(meeting_id, payload) or {}
        registrant_id = data.get("registrant_id") or data.get("id")
        if not registrant_id:
            raise ZoomApiError(
                "Zoom did not return a registrant ID.",
                status_code=502,
                code="zoom_registrant_id_missing",
                details=data,
            )

        registrant_id = str(registrant_id)
        details = data
        if not data.get("join_url"):
            details = self._get_registrant_with_retry(meeting_id, registrant_id)

        join_url = details.get("join_url") or data.get("join_url")
        status = details.get("status") or data.get("status") or "approved"
        if not join_url:
            raise ZoomApiError(
                "Zoom did not return a join URL for this registrant. "
                "Check that the meeting has registration enabled and the registrant is approved.",
                status_code=502,
                code="zoom_join_url_missing",
                details=details,
            )

        return ZoomRegistrant(
            registrant_id=registrant_id,
            join_url=str(join_url),
            status=str(status),
            email=registrant.email,
        )

    def _get_registrant_with_retry(
        self, meeting_id: str, registrant_id: str, attempts: int = 3
    ) -> dict[str, Any]:
        last_data: dict[str, Any] = {}
        for attempt in range(attempts):
            last_data = self._registrants.get(meeting_id, registrant_id) or {}
            if last_data.get("join_url"):
                return last_data
            if attempt < attempts - 1:
                time.sleep(0.5 * (attempt + 1))
        return last_data

    def get_registrant(self, meeting_id: str, registrant_id: str) -> ZoomRegistrant:
        data = self._registrants.get(meeting_id, registrant_id) or {}
        join_url = data.get("join_url")
        if not join_url:
            raise ZoomApiError(
                "Zoom did not return a join URL for this registrant.",
                status_code=502,
                code="zoom_join_url_missing",
                details=data,
            )
        return ZoomRegistrant(
            registrant_id=str(data.get("id") or registrant_id),
            join_url=str(join_url),
            status=str(data.get("status") or "approved"),
            email=data.get("email"),
        )

    def list_registrants(self, meeting_id: str) -> list[ZoomRegistrant]:
        data = self._registrants.list(meeting_id) or {}
        results: list[ZoomRegistrant] = []
        for item in data.get("registrants", []):
            join_url = item.get("join_url")
            if not join_url:
                continue
            results.append(
                ZoomRegistrant(
                    registrant_id=str(item.get("id") or item.get("registrant_id")),
                    join_url=str(join_url),
                    status=str(item.get("status") or "approved"),
                    email=item.get("email"),
                )
            )
        return results

    def remove_registrant(self, meeting_id: str, registrant_id: str) -> None:
        try:
            self._registrants.remove(meeting_id, registrant_id)
        except ZoomApiError as exc:
            if exc.upstream_status == 404:
                return
            raise
