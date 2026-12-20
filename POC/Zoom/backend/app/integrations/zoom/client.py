from __future__ import annotations

import time
from typing import Any

import httpx

from .auth import ZoomOAuth
from .errors import ZoomApiError


class ZoomHttpClient:
    """Small HTTP wrapper with auth, one 401 retry, and 429/5xx backoff."""

    def __init__(
        self,
        oauth: ZoomOAuth,
        *,
        base_url: str,
        timeout_seconds: float = 30.0,
    ) -> None:
        self._oauth = oauth
        self._base_url = base_url.rstrip("/")
        self._client = httpx.Client(timeout=timeout_seconds)

    def request(self, method: str, path: str, **kwargs: Any) -> Any:
        url = f"{self._base_url}{path}"
        extra_headers = dict(kwargs.pop("headers", {}) or {})
        attempts = 0
        refreshed = False

        while True:
            headers = {
                **extra_headers,
                "Authorization": f"Bearer {self._oauth.get_access_token()}",
            }
            response = self._client.request(method, url, headers=headers, **kwargs)

            if response.status_code == 401 and not refreshed:
                self._oauth.invalidate()
                refreshed = True
                continue

            if response.status_code == 429 and attempts < 2:
                retry_after = response.headers.get("Retry-After", "1")
                try:
                    delay = min(float(retry_after), 5.0)
                except ValueError:
                    delay = 1.0
                time.sleep(delay)
                attempts += 1
                continue

            if response.status_code >= 500 and attempts < 2:
                time.sleep(2**attempts)
                attempts += 1
                continue

            if response.status_code >= 400:
<<<<<<< HEAD
                raise ZoomApiError.from_response(response, path=path)
=======
                raise ZoomApiError.from_response(response)
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53

            if response.status_code == 204:
                return None
            if not response.content:
                return None
            return response.json()

    def get(self, path: str, **kwargs: Any) -> Any:
        return self.request("GET", path, **kwargs)

    def post(self, path: str, **kwargs: Any) -> Any:
        return self.request("POST", path, **kwargs)

    def patch(self, path: str, **kwargs: Any) -> Any:
        return self.request("PATCH", path, **kwargs)

    def delete(self, path: str, **kwargs: Any) -> Any:
        return self.request("DELETE", path, **kwargs)

    def close(self) -> None:
        self._client.close()
