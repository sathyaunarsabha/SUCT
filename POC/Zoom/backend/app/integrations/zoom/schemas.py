from __future__ import annotations

from pydantic import AliasChoices, BaseModel, ConfigDict, Field


class MeetingSpec(BaseModel):
    topic: str
    agenda: str | None = None
    start_time_utc: str
    duration_minutes: int
    timezone: str
    waiting_room: bool = False
    join_before_host: bool = False
    require_passcode: bool = True
    passcode: str | None = None
    approval_type: int = 1
    registration_type: int = 1
    send_registration_emails: bool = False
    allow_multiple_devices: bool = False


class RegistrantSpec(BaseModel):
    email: str
    first_name: str
    last_name: str | None = None


class ZoomMeeting(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: int | str
    topic: str
    start_time: str | None = None
    duration: int | None = None
    timezone: str | None = None
    join_url: str | None = None
    password: str | None = None


class ZoomRegistrant(BaseModel):
    model_config = ConfigDict(extra="ignore", populate_by_name=True)

    # Zoom GET registrant returns "id" while create returns "registrant_id".
    registrant_id: str = Field(validation_alias=AliasChoices("registrant_id", "id"))
    join_url: str
    status: str = "approved"
    email: str | None = None
