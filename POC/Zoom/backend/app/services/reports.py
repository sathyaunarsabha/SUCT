from __future__ import annotations

import csv
import io
import re
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any
from urllib.parse import quote

from ..integrations.zoom import MockZoomIntegrator, ZoomApiError, ZoomIntegrator

ZoomProvider = ZoomIntegrator | MockZoomIntegrator

# Zoom meeting UUIDs are base64-like strings (often with '/' or trailing '==').
# Never echo raw UUIDs in user-facing error messages.
_UUID_PATTERN = re.compile(
    r"(?<![A-Za-z0-9+/])[A-Za-z0-9+_-]{8,}(?:/[A-Za-z0-9+_-]+)+={0,2}"
    r"|(?<![A-Za-z0-9+/])[A-Za-z0-9+/_-]{16,}={1,2}"
)


def _redact_meeting_error(exc: Exception, attempted_ids: list[str]) -> Exception:
    message = str(getattr(exc, "message", exc))
    for candidate in attempted_ids:
        for variant in (candidate, quote(candidate, safe=""), quote(quote(candidate, safe=""), safe="")):
            if variant:
                message = message.replace(variant, "<hidden>")
    message = _UUID_PATTERN.sub("<hidden>", message)
    if isinstance(exc, ZoomApiError):
        return ZoomApiError(
            message,
            status_code=exc.status_code,
            code=exc.code,
            tracking_id=exc.tracking_id,
            upstream_status=exc.upstream_status,
        )
    return type(exc)(message)


def _norm(value: Any) -> str | None:
    if value is None:
        return None
    text = str(value).strip()
    return text or None


def _norm_email(value: Any) -> str | None:
    text = _norm(value)
    return text.lower() if text else None


