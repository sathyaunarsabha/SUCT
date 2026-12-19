from __future__ import annotations

from fastapi.testclient import TestClient


def test_health(client: TestClient) -> None:
    response = client.get("/api/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["zoom_mock"] is True


def test_sample_users_are_seeded(client: TestClient) -> None:
    response = client.get("/api/users")
    assert response.status_code == 200
    users = response.json()
    assert len(users) >= 5

    vikram = next(user for user in users if user["user_id"] == "1002")
    assert vikram["email"] is None
    assert vikram["is_alias"] is True
    assert vikram["effective_email"] == "user-1002@alias.example.com"

    asha = next(user for user in users if user["user_id"] == "1001")
    assert asha["is_alias"] is False
    assert asha["effective_email"] == "asha.rao@example.com"


def test_config_exposes_defaults(client: TestClient) -> None:
    response = client.get("/api/config")
    assert response.status_code == 200
    body = response.json()
    assert body["meeting_defaults"]["timezone"] == "Asia/Kolkata"
    assert body["meeting_defaults"]["duration_minutes"] == 120
    assert body["meeting_defaults"]["waiting_room"] is False
