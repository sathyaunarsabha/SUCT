from __future__ import annotations

import os
import tempfile
from pathlib import Path

import pytest

_TMP_DIR = Path(tempfile.mkdtemp(prefix="zoom-poc-tests-"))
os.environ["DATABASE_URL"] = f"sqlite:///{(_TMP_DIR / 'test.sqlite3').as_posix()}"
os.environ["ZOOM_MOCK"] = "true"
os.environ["SEED_SAMPLE_USERS"] = "true"
os.environ["ALIAS_EMAIL_DOMAIN"] = "alias.example.com"

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402


@pytest.fixture(scope="session")
def client() -> TestClient:
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture()
def meeting_payload() -> dict[str, object]:
    return {
        "topic": "Weekly sync",
        "agenda": "Status updates",
        "start_time": "2026-12-14T10:30",
        "duration_minutes": 120,
        "timezone": "Asia/Kolkata",
        "waiting_room": False,
        "require_passcode": True,
    }
