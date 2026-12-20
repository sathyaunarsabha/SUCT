from __future__ import annotations

import csv
import io
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any

from ..integrations.zoom import MockZoomIntegrator, ZoomIntegrator

ZoomProvider = ZoomIntegrator | MockZoomIntegrator


def _norm(value: Any) -> str | None:
    if value is None:
        return None
    text = str(value).strip()
    return text or None


def _norm_email(value: Any) -> str | None:
    text = _norm(value)
    return text.lower() if text else None


def _duration_seconds(value: Any) -> int | None:
    if value is None or value == "":
        return None
    try:
        # Zoom report duration is usually seconds.
        return max(0, int(float(value)))
    except (TypeError, ValueError):
        return None


@dataclass
class AttendanceBuildResult:
    sessions: list[dict[str, Any]]
    unique_attendees: list[dict[str, Any]]


class ReportsService:
    def __init__(self, zoom: ZoomProvider) -> None:
        self.zoom = zoom

    def list_past_meetings(self, *, months: int = 4) -> list[dict[str, Any]]:
        items = self.zoom.list_past_meetings()
        normalized: list[dict[str, Any]] = []
        seen: set[str] = set()
        cutoff = datetime.now(timezone.utc).timestamp() - (max(1, months) * 31 * 24 * 60 * 60)
        for item in items:
            meeting_id = _norm(item.get("id")) or _norm(item.get("meeting_id")) or _norm(item.get("uuid"))
            if not meeting_id:
                continue
            meeting_uuid = _norm(item.get("uuid"))
            dedupe_key = meeting_uuid or f"{meeting_id}|{_norm(item.get('start_time')) or ''}"
            if dedupe_key in seen:
                continue
            seen.add(dedupe_key)
            start_time = _norm(item.get("start_time"))
            dt = self._parse_time(start_time)
            if dt and dt.timestamp() < cutoff:
                continue
            normalized.append(
                {
                    "uuid": meeting_uuid,
                    "id": meeting_id,
                    "topic": _norm(item.get("topic")) or "Untitled meeting",
                    "start_time": start_time,
                    "duration": item.get("duration"),
                    "timezone": _norm(item.get("timezone")),
                    "host_id": _norm(item.get("host_id")) or _norm(item.get("user_id")),
                    "source": _norm(item.get("source")),
                }
            )
        # Newest first when timestamps parse.
        def sort_key(row: dict[str, Any]) -> str:
            return row.get("start_time") or ""
        normalized.sort(key=sort_key, reverse=True)
        return normalized

    def get_attendance_report(self, meeting_id: str) -> dict[str, Any]:
        details: dict[str, Any] = {}
        try:
            details = self.zoom.get_past_meeting_details(meeting_id) or {}
        except Exception:
            details = {}
        participants = self.zoom.get_past_meeting_participants(meeting_id)
        built = self._build_attendance(participants)
        resolved_id = _norm(details.get("id")) or str(meeting_id)
        return {
            "meeting_id": resolved_id,
            "meeting_uuid": _norm(details.get("uuid")),
            "topic": _norm(details.get("topic")),
            "start_time": _norm(details.get("start_time")),
            "total_participant_sessions": len(built.sessions),
            "total_unique_attendees": len(built.unique_attendees),
            "unique_attendees": built.unique_attendees,
            "sessions": built.sessions,
        }

    def build_attendance_csv(self, report: dict[str, Any]) -> str:
        output = io.StringIO()
        writer = csv.writer(output)
        writer.writerow(["# Zoom Attendance Report"])
        writer.writerow(["Meeting ID", report.get("meeting_id", "")])
        writer.writerow(["Meeting UUID", report.get("meeting_uuid", "") or ""])
        writer.writerow(["Topic", report.get("topic", "") or ""])
        writer.writerow(["Start Time", report.get("start_time", "") or ""])
        writer.writerow(["Total Unique Attendees", report.get("total_unique_attendees", 0)])
        writer.writerow(["Total Participant Sessions", report.get("total_participant_sessions", 0)])
        writer.writerow([])
        writer.writerow(["Unique Attendees"])
        writer.writerow([
            "unique_key",
            "name",
            "email",
            "zoom_user_id",
            "total_duration_seconds",
            "total_duration_minutes",
            "join_count",
            "first_join_time",
            "last_leave_time",
        ])
        for row in report.get("unique_attendees", []):
            total_seconds = int(row.get("total_duration_seconds") or 0)
            writer.writerow([
                row.get("unique_key", ""),
                row.get("participant_name", "") or "",
                row.get("participant_email", "") or "",
                row.get("zoom_user_id", "") or "",
                total_seconds,
                round(total_seconds / 60, 2),
                row.get("join_count", 0),
                row.get("first_join_time", "") or "",
                row.get("last_leave_time", "") or "",
            ])
        writer.writerow([])
        writer.writerow(["Participant Sessions"])
        writer.writerow([
            "name",
            "email",
            "zoom_user_id",
            "join_time",
            "leave_time",
            "duration_seconds",
            "duration_minutes",
            "status",
        ])
        for row in report.get("sessions", []):
            seconds = row.get("duration_seconds")
            minutes = round(seconds / 60, 2) if isinstance(seconds, int) else ""
            writer.writerow([
                row.get("participant_name", "") or "",
                row.get("participant_email", "") or "",
                row.get("zoom_user_id", "") or "",
                row.get("join_time", "") or "",
                row.get("leave_time", "") or "",
                seconds if seconds is not None else "",
                minutes,
                row.get("status", "") or "",
            ])
        return output.getvalue()

    def _build_attendance(self, participants: list[dict[str, Any]]) -> AttendanceBuildResult:
        sessions: list[dict[str, Any]] = []
        grouped: dict[str, dict[str, Any]] = {}

        for item in participants:
            name = _norm(item.get("name") or item.get("participant_name"))
            email = _norm_email(item.get("user_email") or item.get("email") or item.get("participant_user_email"))
            zoom_user_id = _norm(item.get("user_id") or item.get("id") or item.get("participant_user_id"))
            registrant_id = _norm(item.get("registrant_id"))
            participant_user_id = _norm(item.get("participant_user_id"))
            # Zoom report rows sometimes put a stable participant id in id and no user_id.
            # Treat it as an identifier only when it doesn't look like an email/display value.
            candidate_zoom_id = zoom_user_id or participant_user_id or registrant_id
            if not candidate_zoom_id:
                raw_id = _norm(item.get("id"))
                if raw_id and ("@" not in raw_id) and (" " not in raw_id):
                    candidate_zoom_id = raw_id
            zoom_user_id = candidate_zoom_id

            join_time = _norm(item.get("join_time"))
            leave_time = _norm(item.get("leave_time"))
            duration_seconds = _duration_seconds(item.get("duration"))
            status = _norm(item.get("status"))

            session = {
                "participant_name": name,
                "participant_email": email,
                "zoom_user_id": zoom_user_id,
                "join_time": join_time,
                "leave_time": leave_time,
                "duration_seconds": duration_seconds,
                "status": status,
            }
            sessions.append(session)

            unique_key = self._unique_key(email=email, zoom_user_id=zoom_user_id, name=name)
            group = grouped.setdefault(
                unique_key,
                {
                    "unique_key": unique_key,
                    "participant_name": name,
                    "participant_email": email,
                    "zoom_user_id": zoom_user_id,
                    "total_duration_seconds": 0,
                    "join_count": 0,
                    "first_join_time": join_time,
                    "last_leave_time": leave_time,
                },
            )
            # Fill missing identity fields if later sessions have them.
            if not group.get("participant_name") and name:
                group["participant_name"] = name
            if not group.get("participant_email") and email:
                group["participant_email"] = email
            if not group.get("zoom_user_id") and zoom_user_id:
                group["zoom_user_id"] = zoom_user_id

            group["join_count"] += 1
            if isinstance(duration_seconds, int):
                group["total_duration_seconds"] += duration_seconds
            group["first_join_time"] = self._min_time(group.get("first_join_time"), join_time)
            group["last_leave_time"] = self._max_time(group.get("last_leave_time"), leave_time)

        unique_attendees = sorted(
            grouped.values(),
            key=lambda row: (
                (row.get("participant_name") or "").lower(),
                (row.get("participant_email") or "").lower(),
                row.get("unique_key") or "",
            ),
        )

        # Second pass: merge obvious duplicate display names when one row has no email/id.
        # This handles Zoom records where the same person appears as a named participant
        # and also as an unnamed/partial row. We avoid merging same-name rows when both
        # have different explicit identifiers.
        merged: list[dict[str, Any]] = []
        name_index: dict[str, int] = {}
        for row in unique_attendees:
            name_key = (row.get("participant_name") or "").strip().lower()
            email = _norm_email(row.get("participant_email"))
            zid = _norm(row.get("zoom_user_id"))
            if name_key and name_key in name_index:
                target = merged[name_index[name_key]]
                target_email = _norm_email(target.get("participant_email"))
                target_zid = _norm(target.get("zoom_user_id"))
                same_email = bool(email and target_email and email == target_email)
                same_zid = bool(zid and target_zid and zid == target_zid)
                missing_identity = not email and not zid
                target_missing_identity = not target_email and not target_zid
                compatible = same_email or same_zid or missing_identity or target_missing_identity
                conflicting_ids = bool(email and target_email and email != target_email) or bool(zid and target_zid and zid != target_zid)
                if compatible and not conflicting_ids:
                    target["total_duration_seconds"] = int(target.get("total_duration_seconds") or 0) + int(row.get("total_duration_seconds") or 0)
                    target["join_count"] = int(target.get("join_count") or 0) + int(row.get("join_count") or 0)
                    target["first_join_time"] = self._min_time(target.get("first_join_time"), row.get("first_join_time"))
                    target["last_leave_time"] = self._max_time(target.get("last_leave_time"), row.get("last_leave_time"))
                    if not target.get("participant_email") and row.get("participant_email"):
                        target["participant_email"] = row.get("participant_email")
                    if not target.get("zoom_user_id") and row.get("zoom_user_id"):
                        target["zoom_user_id"] = row.get("zoom_user_id")
                    if target.get("unique_key", "").startswith("name:") and not row.get("unique_key", "").startswith("name:"):
                        target["unique_key"] = row["unique_key"]
                    continue
            merged.append(row)
            if name_key and name_key not in name_index:
                name_index[name_key] = len(merged) - 1

        # Sort sessions newest join first.
        sessions.sort(key=lambda row: (row.get("join_time") or "", row.get("participant_name") or ""), reverse=True)
        merged.sort(
            key=lambda row: (
                (row.get("participant_name") or "").lower(),
                (row.get("participant_email") or "").lower(),
                row.get("unique_key") or "",
            ),
        )
        return AttendanceBuildResult(sessions=sessions, unique_attendees=merged)

    @staticmethod
    def _unique_key(*, email: str | None, zoom_user_id: str | None, name: str | None) -> str:
        # Prefer stable identifiers. Email is normalized; Zoom user id next; name fallback.
        if email:
            return f"email:{email}"
        if zoom_user_id:
            return f"zoom_user:{zoom_user_id}"
        if name:
            return f"name:{name.strip().lower()}"
        return "unknown:unknown"

    @staticmethod
    def _parse_time(value: str | None) -> datetime | None:
        if not value:
            return None
        text = value.strip()
        if text.endswith("Z"):
            text = text[:-1] + "+00:00"
        try:
            dt = datetime.fromisoformat(text)
        except ValueError:
            return None
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)

    def _min_time(self, left: str | None, right: str | None) -> str | None:
        return self._pick_time(left, right, min_pick=True)

    def _max_time(self, left: str | None, right: str | None) -> str | None:
        return self._pick_time(left, right, min_pick=False)

    def _pick_time(self, left: str | None, right: str | None, *, min_pick: bool) -> str | None:
        if not left:
            return right
        if not right:
            return left
        ldt = self._parse_time(left)
        rdt = self._parse_time(right)
        if not ldt or not rdt:
            # Fallback lexical compare for ISO-like strings.
            return left if (left <= right) == min_pick else right
        pick = min(ldt, rdt) if min_pick else max(ldt, rdt)
        # Return original format of the selected value where possible.
        chosen = left if pick == ldt else right
        return chosen
