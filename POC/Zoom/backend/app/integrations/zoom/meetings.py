from __future__ import annotations

from typing import Any
from urllib.parse import quote

from .client import ZoomHttpClient


def _segment(value: str) -> str:
    return quote(str(value), safe="@._-")


class ZoomMeetingsAPI:
    def __init__(self, client: ZoomHttpClient, host_user_id: str) -> None:
        self._client = client
        self._host_user_id = host_user_id

    def create(self, payload: dict[str, Any]) -> dict[str, Any]:
        return self._client.post(
            f"/users/{_segment(self._host_user_id)}/meetings",
            json=payload,
        )

    def get(self, meeting_id: str) -> dict[str, Any]:
        return self._client.get(f"/meetings/{_segment(meeting_id)}")

    def update(self, meeting_id: str, payload: dict[str, Any]) -> None:
        self._client.patch(f"/meetings/{_segment(meeting_id)}", json=payload)

    def delete(self, meeting_id: str) -> None:
        self._client.delete(f"/meetings/{_segment(meeting_id)}")
