from __future__ import annotations

import httpx
import pytest
import respx

from app.config import Settings
from app.integrations.zoom import MockZoomIntegrator, ZoomIntegrator
from app.services.reports import ReportsService
from fastapi.testclient import TestClient


def test_list_past_meetings_mock(client: TestClient) -> None:
    response = client.get("/api/reports/past-meetings")
    assert response.status_code == 200, response.text
    data = response.json()
    assert isinstance(data, list)
    assert len(data) >= 1
    assert any(item["id"] == "9000000001" for item in data)
    first = data[0]
    assert "topic" in first
    assert "id" in first


def test_attendance_report_dedupes_unique_users(client: TestClient) -> None:
    response = client.get("/api/reports/past-meetings/9000000001/attendance")
    assert response.status_code == 200, response.text
    report = response.json()
    assert report["meeting_id"] == "9000000001"
    assert report["total_participant_sessions"] == 3
    # Asha appears twice and should be deduped by zoom user/email identity.
    assert report["total_unique_attendees"] == 2
    attendees = {item["participant_email"]: item for item in report["unique_attendees"]}
    asha = attendees["asha@example.com"]
    assert asha["join_count"] == 2
    assert asha["total_duration_seconds"] == 3480
    assert asha["participant_name"] == "Asha Rao"
    assert asha["zoom_user_id"] == "zoom-user-1001"
    guest = attendees["guest@example.com"]
    assert guest["join_count"] == 1


def test_attendance_csv_download(client: TestClient) -> None:
    response = client.get("/api/reports/past-meetings/9000000001/attendance.csv")
    assert response.status_code == 200, response.text
    assert response.headers["content-type"].startswith("text/csv")
    assert "attachment; filename=" in response.headers.get("content-disposition", "")
    body = response.text
    assert "Unique Attendees" in body
    assert "Participant Sessions" in body
    assert "asha@example.com" in body
    assert "guest@example.com" in body
    assert "Meeting UUID" not in body


@pytest.fixture()
def zoom_api():
    with respx.mock(assert_all_called=False) as router:
        yield router


def test_recurring_occurrences_are_kept_and_attendance_uses_numeric_id(
    zoom_api: respx.MockRouter,
) -> None:
    settings = Settings(
        zoom_mock=False,
        zoom_account_id="account",
        zoom_client_id="client",
        zoom_client_secret="secret",
        zoom_host_user_id="host@example.com",
        zoom_api_base_url="https://api.zoom.test/v2",
        zoom_oauth_url="https://zoom.test/oauth/token",
    )
    zoom_api.post("https://zoom.test/oauth/token").mock(
        return_value=httpx.Response(200, json={"access_token": "token", "expires_in": 3600})
    )
    # Recurring meeting series repeats one UUID across multiple occurrences.
    zoom_api.get("https://api.zoom.test/v2/users/host@example.com/meetings").mock(
        return_value=httpx.Response(
            200,
            json={
                "meetings": [
                    {
                        "id": 123456789,
                        "uuid": "SzR/vwzfThOW/j1n5tsgdA==",
                        "topic": "Recurring class",
                        "start_time": "2026-12-20T14:00:00Z",
                    },
                    {
                        "id": 123456789,
                        "uuid": "SzR/vwzfThOW/j1n5tsgdA==",
                        "topic": "Recurring class",
                        "start_time": "2026-12-19T14:00:00Z",
                    },
                ]
            },
        )
    )
    zoom_api.get("https://api.zoom.test/v2/report/users/host@example.com/meetings").mock(
        return_value=httpx.Response(
            400, json={"code": 200, "message": "Invalid access token, does not contain scopes:[report:read:user:admin]."}
        )
    )
    details = zoom_api.get("https://api.zoom.test/v2/past_meetings/123456789").mock(
        return_value=httpx.Response(
            200,
            json={"id": 123456789, "uuid": "instance-uuid", "topic": "Recurring class", "start_time": "2026-12-19T14:00:00Z"},
        )
    )
    participants = zoom_api.get("https://api.zoom.test/v2/past_meetings/123456789/participants").mock(
        return_value=httpx.Response(
            200,
            json={
                "participants": [
                    {
                        "id": "user-1",
                        "name": "Asha Rao",
                        "user_email": "asha@example.com",
                        "join_time": "2026-12-19T14:00:00Z",
                        "leave_time": "2026-12-19T15:00:00Z",
                        "duration": 3600,
                    }
                ]
            },
        )
    )

    service = ReportsService(ZoomIntegrator(settings))
    meetings = service.list_past_meetings(months=4)
    assert len(meetings) == 2
    assert all("uuid" not in item for item in meetings)

    report = service.get_attendance_report("123456789")
    assert report["total_unique_attendees"] == 1
    assert report["unique_attendees"][0]["participant_email"] == "asha@example.com"
    assert details.called and participants.called
    assert "meeting_uuid" not in report


