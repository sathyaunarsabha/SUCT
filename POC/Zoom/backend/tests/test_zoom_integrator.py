from __future__ import annotations

import json

import httpx
import pytest
import respx

from app.config import Settings
from app.integrations.zoom import (
    MeetingSpec,
    RegistrantSpec,
    ZoomApiError,
    ZoomIntegrator,
)


def _settings() -> Settings:
    return Settings(
        zoom_mock=False,
        zoom_account_id="account",
        zoom_client_id="client",
        zoom_client_secret="secret",
        zoom_host_user_id="host@example.com",
        zoom_api_base_url="https://api.zoom.test/v2",
        zoom_oauth_url="https://zoom.test/oauth/token",
    )


def _spec() -> MeetingSpec:
    return MeetingSpec(
        topic="Test meeting",
        agenda="Agenda",
        start_time_utc="2026-12-14T05:00:00Z",
        duration_minutes=120,
        timezone="Asia/Kolkata",
        waiting_room=False,
        require_passcode=True,
        passcode=None,
        approval_type=1,
    )


@pytest.fixture()
def zoom_api():
    with respx.mock(assert_all_called=False) as router:
        router.post("https://zoom.test/oauth/token").mock(
            return_value=httpx.Response(
                200, json={"access_token": "token-123", "expires_in": 3600}
            )
        )
        yield router


def test_create_meeting_payload_and_registration_flow(zoom_api: respx.MockRouter) -> None:
    create_route = zoom_api.post(
        "https://api.zoom.test/v2/users/host@example.com/meetings"
    ).mock(
        return_value=httpx.Response(
            201,
            json={"id": 98765432101, "topic": "Test meeting", "duration": 120},
        )
    )
    add_route = zoom_api.post(
        "https://api.zoom.test/v2/meetings/98765432101/registrants"
    ).mock(
        return_value=httpx.Response(
            201,
            json={
                "registrant_id": "reg-1",
                "id": 98765432101,
                "topic": "Test meeting",
                "status": "approved",
            },
        )
    )
    get_route = zoom_api.get(
        "https://api.zoom.test/v2/meetings/98765432101/registrants/reg-1"
    ).mock(
        return_value=httpx.Response(
            200,
            json={
                "id": "reg-1",
                "email": "user@example.com",
                "status": "approved",
                "join_url": "https://zoom.us/w/98765432101?pwd=abc",
            },
        )
    )

    integrator = ZoomIntegrator(_settings())
    meeting = integrator.create_meeting(_spec())
    assert str(meeting.id) == "98765432101"

    payload = json.loads(create_route.calls.last.request.content)
    assert payload["settings"]["approval_type"] == 1
    assert payload["settings"]["registrants_confirmation_email"] is False
    assert payload["settings"]["registrants_email_notification"] is False
    assert payload["settings"]["waiting_room"] is False
    assert payload["default_password"] is True
    assert "password" not in payload

    registrant = integrator.add_registrant(
        "98765432101",
        RegistrantSpec(email="user@example.com", first_name="Asha"),
        auto_approve=True,
    )
    assert registrant.registrant_id == "reg-1"
    assert registrant.join_url == "https://zoom.us/w/98765432101?pwd=abc"
    assert get_route.called

    add_payload = json.loads(add_route.calls.last.request.content)
    assert add_payload == {
        "email": "user@example.com",
        "first_name": "Asha",
        "auto_approve": True,
    }

    auth_header = add_route.calls.last.request.headers["authorization"]
    assert auth_header == "Bearer token-123"


def test_update_meeting_does_not_regenerate_passcode(zoom_api: respx.MockRouter) -> None:
    update_route = zoom_api.patch(
        "https://api.zoom.test/v2/meetings/123456789"
    ).mock(return_value=httpx.Response(204))

    ZoomIntegrator(_settings()).update_meeting("123456789", _spec())

    payload = json.loads(update_route.calls.last.request.content)
    assert "default_password" not in payload
    assert "password" not in payload
    assert payload["topic"] == "Test meeting"


def test_remove_registrant_treats_zoom_404_as_success(
    zoom_api: respx.MockRouter,
) -> None:
    zoom_api.delete(
        "https://api.zoom.test/v2/meetings/123456789/registrants/reg-gone"
    ).mock(return_value=httpx.Response(404, json={"code": 300, "message": "Not found"}))

    # Should not raise.
    ZoomIntegrator(_settings()).remove_registrant("123456789", "reg-gone")


def test_zoom_errors_keep_upstream_status(zoom_api: respx.MockRouter) -> None:
    zoom_api.post("https://api.zoom.test/v2/users/host@example.com/meetings").mock(
        return_value=httpx.Response(
            400, json={"code": 300, "message": "Invalid meeting payload"}
        )
    )

    with pytest.raises(ZoomApiError) as excinfo:
        ZoomIntegrator(_settings()).create_meeting(_spec())

    assert excinfo.value.status_code == 502
    assert excinfo.value.upstream_status == 400
    assert excinfo.value.message == "Invalid meeting payload"
