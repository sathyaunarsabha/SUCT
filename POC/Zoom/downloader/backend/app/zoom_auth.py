from __future__ import annotations

import threading
import time

import httpx


class ZoomAuthError(RuntimeError):
    pass


class ZoomOAuth:
    def __init__(self, *, account_id: str, client_id: str, client_secret: str, token_url: str, timeout_seconds: float = 30.0):
        self._account_id = account_id
        self._client_id = client_id
        self._client_secret = client_secret
        self._token_url = token_url
        self._timeout = timeout_seconds
        self._access_token: str | None = None
        self._expires_at = 0.0
        self._lock = threading.Lock()

    def configured(self) -> bool:
        return bool(self._account_id and self._client_id and self._client_secret)

    def get_access_token(self, force_refresh: bool = False) -> str:
        with self._lock:
            if not force_refresh and self._access_token and time.time() < self._expires_at - 60:
                return self._access_token
            self._refresh_locked()
            assert self._access_token is not None
            return self._access_token

    def invalidate(self) -> None:
        with self._lock:
            self._access_token = None
            self._expires_at = 0.0

    def _refresh_locked(self) -> None:
        if not self.configured():
            raise ZoomAuthError("Zoom credentials are not configured. Set ZOOM_ACCOUNT_ID/CLIENT_ID/CLIENT_SECRET in POC/Zoom/backend/.env.")
        resp = httpx.post(
            self._token_url,
            params={"grant_type": "account_credentials", "account_id": self._account_id},
            auth=(self._client_id, self._client_secret),
            timeout=self._timeout,
        )
        if resp.status_code >= 400:
            raise ZoomAuthError(f"Zoom OAuth failed ({resp.status_code}): {resp.text[:500]}")
        data = resp.json()
        token = data.get("access_token")
        if not token:
            raise ZoomAuthError("Zoom OAuth response missing access_token")
        self._access_token = str(token)
        self._expires_at = time.time() + int(data.get("expires_in", 3600))