def _norm_name(value: Any) -> str | None:
    text = _norm(value)
    if not text:
        return None
    return re.sub(r"\s+", " ", text).strip().casefold() or None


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
        # Use previous_meetings (reliable, includes every recurring occurrence) and
        # merge report meetings for the requested window when report scopes exist.
        raw_items: list[dict[str, Any]] = []
        try:
            raw_items = self.zoom.list_past_meetings() or []
        except Exception:
            raw_items = []
        try:
            report_items = self._list_report_meetings_for_months(months=months)
        except Exception:
            report_items = []
        if report_items:
            raw_items = [*raw_items, *report_items]

        report_keys = {
            (_norm(item.get("id")), _norm(item.get("start_time")) or _norm(item.get("end_time")))
            for item in report_items
        }
        normalized: list[dict[str, Any]] = []
        seen: set[str] = set()
        cutoff = datetime.now(timezone.utc).timestamp() - (max(1, months) * 31 * 24 * 60 * 60)
        for item in raw_items:
            meeting_id = _norm(item.get("id")) or _norm(item.get("meeting_id"))
            if not meeting_id:
                continue
            meeting_uuid = _norm(item.get("uuid"))
            start_time = _norm(item.get("start_time")) or _norm(item.get("end_time"))
            # Recurring meetings share one series UUID across all occurrences, so
            # dedupe by (meeting ID, start time) instead of UUID alone.
            dedupe_key = f"{meeting_id}|{start_time or meeting_uuid or ''}"
            if dedupe_key in seen:
                continue
            seen.add(dedupe_key)
            dt = self._parse_time(start_time)
            if dt and dt.timestamp() < cutoff:
                continue
            normalized.append(
                {
                    "id": meeting_id,
                    "topic": _norm(item.get("topic")) or "Untitled meeting",
                    "start_time": start_time,
                    "duration": item.get("duration"),
                    "timezone": _norm(item.get("timezone")),
                    "host_id": _norm(item.get("host_id")) or _norm(item.get("user_id")),
                    "source": _norm(item.get("source")) or ("report" if (meeting_id, start_time) in report_keys else None),
                }
            )
        # Newest first when timestamps parse.
        def sort_key(row: dict[str, Any]) -> str:
            return row.get("start_time") or ""
        normalized.sort(key=sort_key, reverse=True)
        return normalized

    def _list_report_meetings_for_months(self, *, months: int) -> list[dict[str, Any]]:
        end = datetime.now(timezone.utc).date()
        start = (datetime.now(timezone.utc) - timedelta(days=max(1, months) * 31)).date()
        items: list[dict[str, Any]] = []
        cursor = start
        # Zoom report meetings endpoint allows max 1 month range per request.
        while cursor <= end:
            window_end = min(cursor + timedelta(days=30), end)
            try:
                chunk = self.zoom.list_report_meetings(
                    from_date=cursor.isoformat(),
                    to_date=window_end.isoformat(),
                )
            except Exception as exc:
                if "does not contain scopes" in str(getattr(exc, "message", exc)).lower():
                    break
                raise
            items.extend(chunk or [])
            cursor = window_end + timedelta(days=1)
        return items

    def get_attendance_report(
        self,
        meeting_id: str,
        *,
        fallback_meeting_id: str | None = None,
        start_time: str | None = None,
    ) -> dict[str, Any]:
        ids_to_try: list[str] = []
        for candidate in [meeting_id, fallback_meeting_id]:
            norm = _norm(candidate)
            if norm and norm not in ids_to_try:
                ids_to_try.append(norm)
        if not ids_to_try:
            raise ValueError("meeting_id is required")

        # Report scopes give per-instance UUIDs and exact attendance for each
        # occurrence of a recurring meeting, including meetings from the last
        # few days that /users/.../meetings?type=previous_meetings has not listed
        # yet. Resolve the hidden instance UUID from (meeting ID, start time) so
        # no UUID is ever sent to or displayed in the UI.
        instance_item = self._find_report_instance(ids_to_try, start_time)
        attempts: list[tuple[str, dict[str, Any]]] = []
        if instance_item:
            instance_uuid = _norm(instance_item.get("uuid"))
            if instance_uuid:
                attempts.append((instance_uuid, instance_item))
        for candidate in ids_to_try:
            attempts.append((candidate, {}))

        last_error: Exception | None = None
        attempted_ids = [key for key, _ in attempts]
        for candidate, known_item in attempts:
            try:
                details: dict[str, Any] = {}
                if not known_item:
                    try:
                        details = self.zoom.get_past_meeting_details(candidate) or {}
                    except Exception:
                        details = {}
                participants = self.zoom.get_past_meeting_participants(candidate)
                built = self._build_attendance(participants)
                resolved_id = _norm(known_item.get("id")) or _norm(details.get("id")) or (
                    ids_to_try[0] if known_item else candidate
                )
                topic = _norm(known_item.get("topic")) or _norm(details.get("topic"))
                resolved_start = (
                    _norm(known_item.get("start_time"))
                    or _norm(details.get("start_time"))
                    or (_norm(start_time) if known_item else None)
                )
                return {
                    "meeting_id": resolved_id,
                    "topic": topic,
                    "start_time": resolved_start,
                    "total_participant_sessions": len(built.sessions),
                    "total_unique_attendees": len(built.unique_attendees),
                    "unique_attendees": built.unique_attendees,
                    "sessions": built.sessions,
                }
            except Exception as exc:
                last_error = exc
                continue
        assert last_error is not None
        raise _redact_meeting_error(last_error, attempted_ids)

    def _find_report_instance(
        self, meeting_ids: list[str], start_time: str | None
    ) -> dict[str, Any] | None:
        if not start_time:
            return None
        try:
            items = self._list_report_meetings_for_months(months=4)
        except Exception:
            return None
        requested = self._parse_time(start_time)
        wanted_ids = {str(mid).strip() for mid in meeting_ids}
        for item in items:
            if _norm(item.get("id")) not in wanted_ids:
                continue
            item_time = _norm(item.get("start_time"))
            if item_time == start_time or (
                requested and self._parse_time(item_time) == requested
            ):
                return item
        return None

    def build_attendance_csv(self, report: dict[str, Any]) -> str:
        output = io.StringIO()
        writer = csv.writer(output)
        writer.writerow(["# Zoom Attendance Report"])
        writer.writerow(["Meeting ID", report.get("meeting_id", "")])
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
        emails_by_key: dict[str, set[str]] = {}
        zoom_ids_by_key: dict[str, set[str]] = {}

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

            # Dedupe by normalized attendee name. Zoom often assigns different
            # user IDs/emails to the same person (e.g. signed-in host vs registrant),
            # so all sessions with the same display name become one unique attendee.
            unique_key = self._unique_key(name=name, email=email, zoom_user_id=zoom_user_id)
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
            email_set = emails_by_key.setdefault(unique_key, set())
            zoom_set = zoom_ids_by_key.setdefault(unique_key, set())
            if email:
                email_set.add(email)
            if zoom_user_id:
                zoom_set.add(zoom_user_id)

            # Fill missing display name if later sessions have one.
            if not group.get("participant_name") and name:
                group["participant_name"] = name

            group["join_count"] += 1
            if isinstance(duration_seconds, int):
                group["total_duration_seconds"] += duration_seconds
            group["first_join_time"] = self._min_time(group.get("first_join_time"), join_time)
            group["last_leave_time"] = self._max_time(group.get("last_leave_time"), leave_time)

        unique_attendees = list(grouped.values())
        for row in unique_attendees:
            key = row["unique_key"]
            row["participant_email"] = "; ".join(sorted(emails_by_key.get(key, set()))) or None
            row["zoom_user_id"] = "; ".join(sorted(zoom_ids_by_key.get(key, set()))) or None

        # Sort sessions newest join first.
        sessions.sort(key=lambda row: (row.get("join_time") or "", row.get("participant_name") or ""), reverse=True)
        unique_attendees.sort(
            key=lambda row: (
                (row.get("participant_name") or "").casefold(),
                (row.get("participant_email") or "").lower(),
                row.get("unique_key") or "",
            ),
        )
        return AttendanceBuildResult(sessions=sessions, unique_attendees=unique_attendees)

    @staticmethod
    def _unique_key(*, name: str | None, email: str | None, zoom_user_id: str | None) -> str:
        # Dedupe by attendee name first; email/zoom ID are fallbacks for unnamed rows.
        norm_name = _norm_name(name)
        if norm_name:
            return f"name:{norm_name}"
        if email:
            return f"email:{email}"
        if zoom_user_id:
            return f"zoom_user:{zoom_user_id}"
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
