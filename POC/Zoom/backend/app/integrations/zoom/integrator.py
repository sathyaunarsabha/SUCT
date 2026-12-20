<<<<<<< HEAD
﻿from __future__ import annotations
=======
from __future__ import annotations
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53

import time
from typing import Any

from ...config import Settings
from .auth import ZoomOAuth
from .client import ZoomHttpClient
from .errors import ZoomApiError
from .meetings import ZoomMeetingsAPI
from .registrants import ZoomRegistrantsAPI
<<<<<<< HEAD
from .reports import ZoomReportsAPI
=======
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53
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
<<<<<<< HEAD
            "meeting_authentication": False,
        },
    }
    if spec.require_passcode:
        if spec.passcode:
            payload["password"] = spec.passcode
    else:
        # Zoom still assigns a passcode in many account configs; this keeps the
        # request explicit and the payload easy to inspect.
        payload["settings"]["meeting_authentication"] = False

    if updating:
        # Some fields are create-only / unnecessary on update.
        payload.pop("type", None)
=======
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
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53
    return payload


class ZoomIntegrator:
<<<<<<< HEAD
    """Thin facade over Zoom's meeting and registrant endpoints."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.oauth = ZoomOAuth(
=======
    """Facade over the Zoom meeting and registrant APIs."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        oauth = ZoomOAuth(
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53
            account_id=settings.zoom_account_id,
            client_id=settings.zoom_client_id,
            client_secret=settings.zoom_client_secret,
            token_url=settings.zoom_oauth_url,
            timeout_seconds=settings.request_timeout_seconds,
        )
<<<<<<< HEAD
        self.client = ZoomHttpClient(
            self.oauth,
            base_url=settings.zoom_api_base_url,
            timeout_seconds=settings.request_timeout_seconds,
        )
        self.meetings = ZoomMeetingsAPI(self.client, settings.zoom_host_user_id)
        self.registrants = ZoomRegistrantsAPI(self.client)
        self.reports = ZoomReportsAPI(self.client, settings.zoom_host_user_id)

    def create_meeting(self, spec: MeetingSpec) -> ZoomMeeting:
        data = self.meetings.create(build_meeting_payload(spec))
        return ZoomMeeting.model_validate(data)

    def get_meeting(self, meeting_id: str) -> ZoomMeeting:
        data = self.meetings.get(str(meeting_id))
        return ZoomMeeting.model_validate(data)

    def update_meeting(self, meeting_id: str, spec: MeetingSpec) -> None:
        self.meetings.update(str(meeting_id), build_meeting_payload(spec, updating=True))

    def delete_meeting(self, meeting_id: str) -> None:
        try:
            self.meetings.delete(str(meeting_id))
        except ZoomApiError as exc:
=======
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
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53
            if exc.upstream_status == 404:
                return
            raise

<<<<<<< HEAD
    # ------------------------------------------------------------------ registrants

    def add_registrant(self, meeting_id: str, spec: RegistrantSpec) -> ZoomRegistrant:
        payload = {
            "email": spec.email,
            "first_name": spec.first_name,
            "last_name": spec.last_name or "",
            "auto_approve": True,
        }
        data = self.registrants.add(str(meeting_id), payload)
        # POST usually includes join_url, but we read the registrant record to be
        # explicit and resilient to partial responses.
        registrant_id = str(data.get("registrant_id") or data.get("id") or "")
        join_url = data.get("join_url")
        if registrant_id and not join_url:
            fetched = self.get_registrant(str(meeting_id), registrant_id)
            join_url = fetched.join_url
        if not registrant_id or not join_url:
            raise ZoomApiError(
                "Zoom did not return a registrant_id/join_url for the new registrant.",
                status_code=502,
                code="zoom_registrant_missing_join_url",
                details=data,
            )
        return ZoomRegistrant(
            registrant_id=registrant_id,
            join_url=str(join_url),
            status=str(data.get("status") or "approved"),
            email=data.get("email") or spec.email,
        )

    def get_registrant(self, meeting_id: str, registrant_id: str) -> ZoomRegistrant:
        data = self.registrants.get(str(meeting_id), str(registrant_id))
        return ZoomRegistrant.model_validate(data)

    def list_registrants(self, meeting_id: str) -> list[ZoomRegistrant]:
        registrants: list[ZoomRegistrant] = []
        next_page_token = ""
        while True:
            params: dict[str, Any] = {"page_size": 300}
            if next_page_token:
                params["next_page_token"] = next_page_token
            data = self.client.get(
                f"/meetings/{meeting_id}/registrants",
                params=params,
            )
            for item in data.get("registrants", []):
                # List responses may omit join_url; fill by fetching the record.
                if not item.get("join_url") and item.get("id"):
                    try:
                        item = self.registrants.get(str(meeting_id), str(item["id"]))
                    except ZoomApiError:
                        pass
                registrants.append(ZoomRegistrant.model_validate(item))
            next_page_token = data.get("next_page_token") or ""
            if not next_page_token:
                break
        return registrants

    def delete_registrant(self, meeting_id: str, registrant_id: str) -> None:
        try:
            self.registrants.remove(str(meeting_id), str(registrant_id))
=======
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
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53
        except ZoomApiError as exc:
            if exc.upstream_status == 404:
                return
            raise
<<<<<<< HEAD

    # ---------------------------------------------------------------------- reports

    def list_past_meetings(self) -> list[dict[str, Any]]:
        return self.reports.list_past_meetings()

    def get_past_meeting_participants(self, meeting_id: str) -> list[dict[str, Any]]:
        # Brief retry handles Zoom report generation lag after meeting ends.
        last_error: Exception | None = None
        for attempt in range(3):
            try:
                return self.reports.list_past_meeting_participants(str(meeting_id))
            except ZoomApiError as exc:
                last_error = exc
                # 404/3001 can mean report not ready yet for very recent meetings.
                if exc.upstream_status in (404, 400) and attempt < 2:
                    time.sleep(1 + attempt)
                    continue
                raise
            except Exception as exc:  # pragma: no cover
                last_error = exc
                if attempt < 2:
                    time.sleep(1 + attempt)
                    continue
                raise
        if last_error:  # pragma: no cover
            raise last_error
        return []

    def get_past_meeting_details(self, meeting_id: str) -> dict[str, Any]:
        try:
            return self.reports.get_past_meeting(str(meeting_id))
        except Exception:
            # Details endpoint is optional; participants are the key payload.
            return {}

    def close(self) -> None:
        self.client.close()
=======
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53
