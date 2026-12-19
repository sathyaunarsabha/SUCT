from __future__ import annotations

from fastapi.testclient import TestClient

from app.presenters import join_url_with_display_name, to_browser_join_url


def _create_meeting(client: TestClient, payload: dict[str, object]) -> dict[str, object]:
    response = client.post("/api/meetings", json=payload)
    assert response.status_code == 201, response.text
    return response.json()


def test_meeting_crud(client: TestClient, meeting_payload: dict[str, object]) -> None:
    meeting = _create_meeting(client, meeting_payload)
    assert meeting["topic"] == "Weekly sync"
    assert meeting["zoom_meeting_id"]
    assert meeting["start_time_utc"] == "2026-12-14T05:00:00Z"

    listing = client.get("/api/meetings")
    assert listing.status_code == 200
    assert any(item["id"] == meeting["id"] for item in listing.json())

    updated = client.patch(
        f"/api/meetings/{meeting['id']}",
        json={"topic": "Weekly sync (updated)", "duration_minutes": 60},
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["topic"] == "Weekly sync (updated)"
    assert updated.json()["duration_minutes"] == 60

    deleted = client.delete(f"/api/meetings/{meeting['id']}")
    assert deleted.status_code == 204
    assert client.get(f"/api/meetings/{meeting['id']}").status_code == 404


def test_create_meeting_rejects_bad_timezone(
    client: TestClient, meeting_payload: dict[str, object]
) -> None:
    payload = {**meeting_payload, "timezone": "Mars/Olympus"}
    response = client.post("/api/meetings", json=payload)
    assert response.status_code == 422


def test_add_and_remove_participants(
    client: TestClient, meeting_payload: dict[str, object]
) -> None:
    meeting = _create_meeting(client, meeting_payload)
    meeting_id = meeting["id"]

    added = client.post(
        f"/api/meetings/{meeting_id}/participants",
        json={"user_ids": ["1001", "1002"]},
    )
    assert added.status_code == 200, added.text
    participants = added.json()
    assert len(participants) == 2

    by_user = {item["user_id"]: item for item in participants}
    assert by_user["1002"]["registrant_email"] == "user-1002@alias.example.com"
    assert by_user["1001"]["join_url"] != by_user["1002"]["join_url"]
    assert "un=Asha+Rao" in by_user["1001"]["join_url"]
    assert "un=Vikram+Shah" in by_user["1002"]["join_url"]
    assert by_user["1001"]["browser_join_url"] == by_user["1001"]["join_url"]
    assert all(item["status"] == "approved" for item in participants)

    # Adding again returns the existing mapping rather than a new registrant.
    again = client.post(
        f"/api/meetings/{meeting_id}/participants",
        json={"user_ids": ["1001"]},
    )
    assert again.status_code == 200
    assert again.json()[0]["join_url"] == by_user["1001"]["join_url"]

    listed = client.get(f"/api/meetings/{meeting_id}/participants")
    assert len(listed.json()) == 2

    removed = client.delete(f"/api/meetings/{meeting_id}/participants/1001")
    assert removed.status_code == 204
    remaining = client.get(f"/api/meetings/{meeting_id}/participants").json()
    assert [item["user_id"] for item in remaining] == ["1002"]

    details = client.get(f"/api/meetings/{meeting_id}").json()
    assert details["participant_count"] == 1


def test_add_participants_rejects_unknown_user(
    client: TestClient, meeting_payload: dict[str, object]
) -> None:
    meeting = _create_meeting(client, meeting_payload)
    response = client.post(
        f"/api/meetings/{meeting['id']}/participants",
        json={"user_ids": ["does-not-exist"]},
    )
    assert response.status_code == 404


def test_create_and_search_user(client: TestClient) -> None:
    created = client.post(
        "/api/users",
        json={
            "user_id": "2001",
            "first_name": "Test",
            "last_name": "Person",
            "department": "QA",
        },
    )
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["effective_email"] == "user-2001@alias.example.com"
    assert body["is_alias"] is True

    duplicate = client.post(
        "/api/users",
        json={"user_id": "2001", "first_name": "Test"},
    )
    assert duplicate.status_code == 409

    search = client.get("/api/users", params={"search": "qa"})
    assert search.status_code == 200
    assert any(item["user_id"] == "2001" for item in search.json())


def test_csv_import(client: TestClient) -> None:
    csv_content = (
        "user_id,first_name,last_name,email,phone,department\n"
        "3001,Import,One,import.one@example.com,,Sales\n"
        "3002,Import,Two,,,Sales\n"
        "3003,,MissingFirst,,,\n"
    )
    response = client.post(
        "/api/users/import",
        files={"file": ("users.csv", csv_content, "text/csv")},
    )
    assert response.status_code == 200, response.text
    summary = response.json()
    assert summary["created"] == 2
    assert summary["skipped"] == 1
    assert summary["errors"]

    users = client.get("/api/users", params={"search": "import"}).json()
    by_id = {item["user_id"]: item for item in users}
    assert by_id["3002"]["effective_email"] == "user-3002@alias.example.com"


def test_join_url_display_name_keeps_existing_token() -> None:
    url = join_url_with_display_name(
        "https://zoom.us/w/123?tk=token-value&pwd=pass", "Asha", "Rao"
    )
    assert url == "https://zoom.us/w/123?tk=token-value&pwd=pass&un=Asha+Rao"

    # Never overwrite a name hint that Zoom already supplied.
    again = join_url_with_display_name(url, "Different", "Name")
    assert "un=Asha+Rao" in again
    assert "Different" not in again


def test_browser_join_url_uses_zoom_web_client() -> None:
    url = to_browser_join_url(
        "https://us02web.zoom.us/w/123?tk=token-value&pwd=pass&un=Asha+Rao"
    )
    assert url == (
        "https://app.zoom.us/wc/123/join?tk=token-value&pwd=pass&un=Asha+Rao"
    )

    # Mock and already-browser links are left untouched.
    mock = "https://zoom.mock/j/9000000001/registrant?pwd=mock"
    assert to_browser_join_url(mock) == mock
    assert to_browser_join_url(url) == url
