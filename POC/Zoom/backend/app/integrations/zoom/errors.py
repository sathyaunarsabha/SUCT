from __future__ import annotations

from typing import Any


class ZoomApiError(Exception):
    """A failure returned by, or while calling, the Zoom API."""

    def __init__(
        self,
        message: str,
        *,
        status_code: int = 502,
        code: str | int | None = None,
        tracking_id: str | None = None,
        details: Any = None,
        upstream_status: int | None = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        # Status returned to our own API clients (Zoom failures are 502s).
        self.status_code = status_code
        # Status Zoom itself returned, when the failure came from an API call.
        self.upstream_status = upstream_status
        self.code = code
        self.tracking_id = tracking_id
        self.details = details

    @classmethod
<<<<<<< HEAD
    def from_response(cls, response: Any, *, path: str | None = None) -> "ZoomApiError":
=======
    def from_response(cls, response: Any) -> "ZoomApiError":
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53
        payload: dict[str, Any] = {}
        try:
            parsed = response.json()
            if isinstance(parsed, dict):
                payload = parsed
        except Exception:
            payload = {}

        message = (
            payload.get("message")
            or response.text
            or f"Zoom API request failed with HTTP {response.status_code}"
        )
<<<<<<< HEAD
        details = dict(payload) if payload else {}
        if path:
            details["path"] = path
=======
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53
        return cls(
            str(message),
            status_code=502,
            code=payload.get("code"),
            tracking_id=response.headers.get("x-zm-trackingid"),
<<<<<<< HEAD
            details=details or None,
=======
            details=payload or None,
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53
            upstream_status=response.status_code,
        )
