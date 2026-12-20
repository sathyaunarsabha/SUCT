<<<<<<< HEAD
﻿from __future__ import annotations
=======
from __future__ import annotations
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53

from uuid import uuid4

from .errors import ZoomApiError
from .schemas import MeetingSpec, RegistrantSpec, ZoomMeeting, ZoomRegistrant


class MockZoomIntegrator:
    """In-memory stand-in used when ZOOM_MOCK=true.

    It mirrors the real integrator's behavior closely enough for UI work:
    meetings can be created/updated/deleted, registrants get unique approved
    join URLs, and missing meetings/registrants raise ZoomApiError.
    """

    def __init__(self) -> None:
        self._meeting_counter = 9000000000
        self._meetings: dict[str, dict[str, object]] = {}
        self._registrants: dict[str, dict[str, dict[str, object]]] = {}
<<<<<<< HEAD
        self._past_meetings: list[dict[str, object]] = [
            {
                "uuid": "mock-past-uuid-1",
                "id": 9000000001,
                "topic": "Past Weekly Sync (mock)",
                "start_time": "2026-11-01T10:30:00Z",
                "duration": 60,
                "timezone": "Asia/Kolkata",
                "host_id": "mock-host",
            }
        ]
        self._past_participants: dict[str, list[dict[str, object]]] = {
            "9000000001": [
                {
                    "id": "zoom-user-1001",
                    "user_id": "zoom-user-1001",
                    "name": "Asha Rao",
                    "user_email": "asha@example.com",
                    "join_time": "2026-11-01T10:31:00Z",
                    "leave_time": "2026-11-01T11:25:00Z",
                    "duration": 3240,
                    "status": "in_meeting",
                },
                {
                    "id": "zoom-user-1001",
                    "user_id": "zoom-user-1001",
                    "name": "Asha Rao",
                    "user_email": "asha@example.com",
                    "join_time": "2026-11-01T11:26:00Z",
                    "leave_time": "2026-11-01T11:30:00Z",
                    "duration": 240,
                    "status": "in_meeting",
                },
                {
                    "id": "",
                    "user_id": "",
                    "name": "Guest User",
                    "user_email": "guest@example.com",
                    "join_time": "2026-11-01T10:35:00Z",
                    "leave_time": "2026-11-01T11:00:00Z",
                    "duration": 1500,
                    "status": "in_meeting",
                },
            ],
            "mock-past-uuid-1": [],
        }
