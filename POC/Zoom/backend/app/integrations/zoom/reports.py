from __future__ import annotations

import time
from typing import Any
from urllib.parse import quote

from .client import ZoomHttpClient
from .errors import ZoomApiError


def _segment(value: str) -> str:
    return quote(str(value), safe="@._-")


def _uuid_segment(value: str) -> str:
    # Zoom meeting UUIDs can contain "/" or start with "//"; double-encode is safest.
    return quote(quote(str(value), safe=""), safe="")


def _numeric_id_candidates(meeting_id: str) -> list[str]:
    raw = str(meeting_id).strip()
    compact = raw.replace(" ", "").replace("-", "")
    candidates: list[str] = []
    for candidate in (raw, compact):
        if candidate and candidate.isdigit() and candidate not in candidates:
            candidates.append(candidate)
    return candidates


def _uuid_candidates(meeting_id: str) -> list[str]:
    raw = str(meeting_id).strip()
    candidates: list[str] = []
    # Zoom accepts UUIDs double-encoded when they contain '/' or start with '//'.
    # Also try single-encoded form for compatibility.
    for candidate in (_uuid_segment(raw), _segment(raw), quote(raw, safe="")):
        if candidate and candidate not in candidates:
            candidates.append(candidate)
    return candidates


def _is_missing_scope(exc: Exception) -> bool:
    return isinstance(exc, ZoomApiError) and "does not contain scopes" in str(exc.message).lower()


class ZoomReportsAPI:
    def __init__(self, client: ZoomHttpClient, host_user_id: str) -> None:
        self._client = client
        self._host_user_id = host_user_id
        self._report_meetings_unavailable = False
        self._report_participants_unavailable = False
        self._report_meetings_cache: dict[tuple[str, str], tuple[float, list[dict[str, Any]]]] = {}

    def list_past_meetings(self, *, page_size: int = 300) -> list[dict[str, Any]]:
        """List meetings previously hosted by the configured host user.

        Uses /users/{userId}/meetings?type=previous_meetings. Zoom returns meetings
        from the last ~6 months for this endpoint, including every occurrence of
        recurring meetings.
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

    def list_report_meetings(self, *, from_date: str, to_date: str, page_size: int = 300) -> list[dict[str, Any]]:
        """List past meeting instances from the report endpoint (max 1 month window).

        Requires the report:read:user:admin scope. When missing, records the
        limitation so subsequent calls skip the unavailable endpoint.
        """
        if self._report_meetings_unavailable:
            return []
        cache_key = (from_date, to_date)
        cached = self._report_meetings_cache.get(cache_key)
        if cached and time.monotonic() - cached[0] < 300:
            return cached[1]
        meetings: list[dict[str, Any]] = []
        next_page_token = ""
        while True:
            params: dict[str, Any] = {
                "from": from_date,
                "to": to_date,
                "type": "past",
                "page_size": page_size,
            }
            if next_page_token:
                params["next_page_token"] = next_page_token
            try:
                data = self._client.get(
                    f"/report/users/{_segment(self._host_user_id)}/meetings",
                    params=params,
                )
            except Exception as exc:
                if _is_missing_scope(exc):
                    self._report_meetings_unavailable = True
                raise
            meetings.extend(data.get("meetings") or [])
            next_page_token = data.get("next_page_token") or ""
            if not next_page_token:
                break
        self._report_meetings_cache[cache_key] = (time.monotonic(), meetings)
        return meetings

    def get_past_meeting(self, meeting_id: str) -> dict[str, Any]:
        """Get details for a past meeting. Accepts numeric ID or instance UUID.

        For recurring meetings, previous_meetings returns a series UUID that
        /past_meetings/{uuid} rejects with 404, while the numeric meeting ID
        resolves to the most recent instance. Try numeric IDs first.
        """
        last_error: Exception | None = None
        candidates = [*_numeric_id_candidates(meeting_id), *_uuid_candidates(meeting_id)]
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

        Order matters:
        1. /past_meetings/{numericId}/participants works with standard meeting
           scopes and returns full participant records (email, user_id, duration).
        2. /report/meetings/{instanceUUID}/participants gives per-instance
           attendance when report scopes are enabled.
        3. UUID-based /past_meetings/{uuid}/participants as a last fallback.
        """
        last_error: Exception | None = None
        numeric_ids = _numeric_id_candidates(meeting_id)
        uuid_keys = _uuid_candidates(meeting_id)

        for key in numeric_ids:
            try:
                return self._paged_get(
                    f"/past_meetings/{key}/participants", page_size=page_size, items_key="participants"
                )
            except Exception as exc:
                last_error = exc

        if not self._report_participants_unavailable:
            for key in uuid_keys:
                try:
                    return self._paged_get(
                        f"/report/meetings/{key}/participants", page_size=page_size, items_key="participants"
                    )
                except Exception as exc:
                    last_error = exc
                    if _is_missing_scope(exc):
                        self._report_participants_unavailable = True
                        break

        for key in uuid_keys:
            try:
                return self._paged_get(
                    f"/past_meetings/{key}/participants", page_size=page_size, items_key="participants"
                )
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
