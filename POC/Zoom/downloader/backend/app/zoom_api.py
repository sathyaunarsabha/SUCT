from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any
from urllib.parse import quote

import httpx

from .zoom_auth import ZoomOAuth


def _enc(value: str) -> str:
    # Zoom meeting UUIDs can contain / or start with //; double-encode is safest.
    return quote(quote(str(value), safe=""), safe="")


@dataclass
class ZoomRecordingFile:
    file_id: str
    meeting_id: str
    meeting_uuid: str
    meeting_topic: str
    meeting_start: str | None
    recording_type: str
    file_extension: str
    file_size: int | None
    download_url: str | None
    play_url: str | None


class ZoomRecordingAPI:
    def __init__(self, oauth: ZoomOAuth, *, base_url: str, timeout_seconds: float = 60.0) -> None:
        self.oauth = oauth
        self.base_url = base_url.rstrip("/")
        self.timeout = timeout_seconds
        self.client = httpx.Client(timeout=timeout_seconds, follow_redirects=True)

    def _headers(self, force_refresh: bool = False) -> dict[str, str]:
        return {"Authorization": f"Bearer {self.oauth.get_access_token(force_refresh=force_refresh)}"}

    def _get(self, path: str, params: dict[str, Any] | None = None) -> dict[str, Any]:
        url = f"{self.base_url}{path}"
        resp = self.client.get(url, params=params, headers=self._headers())
        if resp.status_code == 401:
            self.oauth.invalidate()
            resp = self.client.get(url, params=params, headers=self._headers(force_refresh=True))
        resp.raise_for_status()
        return resp.json()

    def _delete(self, path: str, params: dict[str, Any] | None = None) -> None:
        url = f"{self.base_url}{path}"
        resp = self.client.delete(url, params=params, headers=self._headers())
        if resp.status_code == 401:
            self.oauth.invalidate()
            resp = self.client.delete(url, params=params, headers=self._headers(force_refresh=True))
        if resp.status_code not in (200, 204):
            resp.raise_for_status()

    def list_user_recordings(self, user_id: str, *, from_date: str, to_date: str, page_size: int = 300) -> list[dict[str, Any]]:
        meetings: list[dict[str, Any]] = []
        next_page_token = ""
        while True:
            params: dict[str, Any] = {"from": from_date, "to": to_date, "page_size": page_size}
            if next_page_token:
                params["next_page_token"] = next_page_token
            data = self._get(f"/users/{quote(str(user_id), safe='@._-')}/recordings", params=params)
            meetings.extend(data.get("meetings") or [])
            next_page_token = data.get("next_page_token") or ""
            if not next_page_token:
                break
        return meetings

    def list_all_recordings(self, user_id: str, *, start_date: datetime | None = None, end_date: datetime | None = None) -> list[ZoomRecordingFile]:
        # Zoom recordings API is limited to ~1 month windows.
        end = end_date or datetime.now(timezone.utc)
        start = start_date or (end - timedelta(days=365 * 5))
        cursor = start
        files: list[ZoomRecordingFile] = []
        seen: set[str] = set()
        while cursor < end:
            window_end = min(cursor + timedelta(days=29), end)
            meetings = self.list_user_recordings(
                user_id,
                from_date=cursor.date().isoformat(),
                to_date=window_end.date().isoformat(),
            )
            for meeting in meetings:
                meeting_id = str(meeting.get("id") or "")
                meeting_uuid = str(meeting.get("uuid") or "")
                topic = str(meeting.get("topic") or "Zoom Meeting")
                start_time = meeting.get("start_time")
                for rf in (meeting.get("recording_files") or []):
                    file_id = str(rf.get("id") or "")
                    if not file_id or file_id in seen:
                        continue
                    seen.add(file_id)
                    files.append(
                        ZoomRecordingFile(
                            file_id=file_id,
                            meeting_id=meeting_id,
                            meeting_uuid=meeting_uuid,
                            meeting_topic=topic,
                            meeting_start=start_time,
                            recording_type=str(rf.get("recording_type") or rf.get("file_type") or "recording"),
                            file_extension=str(rf.get("file_extension") or rf.get("file_type") or "").lower(),
                            file_size=rf.get("file_size"),
                            download_url=rf.get("download_url"),
                            play_url=rf.get("play_url"),
                        )
                    )
            cursor = window_end + timedelta(days=1)
        return files

    def get_meeting_recordings(self, meeting_id_or_uuid: str) -> dict[str, Any]:
        return self._get(f"/meetings/{_enc(meeting_id_or_uuid)}/recordings")

    def refresh_download_url(self, meeting_id: str, meeting_uuid: str, file_id: str) -> str | None:
        # Try UUID first (more reliable for some meetings), then meeting id.
        for key in [meeting_uuid, meeting_id]:
            if not key:
                continue
            try:
                data = self.get_meeting_recordings(key)
            except Exception:
                continue
            for rf in (data.get("recording_files") or []):
                if str(rf.get("id") or "") == str(file_id):
                    return rf.get("download_url")
        return None

    def delete_recording_file(self, meeting_id: str, meeting_uuid: str, file_id: str, *, action: str = "trash") -> dict[str, Any]:
        # action=trash moves to trash; action=delete permanently deletes.
        # Try UUID first, then numeric meeting ID. Some Zoom recordings resolve only by UUID.
        last_404: str | None = None
        for key in [meeting_uuid, meeting_id]:
            if not key:
                continue
            url = f"{self.base_url}/meetings/{_enc(key)}/recordings/{_enc(file_id)}"
            resp = self.client.delete(url, params={"action": action}, headers=self._headers())
            if resp.status_code == 401:
                self.oauth.invalidate()
                resp = self.client.delete(url, params={"action": action}, headers=self._headers(force_refresh=True))
            if resp.status_code in (200, 204):
                return {"deleted": True, "id_used": key}
            if resp.status_code == 404:
                last_404 = resp.text[:300]
                continue
            resp.raise_for_status()
        # If Zoom can't find it by either ID, treat as already removed so bulk cleanup can continue.
        return {"deleted": True, "already_missing": True, "note": "Recording file not found in Zoom (may already be deleted).", "detail": last_404}
