<<<<<<< HEAD
﻿from __future__ import annotations
=======
from __future__ import annotations
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    first_name: str
    last_name: str | None = None
    email: str | None = None
    effective_email: str
    is_alias: bool
    phone: str | None = None
    department: str | None = None
    created_at: datetime
    updated_at: datetime


class UserCreate(BaseModel):
    user_id: str = Field(min_length=1, max_length=64)
    first_name: str = Field(min_length=1, max_length=120)
    last_name: str | None = Field(default=None, max_length=120)
    email: str | None = None
    phone: str | None = Field(default=None, max_length=40)
    department: str | None = Field(default=None, max_length=120)


class MeetingCreate(BaseModel):
    topic: str = Field(min_length=1, max_length=200)
    agenda: str | None = Field(default=None, max_length=2000)
    start_time: str = Field(description="Local date/time, e.g. 2026-12-14T10:30")
    duration_minutes: int = Field(default=120, ge=1, le=1440)
    timezone: str = "Asia/Kolkata"
    waiting_room: bool = False
    join_before_host: bool = False
    require_passcode: bool = True
<<<<<<< HEAD
    passcode: str | None = Field(default=None, min_length=1, max_length=10)
=======
    passcode: str | None = Field(default=None, min_length=4, max_length=10)
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53


class MeetingUpdate(BaseModel):
    topic: str | None = Field(default=None, min_length=1, max_length=200)
    agenda: str | None = Field(default=None, max_length=2000)
    start_time: str | None = None
    duration_minutes: int | None = Field(default=None, ge=1, le=1440)
    timezone: str | None = None
    waiting_room: bool | None = None
    join_before_host: bool | None = None
    require_passcode: bool | None = None
<<<<<<< HEAD
    passcode: str | None = Field(default=None, max_length=10)
=======
    passcode: str | None = Field(default=None, min_length=4, max_length=10)
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53


class MeetingOut(BaseModel):
    id: str
    zoom_meeting_id: str
    topic: str
    agenda: str | None = None
    start_time_utc: str
    duration_minutes: int
    timezone: str
    waiting_room: bool
    join_before_host: bool
    require_passcode: bool
    participant_count: int
    status: str
    created_at: datetime
    updated_at: datetime


<<<<<<< HEAD
=======
class ParticipantAdd(BaseModel):
    user_ids: list[str] = Field(min_length=1, max_length=100)


>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53
class ParticipantOut(BaseModel):
    id: str
    user_id: str
    first_name: str
    last_name: str | None = None
    email: str | None = None
    registrant_email: str
    join_url: str
    browser_join_url: str
    status: str
    created_at: datetime


<<<<<<< HEAD
class ParticipantAdd(BaseModel):
    user_ids: list[str] = Field(min_length=1)


class PastMeetingOut(BaseModel):
    uuid: str | None = None
    id: str
    topic: str
    start_time: str | None = None
    duration: int | None = None
    timezone: str | None = None
    host_id: str | None = None
    source: str | None = None


class AttendanceSessionOut(BaseModel):
    participant_name: str | None = None
    participant_email: str | None = None
    zoom_user_id: str | None = None
    join_time: str | None = None
    leave_time: str | None = None
    duration_seconds: int | None = None
    status: str | None = None


class UniqueAttendeeOut(BaseModel):
    unique_key: str
    participant_name: str | None = None
    participant_email: str | None = None
    zoom_user_id: str | None = None
    total_duration_seconds: int = 0
    join_count: int = 0
    first_join_time: str | None = None
    last_leave_time: str | None = None


class AttendanceReportOut(BaseModel):
    meeting_id: str
    meeting_uuid: str | None = None
    topic: str | None = None
    start_time: str | None = None
    total_participant_sessions: int
    total_unique_attendees: int
    unique_attendees: list[UniqueAttendeeOut]
    sessions: list[AttendanceSessionOut]


class ImportErrorItem(BaseModel):
    row: int | None = None
    message: str
    user_id: str | None = None


=======
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53
class ImportSummary(BaseModel):
    created: int = 0
    updated: int = 0
    skipped: int = 0
<<<<<<< HEAD
    errors: list[str | ImportErrorItem] = Field(default_factory=list)


class HealthOut(BaseModel):

    status: str

    app: str

    version: str

=======
    errors: list[str] = Field(default_factory=list)


class HealthOut(BaseModel):
    status: str
    app: str
    version: str
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53
    zoom_mock: bool


class ConfigOut(BaseModel):
    zoom_mock: bool
    alias_email_domain: str
    meeting_defaults: dict[str, object]
