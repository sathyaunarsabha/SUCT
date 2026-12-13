from __future__ import annotations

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
            "start_time_utc": spec.start_time_utc,
            "duration_minutes": spec.duration_minutes,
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
