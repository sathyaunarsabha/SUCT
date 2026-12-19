from __future__ import annotations

from typing import Any
from urllib.parse import quote

from .client import ZoomHttpClient


def _segment(value: str) -> str:
    return quote(str(value), safe="@._-")


class ZoomRegistrantsAPI:
    def __init__(self, client: ZoomHttpClient) -> None:
        self._client = client

    def add(self, meeting_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        return self._client.post(
            f"/meetings/{_segment(meeting_id)}/registrants",
            json=payload,
        )

    def get(self, meeting_id: str, registrant_id: str) -> dict[str, Any]:
        return self._client.get(
            f"/meetings/{_segment(meeting_id)}/registrants/{_segment(registrant_id)}"
        )

    def list(self, meeting_id: str, page_size: int = 300) -> dict[str, Any]:
        return self._client.get(
            f"/meetings/{_segment(meeting_id)}/registrants",
            params={"page_size": page_size},
        )

    def remove(self, meeting_id: str, registrant_id: str) -> None:
        self._client.delete(
            f"/meetings/{_segment(meeting_id)}/registrants/{_segment(registrant_id)}"
        )