def test_unique_attendees_dedupe_by_name_across_different_ids() -> None:
    service = ReportsService(MockZoomIntegrator())
    built = service._build_attendance(
        [
            {
                "name": "Asha Rao",
                "user_email": "asha@example.com",
                "user_id": "zoom-user-1001",
                "join_time": "2026-12-23T10:00:00Z",
                "leave_time": "2026-12-23T10:30:00Z",
                "duration": 1800,
            },
            {
                "name": "  asha   rao ",
                "user_email": "asha.personal@gmail.com",
                "user_id": "16778240",
                "join_time": "2026-12-23T11:00:00Z",
                "leave_time": "2026-12-23T11:20:00Z",
                "duration": 1200,
            },
            {
                "name": "Guest User",
                "user_email": "guest@example.com",
                "join_time": "2026-12-23T10:05:00Z",
                "leave_time": "2026-12-23T10:15:00Z",
                "duration": 600,
            },
        ]
    )
    assert len(built.sessions) == 3
    assert len(built.unique_attendees) == 2
    asha = next(row for row in built.unique_attendees if row["participant_name"] == "Asha Rao")
    assert asha["join_count"] == 2
    assert asha["total_duration_seconds"] == 3000
    assert asha["participant_email"] == "asha.personal@gmail.com; asha@example.com"
    assert "16778240" in asha["zoom_user_id"] and "zoom-user-1001" in asha["zoom_user_id"]
    assert asha["first_join_time"] == "2026-12-23T10:00:00Z"
    assert asha["last_leave_time"] == "2026-12-23T11:20:00Z"


def test_recent_meeting_uses_report_instance_for_exact_attendance(
    zoom_api: respx.MockRouter,
) -> None:
    settings = Settings(
        zoom_mock=False,
        zoom_account_id="account",
        zoom_client_id="client",
        zoom_client_secret="secret",
        zoom_host_user_id="host@example.com",
        zoom_api_base_url="https://api.zoom.test/v2",
        zoom_oauth_url="https://zoom.test/oauth/token",
    )
    zoom_api.post("https://zoom.test/oauth/token").mock(
        return_value=httpx.Response(200, json={"access_token": "token", "expires_in": 3600})
    )
    # previous_meetings lags ~3 days, so recent occurrences only appear in reports.
    zoom_api.get("https://api.zoom.test/v2/users/host@example.com/meetings").mock(
        return_value=httpx.Response(200, json={"meetings": []})
    )
    zoom_api.get("https://api.zoom.test/v2/report/users/host@example.com/meetings").mock(
        return_value=httpx.Response(
            200,
            json={
                "meetings": [
                    {
                        "id": 7126610805,
                        "uuid": "NXRkSHk9QR6R+5TX1v1kjw==",
                        "topic": "Recent meeting",
                        "start_time": "2026-12-23T13:35:21Z",
                    }
                ]
            },
        )
    )
    report_participants = zoom_api.get(
        url__regex=r"https://api\.zoom\.test/v2/report/meetings/.+/participants"
    ).mock(
        return_value=httpx.Response(
            200,
            json={
                "participants": [
                    {
                        "name": "Asha Rao",
                        "user_email": "asha@example.com",
                        "user_id": "16778240",
                        "join_time": "2026-12-23T13:35:21Z",
                        "leave_time": "2026-12-23T14:00:00Z",
                        "duration": 1479,
                    },
                    {
                        "name": "asha rao",
                        "user_email": "asha.personal@gmail.com",
                        "user_id": "41dKkmfzSfC6uezR7ReAAQ",
                        "join_time": "2026-12-23T14:05:00Z",
                        "leave_time": "2026-12-23T14:10:00Z",
                        "duration": 300,
                    },
                ]
            },
        )
    )
    numeric_participants = zoom_api.get(
        "https://api.zoom.test/v2/past_meetings/7126610805/participants"
    ).mock(return_value=httpx.Response(404, json={"code": 3001, "message": "Meeting does not exist"}))

    service = ReportsService(ZoomIntegrator(settings))
    report = service.get_attendance_report("7126610805", start_time="2026-12-23T13:35:21Z")
    assert report_participants.called
    assert not numeric_participants.called
    assert report["start_time"] == "2026-12-23T13:35:21Z"
    assert report["total_participant_sessions"] == 2
    assert report["total_unique_attendees"] == 1
    assert report["unique_attendees"][0]["join_count"] == 2
