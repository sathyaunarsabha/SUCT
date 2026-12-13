from __future__ import annotations

from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from ..dependencies import get_meeting_service
from ..presenters import meeting_out, participant_out
from ..schemas import (
    MeetingCreate,
    MeetingOut,
    MeetingUpdate,
    ParticipantAdd,
    ParticipantOut,
)
from ..services.meetings import MeetingService

router = APIRouter(prefix="/api/meetings", tags=["meetings"])


@router.get("", response_model=list[MeetingOut])
def list_meetings(service: MeetingService = Depends(get_meeting_service)) -> list[MeetingOut]:
    return [meeting_out(meeting) for meeting in service.list_meetings()]


@router.post("", response_model=MeetingOut, status_code=201)
def create_meeting(
    payload: MeetingCreate,
    service: MeetingService = Depends(get_meeting_service),
) -> MeetingOut:
    meeting = service.create_meeting(payload)
    return meeting_out(meeting)


@router.get("/{meeting_id}", response_model=MeetingOut)
def get_meeting(
    meeting_id: str,
    service: MeetingService = Depends(get_meeting_service),
) -> MeetingOut:
    return meeting_out(service.get_meeting(meeting_id))


@router.patch("/{meeting_id}", response_model=MeetingOut)
def update_meeting(
    meeting_id: str,
    payload: MeetingUpdate,
    service: MeetingService = Depends(get_meeting_service),
) -> MeetingOut:
    meeting = service.update_meeting(meeting_id, payload)
    return meeting_out(meeting)


@router.delete("/{meeting_id}", status_code=204)
def delete_meeting(
    meeting_id: str,
    service: MeetingService = Depends(get_meeting_service),
) -> Response:
    service.delete_meeting(meeting_id)
    return Response(status_code=204)


@router.get("/{meeting_id}/participants", response_model=list[ParticipantOut])
def list_participants(
    meeting_id: str,
    service: MeetingService = Depends(get_meeting_service),
) -> list[ParticipantOut]:
    return [participant_out(item) for item in service.list_participants(meeting_id)]


@router.post("/{meeting_id}/participants", response_model=list[ParticipantOut])
def add_participants(
    meeting_id: str,
    payload: ParticipantAdd,
    service: MeetingService = Depends(get_meeting_service),
) -> list[ParticipantOut]:
    participants = service.add_participants(meeting_id, payload.user_ids)
    return [participant_out(item) for item in participants]


@router.delete("/{meeting_id}/participants/{user_id}", status_code=204)
def remove_participant(
    meeting_id: str,
    user_id: str,
    service: MeetingService = Depends(get_meeting_service),
) -> Response:
    service.remove_participant(meeting_id, user_id)
    return Response(status_code=204)
