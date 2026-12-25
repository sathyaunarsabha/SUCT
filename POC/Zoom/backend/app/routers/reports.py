from __future__ import annotations

from fastapi import APIRouter, Depends
from fastapi.responses import PlainTextResponse

from ..dependencies import get_reports_service
from ..schemas import AttendanceReportOut, PastMeetingOut
from ..services.reports import ReportsService

router = APIRouter(prefix="/api/reports", tags=["reports"])


@router.get("/past-meetings", response_model=list[PastMeetingOut])
def list_past_meetings(
    months: int = 4,
    service: ReportsService = Depends(get_reports_service),
) -> list[PastMeetingOut]:
    months = max(1, min(months, 12))
    return [PastMeetingOut.model_validate(item) for item in service.list_past_meetings(months=months)]


@router.get("/attendance", response_model=AttendanceReportOut)
def get_attendance_by_query(
    meeting_id: str,
    fallback_meeting_id: str | None = None,
    start_time: str | None = None,
    service: ReportsService = Depends(get_reports_service),
) -> AttendanceReportOut:
    report = service.get_attendance_report(
        meeting_id, fallback_meeting_id=fallback_meeting_id, start_time=start_time
    )
    return AttendanceReportOut.model_validate(report)


@router.get("/past-meetings/{meeting_id:path}/attendance", response_model=AttendanceReportOut)
def get_past_meeting_attendance(
    meeting_id: str,
    start_time: str | None = None,
    service: ReportsService = Depends(get_reports_service),
) -> AttendanceReportOut:
    report = service.get_attendance_report(meeting_id, start_time=start_time)
    return AttendanceReportOut.model_validate(report)


@router.get("/attendance.csv")
def download_attendance_csv_by_query(
    meeting_id: str,
    fallback_meeting_id: str | None = None,
    start_time: str | None = None,
    service: ReportsService = Depends(get_reports_service),
) -> PlainTextResponse:
    report = service.get_attendance_report(
        meeting_id, fallback_meeting_id=fallback_meeting_id, start_time=start_time
    )
    csv_text = service.build_attendance_csv(report)
    safe_id = "".join(ch for ch in str(meeting_id) if ch.isalnum() or ch in ("-", "_")) or "meeting"
    filename = f"attendance-{safe_id}.csv"
    return PlainTextResponse(
        content=csv_text,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/past-meetings/{meeting_id:path}/attendance.csv")
def download_past_meeting_attendance_csv(
    meeting_id: str,
    start_time: str | None = None,
    service: ReportsService = Depends(get_reports_service),
) -> PlainTextResponse:
    report = service.get_attendance_report(meeting_id, start_time=start_time)
    csv_text = service.build_attendance_csv(report)
    safe_id = "".join(ch for ch in str(meeting_id) if ch.isalnum() or ch in ("-", "_")) or "meeting"
    filename = f"attendance-{safe_id}.csv"
    return PlainTextResponse(
        content=csv_text,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
