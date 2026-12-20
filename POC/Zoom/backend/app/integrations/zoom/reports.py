from __future__ import annotations

from typing import Any
from urllib.parse import quote

from .client import ZoomHttpClient


def _segment(value: str) -> str:
    return quote(str(value), safe="@._-")


def _uuid_segment(value: str) -> str:
    # Zoom meeting UUIDs can contain "/" or start with "//"; double-encode is safest.
    return quote(quote(str(value), safe=""), safe="")


class ZoomReportsAPI:
    def __init__(self, client: ZoomHttpClient, host_user_id: str) -> None:
        self._client = client
        self._host_user_id = host_user_id

    def list_past_meetings(self, *, page_size: int = 300) -> list[dict[str, Any]]:
        """List meetings previously hosted by the configured host user.

        Uses /users/{userId}/meetings?type=previous_meetings. Zoom returns meetings
        from the last ~6 months for this endpoint.
        """
        meetings: list[dict[str, Any]] = []
        next_page_token = ""
        while True:
            params: dict[str, Any] = {"type": "previous_meetings", "page_size": page_size}
            if next_page_token:
                params["next_page_token"] = next_page_token
            data = self._client.get(
                f"/users/{_segment(self._host_user_id)}/meetings",
                params=params,
            )
            meetings.extend(data.get("meetings") or [])
            next_page_token = data.get("next_page_token") or ""
            if not next_page_token:
                break
        return meetings

    def get_past_meeting(self, meeting_id: str) -> dict[str, Any]:
        """Get details for a past meeting instance. Accepts numeric ID or UUID."""
        last_error: Exception | None = None
        candidates: list[str] = []
        raw = str(meeting_id)
        # Try raw-safe segment first (works for normal ids), then double-encoded UUID.
        for candidate in [_segment(raw), _uuid_segment(raw)]:
            if candidate and candidate not in candidates:
                candidates.append(candidate)
        for key in candidates:
            try:
                return self._client.get(f"/past_meetings/{key}")
            except Exception as exc:  # pragma: no cover - fallback path
                last_error = exc
        if last_error:
            raise last_error
        raise RuntimeError("meeting_id is required")

    def list_past_meeting_participants(self, meeting_id: str, *, page_size: int = 300) -> list[dict[str, Any]]:
        """List participants for a past meeting.

        Tries the report endpoint first (richer data, includes email/user_id/duration),
        then falls back to past_meetings participants endpoint.
        """
        last_error: Exception | None = None
        candidates: list[str] = []
        raw = str(meeting_id)
        for candidate in [_uuid_segment(raw), _segment(raw)]:
            if candidate and candidate not in candidates:
                candidates.append(candidate)

        # Report endpoint can require UUID; try encoded candidates.
        for key in candidates:
            report_path = f"/report/meetings/{key}/participants"
            try:
                return self._paged_get(report_path, page_size=page_size, items_key="participants")
            except Exception as exc:
                last_error = exc

        # Fallback endpoint.
        for key in candidates:
            fallback_path = f"/past_meetings/{key}/participants"
            try:
                return self._paged_get(fallback_path, page_size=page_size, items_key="participants")
            except Exception as exc:
                last_error = exc

        if last_error:
            raise last_error
        return []

    def _paged_get(self, path: str, *, page_size: int, items_key: str) -> list[dict[str, Any]]:
        items: list[dict[str, Any]] = []
        next_page_token = ""
        while True:
            params: dict[str, Any] = {"page_size": page_size}
            if next_page_token:
                params["next_page_token"] = next_page_token
            data = self._client.get(path, params=params)
            items.extend(data.get(items_key) or [])
            next_page_token = data.get("next_page_token") or ""
            if not next_page_token:
                break
        return items
