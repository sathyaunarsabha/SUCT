from __future__ import annotations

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
