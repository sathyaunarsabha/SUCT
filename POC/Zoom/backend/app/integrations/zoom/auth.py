from __future__ import annotations

import threading
import time

import httpx

from .errors import ZoomApiError


class ZoomOAuth:
    """Server-to-Server OAuth token provider with an in-process cache."""

    def __init__(
        self,
        *,
        account_id: str,
        client_id: str,
        client_secret: str,
        token_url: str,
        timeout_seconds: float = 30.0,
    ) -> None:
        self._account_id = account_id
        self._client_id = client_id
        self._client_secret = client_secret
        self._token_url = token_url
        self._timeout = timeout_seconds
        self._access_token: str | None = None
        self._expires_at = 0.0
        self._lock = threading.Lock()

    def get_access_token(self) -> str:
        with self._lock:
            if self._access_token and time.time() < self._expires_at - 60:
                return self._access_token
            self._refresh_locked()
            assert self._access_token is not None
            return self._access_token

    def invalidate(self) -> None:
        with self._lock:
            self._access_token = None
            self._expires_at = 0.0

    def _refresh_locked(self) -> None:
        if not (self._account_id and self._client_id and self._client_secret):
            raise ZoomApiError(
                "Zoom credentials are not configured. Set ZOOM_ACCOUNT_ID, "
                "ZOOM_CLIENT_ID and ZOOM_CLIENT_SECRET, or use ZOOM_MOCK=true.",
                status_code=500,
                code="zoom_not_configured",
            )

        try:
            response = httpx.post(
                self._token_url,
                params={
                    "grant_type": "account_credentials",
                    "account_id": self._account_id,
                },
                auth=(self._client_id, self._client_secret),
                timeout=self._timeout,
            )
        except httpx.HTTPError as exc:
            raise ZoomApiError(
                f"Could not reach Zoom's OAuth endpoint: {exc}",
                status_code=502,
                code="zoom_oauth_unreachable",
            ) from exc

        if response.status_code >= 400:
            raise ZoomApiError.from_response(response)

        data = response.json()
        access_token = data.get("access_token")
        if not access_token:
            raise ZoomApiError(
                "Zoom's OAuth response did not include an access token.",
                status_code=502,
                code="zoom_oauth_invalid_response",
                details=data,
            )

        self._access_token = str(access_token)
        self._expires_at = time.time() + int(data.get("expires_in", 3600))