=======
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53

    def ensure_meeting(self, meeting_id: str) -> None:
        """Register an already-persisted meeting so it still works after a restart."""
        meeting_id = str(meeting_id)
        self._meetings.setdefault(meeting_id, {})
        self._registrants.setdefault(meeting_id, {})

    def create_meeting(self, spec: MeetingSpec) -> ZoomMeeting:
        self._meeting_counter += 1
        meeting_id = str(self._meeting_counter)
        self._meetings[meeting_id] = {
            "topic": spec.topic,
            "agenda": spec.agenda,
<<<<<<< HEAD
            "start_time": spec.start_time_utc,
            "duration": spec.duration_minutes,
=======
            "start_time_utc": spec.start_time_utc,
            "duration_minutes": spec.duration_minutes,
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53
            "timezone": spec.timezone,
        }
        self._registrants[meeting_id] = {}
        return ZoomMeeting(
            id=meeting_id,
            topic=spec.topic,
            start_time=spec.start_time_utc,
            duration=spec.duration_minutes,
            timezone=spec.timezone,
            join_url=f"https://zoom.mock/j/{meeting_id}",
<<<<<<< HEAD
            password=spec.passcode or "mockpwd",
        )

    def get_meeting(self, meeting_id: str) -> ZoomMeeting:
        meeting = self._meeting(meeting_id)
        return ZoomMeeting(
            id=str(meeting_id),
            topic=str(meeting.get("topic") or "Mock meeting"),
            start_time=meeting.get("start_time"),
            duration=meeting.get("duration"),
            timezone=meeting.get("timezone"),
            join_url=f"https://zoom.mock/j/{meeting_id}",
            password="mockpwd",
        )

    def update_meeting(self, meeting_id: str, spec: MeetingSpec) -> None:
        self._meeting(meeting_id)
        self._meetings[str(meeting_id)] = {
            "topic": spec.topic,
            "agenda": spec.agenda,
            "start_time": spec.start_time_utc,
            "duration": spec.duration_minutes,
            "timezone": spec.timezone,
        }

    def delete_meeting(self, meeting_id: str) -> None:
        meeting_id = str(meeting_id)
        self._meetings.pop(meeting_id, None)
        self._registrants.pop(meeting_id, None)

    def add_registrant(self, meeting_id: str, spec: RegistrantSpec) -> ZoomRegistrant:
        self._meeting(meeting_id)
        registrant_id = f"reg-{uuid4().hex[:10]}"
        join_url = (
            f"https://zoom.mock/j/{meeting_id}/registrant/{registrant_id}?pwd=mock"
        )
        record = {
            "registrant_id": registrant_id,
            "email": spec.email,
            "first_name": spec.first_name,
            "last_name": spec.last_name or "",
            "status": "approved",
            "join_url": join_url,
        }
        self._registrants[str(meeting_id)][registrant_id] = record
        return ZoomRegistrant.model_validate(record)

    def get_registrant(self, meeting_id: str, registrant_id: str) -> ZoomRegistrant:
        record = self._registrant(meeting_id, registrant_id)
        return ZoomRegistrant.model_validate(record)

    def list_registrants(self, meeting_id: str) -> list[ZoomRegistrant]:
        self._meeting(meeting_id)
        return [
            ZoomRegistrant.model_validate(item)
            for item in self._registrants[str(meeting_id)].values()
        ]

    def delete_registrant(self, meeting_id: str, registrant_id: str) -> None:
        self._meeting(meeting_id)
        self._registrants[str(meeting_id)].pop(str(registrant_id), None)

    # ---------------------------------------------------------------------- reports

    def list_past_meetings(self) -> list[dict[str, object]]:
        # Include app-created meetings as "past-ish" records too for local testing.
        app_meetings = []
        for meeting_id, data in self._meetings.items():
            app_meetings.append(
                {
                    "uuid": f"mock-uuid-{meeting_id}",
                    "id": meeting_id,
                    "topic": data.get("topic") or "Mock meeting",
                    "start_time": data.get("start_time"),
                    "duration": data.get("duration"),
                    "timezone": data.get("timezone"),
                    "source": "app-local",
                }
            )
        # De-dupe by id while keeping seeded past meetings first.
        seen: set[str] = set()
        result: list[dict[str, object]] = []
        for item in [*self._past_meetings, *app_meetings]:
            key = str(item.get("id") or item.get("uuid"))
            if key in seen:
                continue
            seen.add(key)
            result.append(item)
        return result

    def get_past_meeting_participants(self, meeting_id: str) -> list[dict[str, object]]:
        key = str(meeting_id)
        if key in self._past_participants:
            return list(self._past_participants[key])
        # Default synthetic participants for app-created mock meetings.
        return [
            {
                "id": "mock-participant-1",
                "user_id": "mock-participant-1",
                "name": "Mock Attendee",
                "user_email": "attendee@example.com",
                "join_time": "2026-11-01T10:00:00Z",
                "leave_time": "2026-11-01T10:45:00Z",
                "duration": 2700,
                "status": "in_meeting",
            }
        ]

    def get_past_meeting_details(self, meeting_id: str) -> dict[str, object]:
        for item in self.list_past_meetings():
            if str(item.get("id")) == str(meeting_id) or str(item.get("uuid")) == str(meeting_id):
                return dict(item)
        return {"id": meeting_id}

    def close(self) -> None:
        return None

    # --------------------------------------------------------------------- helpers

    def _meeting(self, meeting_id: str) -> dict[str, object]:
        meeting = self._meetings.get(str(meeting_id))
        if meeting is None:
            raise ZoomApiError(
                f"Mock meeting {meeting_id} was not found.",
                status_code=502,
                upstream_status=404,
                code="mock_meeting_not_found",
            )
        return meeting

    def _registrant(self, meeting_id: str, registrant_id: str) -> dict[str, object]:
        self._meeting(meeting_id)
        record = self._registrants[str(meeting_id)].get(str(registrant_id))
        if record is None:
            raise ZoomApiError(
                f"Mock registrant {registrant_id} was not found.",
                status_code=502,
                upstream_status=404,
                code="mock_registrant_not_found",
            )
        return record
=======
        )

    def update_meeting(self, meeting_id: str, spec: MeetingSpec) -> None:
        if meeting_id not in self._meetings:
            raise ZoomApiError(
                f"Meeting {meeting_id} does not exist.",
                status_code=404,
                code=3001,
            )
        self._meetings[meeting_id].update(
            {
                "topic": spec.topic,
                "agenda": spec.agenda,
                "start_time_utc": spec.start_time_utc,
                "duration_minutes": spec.duration_minutes,
                "timezone": spec.timezone,
            }
        )

    def delete_meeting(self, meeting_id: str) -> None:
        self._meetings.pop(meeting_id, None)
        self._registrants.pop(meeting_id, None)

    def add_registrant(
        self,
        meeting_id: str,
        registrant: RegistrantSpec,
        *,
        auto_approve: bool = True,
    ) -> ZoomRegistrant:
        if meeting_id not in self._meetings:
            raise ZoomApiError(
                f"Meeting {meeting_id} does not exist.",
                status_code=404,
                code=3001,
            )
        registrant_id = f"mock-reg-{uuid4().hex[:12]}"
        join_url = f"https://zoom.mock/j/{meeting_id}/{registrant_id}?pwd=mock"
        self._registrants[meeting_id][registrant_id] = {
            "registrant_id": registrant_id,
            "join_url": join_url,
            "status": "approved",
            "email": registrant.email,
        }
        return ZoomRegistrant(
            registrant_id=registrant_id,
            join_url=join_url,
            status="approved",
            email=registrant.email,
        )

    def get_registrant(self, meeting_id: str, registrant_id: str) -> ZoomRegistrant:
        data = self._registrants.get(meeting_id, {}).get(registrant_id)
        if not data:
            raise ZoomApiError(
                f"Registrant {registrant_id} does not exist.",
                status_code=404,
                code=300,
            )
        return ZoomRegistrant.model_validate(data)

    def list_registrants(self, meeting_id: str) -> list[ZoomRegistrant]:
        return [
            ZoomRegistrant.model_validate(item)
            for item in self._registrants.get(meeting_id, {}).values()
        ]

    def remove_registrant(self, meeting_id: str, registrant_id: str) -> None:
        self._registrants.get(meeting_id, {}).pop(registrant_id, None)
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53
