from __future__ import annotations

import time
from typing import Any

from ...config import Settings
from .auth import ZoomOAuth
from .client import ZoomHttpClient
from .errors import ZoomApiError
from .meetings import ZoomMeetingsAPI
from .registrants import ZoomRegistrantsAPI
from .reports import ZoomReportsAPI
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
            "meeting_authentication": False,
        },
    }
    if spec.require_passcode:
        if spec.passcode:
            payload["password"] = spec.passcode
        elif not updating:
            # Let Zoom generate a passcode when one is required but not specified.
            payload["default_password"] = True
    else:
        # Zoom still assigns a passcode in many account configs; this keeps the
        # request explicit and the payload easy to inspect.
        payload["settings"]["meeting_authentication"] = False

    if updating:
        # Some fields are create-only / unnecessary on update.
        payload.pop("type", None)
    return payload


class ZoomIntegrator:
    """Thin facade over Zoom's meeting and registrant endpoints."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.oauth = ZoomOAuth(
            account_id=settings.zoom_account_id,
            client_id=settings.zoom_client_id,
            client_secret=settings.zoom_client_secret,
            token_url=settings.zoom_oauth_url,
            timeout_seconds=settings.request_timeout_seconds,
        )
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
            if exc.upstream_status == 404:
                return
            raise

    # ------------------------------------------------------------------ registrants

    def add_registrant(
        self, meeting_id: str, spec: RegistrantSpec, *, auto_approve: bool = True
    ) -> ZoomRegistrant:
        payload: dict[str, Any] = {
            "email": spec.email,
            "first_name": spec.first_name,
            "auto_approve": auto_approve,
        }
        if spec.last_name:
            payload["last_name"] = spec.last_name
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

    def remove_registrant(self, meeting_id: str, registrant_id: str) -> None:
        try:
            self.registrants.remove(str(meeting_id), str(registrant_id))
        except ZoomApiError as exc:
            if exc.upstream_status == 404:
                return
            raise

    delete_registrant = remove_registrant

    # ---------------------------------------------------------------------- reports

    def list_past_meetings(self) -> list[dict[str, Any]]:
        return self.reports.list_past_meetings()

    def list_report_meetings(self, *, from_date: str, to_date: str) -> list[dict[str, Any]]:
        return self.reports.list_report_meetings(from_date=from_date, to_date=to_date)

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
