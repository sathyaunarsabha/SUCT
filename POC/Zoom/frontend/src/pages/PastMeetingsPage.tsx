import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'

import { api } from '../api'
import { errorMessage } from '../utils'

function formatMaybeDate(value?: string | null): string {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

function formatDurationSeconds(totalSeconds?: number | null): string {
  if (totalSeconds === null || totalSeconds === undefined) return '-'
  const seconds = Math.max(0, Math.floor(totalSeconds))
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const rem = seconds % 60
  if (hours > 0) return `${hours}h ${minutes}m`
  if (minutes > 0) return `${minutes}m ${rem}s`
  return `${rem}s`
}

type Attendee = {
  unique_key: string
  participant_name?: string | null
  participant_email?: string | null
  zoom_user_id?: string | null
  total_duration_seconds: number
  join_count: number
  first_join_time?: string | null
  last_leave_time?: string | null
}

function mergeAttendeesForDisplay(rows: Attendee[]): Attendee[] {
  const merged: Attendee[] = []
  const byKey = new Map<string, number>()
  const byName = new Map<string, number>()
  const norm = (v?: string | null) => (v || '').trim().toLowerCase()

  for (const row of rows) {
    const key = norm(row.unique_key)
    if (key && byKey.has(key)) {
      const idx = byKey.get(key)!
      const t = merged[idx]
      t.total_duration_seconds += row.total_duration_seconds || 0
      t.join_count += row.join_count || 0
      if (!t.participant_name && row.participant_name) t.participant_name = row.participant_name
      if (!t.participant_email && row.participant_email) t.participant_email = row.participant_email
      if (!t.zoom_user_id && row.zoom_user_id) t.zoom_user_id = row.zoom_user_id
      if (!t.first_join_time || (row.first_join_time && row.first_join_time < t.first_join_time)) t.first_join_time = row.first_join_time
      if (!t.last_leave_time || (row.last_leave_time && row.last_leave_time > t.last_leave_time)) t.last_leave_time = row.last_leave_time
      continue
    }

    const name = norm(row.participant_name)
    const email = norm(row.participant_email)
    const zid = norm(row.zoom_user_id)
    if (name && byName.has(name)) {
      const idx = byName.get(name)!
      const t = merged[idx]
      const tEmail = norm(t.participant_email)
      const tZid = norm(t.zoom_user_id)
      const conflict = (email && tEmail && email !== tEmail) || (zid && tZid && zid !== tZid)
      const compatible = !conflict && (!!email || !!zid || (!tEmail && !tZid) || (!email && !zid))
      if (compatible) {
        t.total_duration_seconds += row.total_duration_seconds || 0
        t.join_count += row.join_count || 0
        if (!t.participant_name && row.participant_name) t.participant_name = row.participant_name
        if (!t.participant_email && row.participant_email) t.participant_email = row.participant_email
        if (!t.zoom_user_id && row.zoom_user_id) t.zoom_user_id = row.zoom_user_id
        if (!t.first_join_time || (row.first_join_time && row.first_join_time < t.first_join_time)) t.first_join_time = row.first_join_time
        if (!t.last_leave_time || (row.last_leave_time && row.last_leave_time > t.last_leave_time)) t.last_leave_time = row.last_leave_time
        if (t.unique_key.startsWith('name:') && !row.unique_key.startsWith('name:')) t.unique_key = row.unique_key
        continue
      }
    }

    const copy = { ...row }
    merged.push(copy)
    if (key) byKey.set(key, merged.length - 1)
    if (name && !byName.has(name)) byName.set(name, merged.length - 1)
  }

  return merged.sort((a, b) => (a.participant_name || '').localeCompare(b.participant_name || '') || (a.participant_email || '').localeCompare(b.participant_email || ''))
}

function meetingColor(topic: string): string {
  const palette = ['#2d6cdf', '#0f9d7a', '#d97706', '#c0265d', '#7c3aed', '#0891b2', '#4f46e5', '#059669', '#dc2626', '#2563eb']
  let hash = 0
  for (let i = 0; i < topic.length; i += 1) hash = (hash * 31 + topic.charCodeAt(i)) >>> 0
  return palette[hash % palette.length]
}

export function PastMeetingsPage() {
  const [selectedMeetingKey, setSelectedMeetingKey] = useState('')
  const [filter, setFilter] = useState('')
  const [showSessions, setShowSessions] = useState(false)
  const [page, setPage] = useState(1)
  const pageSize = 10
  const months = 4

  const meetingsQuery = useQuery({
    queryKey: ['past-meetings', months],
    queryFn: () => api.listPastMeetings(months),
  })

  const meetings = useMemo(() => meetingsQuery.data ?? [], [meetingsQuery.data])

  const filteredMeetings = useMemo(() => {
    const q = filter.trim().toLowerCase()
    if (!q) return meetings
    return meetings.filter((meeting) => [meeting.topic, meeting.id, meeting.host_id]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(q)))
  }, [meetings, filter])

  useEffect(() => { setPage(1) }, [filter])

  const totalPages = Math.max(1, Math.ceil(filteredMeetings.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const pagedMeetings = useMemo(() => {
    const start = (safePage - 1) * pageSize
    return filteredMeetings.slice(start, start + pageSize)
  }, [filteredMeetings, safePage])

  const meetingKey = (meeting: { id: string; uuid?: string | null; start_time?: string | null }) =>
    String(meeting.uuid || `${meeting.id}|${meeting.start_time || ''}`)

  useEffect(() => {
    if (!selectedMeetingKey && meetings.length > 0) setSelectedMeetingKey(meetingKey(meetings[0]))
  }, [meetings, selectedMeetingKey])

  useEffect(() => {
    if (selectedMeetingKey && meetings.length > 0 && !meetings.some((m) => meetingKey(m) === selectedMeetingKey)) {
      setSelectedMeetingKey(meetingKey(meetings[0]))
    }
  }, [meetings, selectedMeetingKey])

  const selectedMeeting = meetings.find((meeting) => meetingKey(meeting) === selectedMeetingKey) ?? null
  const selectedMeetingReportId = String(selectedMeeting?.uuid || selectedMeeting?.id || '')

  const reportQuery = useQuery({
    queryKey: ['attendance-report', selectedMeetingReportId],
    queryFn: () => api.getAttendanceReport(selectedMeetingReportId),
    enabled: Boolean(selectedMeetingReportId),
    retry: false,
  })

  const report = reportQuery.data
  const uniqueAttendees = useMemo(() => mergeAttendeesForDisplay((report?.unique_attendees ?? []) as Attendee[]), [report])

  const recurringCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const meeting of meetings) {
      const key = (meeting.topic || '').trim().toLowerCase()
      counts.set(key, (counts.get(key) || 0) + 1)
    }
    return counts
  }, [meetings])

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <p className="eyebrow">Reports</p>
          <h1>Past meetings & attendance</h1>
          <p className="page-subtitle">
            View meetings hosted by the configured Zoom host (last {months} months) and download attendance.
            Unique attendees are deduped by email, then Zoom user ID, then name.
          </p>
        </div>
        <div className="header-actions">
          <button type="button" className="button ghost" onClick={() => void meetingsQuery.refetch()} disabled={meetingsQuery.isFetching}>
            {meetingsQuery.isFetching ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>
      </div>

      {meetingsQuery.isError ? (
        <div className="alert error" role="alert">
          <strong>Could not load past meetings.</strong> {errorMessage(meetingsQuery.error)}
          <div className="muted small" style={{ marginTop: 8 }}>
            This uses Zoom report endpoints and requires Zoom report scopes on the Server-to-Server OAuth app.
          </div>
        </div>
      ) : null}

      <div className="stats-grid">
        <div className="stat">
          <span className="stat-label">Past meetings</span>
          <span className="stat-value">{meetings.length}</span>
          <span className="stat-detail">last {months} months</span>
        </div>
        <div className="stat">
          <span className="stat-label">Selected meeting</span>
          <span className="stat-value stat-value-text">{selectedMeeting?.topic ?? 'None'}</span>
          <span className="stat-detail">{selectedMeeting ? formatMaybeDate(selectedMeeting.start_time) : 'Choose a meeting'}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Unique attendees</span>
          <span className="stat-value">{report ? uniqueAttendees.length : '-'}</span>
          <span className="stat-detail">{report ? `${report.total_participant_sessions} session(s)` : 'Load a report'}</span>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <div>
            <h2>Past meetings</h2>
            <p className="muted">Showing meetings from the last {months} months. Select a meeting to load attendance.</p>
          </div>
          <label className="search-field">
            <span className="search-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
            </span>
            <input type="search" placeholder="Filter by topic or meeting ID..." value={filter} onChange={(event) => setFilter(event.target.value)} />
          </label>
        </div>

        {meetingsQuery.isLoading ? (
          <div className="loading-state"><span className="spinner" aria-hidden="true" /> Loading past meetings...</div>
        ) : filteredMeetings.length === 0 ? (
          <div className="empty-state">
            <h3>No past meetings found</h3>
            <p>{meetings.length === 0 ? 'Zoom returned no meetings in the last 4 months for the configured host.' : 'No meetings match the current filter.'}</p>
          </div>
        ) : (
          <>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Topic</th>
                    <th>Start</th>
                    <th>Duration</th>
                    <th>Meeting ID</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {pagedMeetings.map((meeting) => {
                    const key = meetingKey(meeting)
                    const active = key === selectedMeetingKey
                    const topic = meeting.topic || 'Untitled meeting'
                    const isRecurring = (recurringCounts.get(topic.trim().toLowerCase()) || 0) > 1
                    const color = isRecurring ? meetingColor(topic.trim().toLowerCase()) : undefined
                    return (
                      <tr key={key} className={active ? 'row-active' : ''}>
                        <td>
                          <div className="topic-cell">
                            {isRecurring ? <span className="recurring-dot" style={{ backgroundColor: color }} title="Recurring meeting series" /> : <span className="recurring-dot placeholder" />}
                            <div>
                              <div className="primary-cell">{topic}</div>
                              <div className="muted small">{meeting.timezone || 'Zoom meeting'}{isRecurring ? ' ? recurring' : ''}</div>
                            </div>
                          </div>
                        </td>
                        <td className="muted">{formatMaybeDate(meeting.start_time)}</td>
                        <td>{meeting.duration ? `${meeting.duration} min` : '-'}</td>
                        <td className="mono">{meeting.id}</td>
                        <td className="actions-cell">
                          <button
                            type="button"
                            className={`button small ${active ? 'primary' : 'subtle'}`}
                            onClick={() => {
                              setSelectedMeetingKey(key)
                              setShowSessions(false)
                            }}
                          >
                            {active ? 'Selected' : 'View attendance'}
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <div className="pagination-row">
              <span className="muted small">Showing {(safePage - 1) * pageSize + 1}-{Math.min(safePage * pageSize, filteredMeetings.length)} of {filteredMeetings.length}</span>
              <div className="pagination-controls">
                <button type="button" className="button small ghost" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={safePage <= 1}>Previous</button>
                <span className="muted small">Page {safePage} of {totalPages}</span>
                <button type="button" className="button small ghost" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={safePage >= totalPages}>Next</button>
              </div>
            </div>
          </>
        )}
      </div>

      <div className="panel">
        <div className="panel-header report-panel-header">
          <div>
            <h2>Attendance report</h2>
            <p className="muted">{selectedMeeting ? `Attendance for "${selectedMeeting.topic}".` : 'Select a past meeting to load attendance.'}</p>
          </div>
          <div className="header-actions">
            {selectedMeetingReportId ? (
              <a
                className={`button secondary ${reportQuery.isLoading || reportQuery.isFetching ? 'disabled' : ''}`}
                href={api.downloadAttendanceCsvUrl(selectedMeetingReportId)}
                onClick={(event) => { if (!selectedMeetingReportId || reportQuery.isLoading || reportQuery.isFetching) event.preventDefault() }}
              >
                Download CSV
              </a>
            ) : null}
          </div>
        </div>

        {!selectedMeetingReportId ? (
          <div className="empty-state"><h3>Select a meeting</h3><p>Choose a past meeting above to view unique attendees and session details.</p></div>
        ) : reportQuery.isLoading || reportQuery.isFetching ? (
          <div className="loading-state loading-state-block">
            <span className="spinner" aria-hidden="true" />
            <div>
              <div className="primary-cell">Loading attendance report...</div>
              <div className="muted small">Fetching participant details from Zoom. This can take a few seconds for larger meetings.</div>
            </div>
          </div>
        ) : reportQuery.isError ? (
          <div className="alert error" role="alert">
            <strong>Could not load attendance.</strong> {errorMessage(reportQuery.error)}
            <div className="muted small" style={{ marginTop: 8 }}>
              If this meeting was very recent, Zoom reports may not be ready yet. Also confirm report scopes and that the meeting belongs to the configured host.
            </div>
          </div>
        ) : report ? (
          <div className="stack">
            <div className="report-meta-grid">
              <div className="report-meta-item"><span className="detail-label">Topic</span><span className="detail-value">{report.topic || selectedMeeting?.topic || '-'}</span></div>
              <div className="report-meta-item"><span className="detail-label">Meeting ID</span><span className="detail-value mono">{report.meeting_id}</span></div>
              <div className="report-meta-item"><span className="detail-label">Start time</span><span className="detail-value">{formatMaybeDate(report.start_time || selectedMeeting?.start_time)}</span></div>
              <div className="report-meta-item"><span className="detail-label">Host</span><span className="detail-value">{selectedMeeting?.host_id || 'Configured host'}</span></div>
            </div>

            <div>
              <div className="section-header-row">
                <div>
                  <h3 className="section-title">Unique attendees ({uniqueAttendees.length})</h3>
                  <p className="muted small">Deduped by email, then Zoom user ID, then name.</p>
                </div>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Email</th>
                      <th>Zoom user ID</th>
                      <th>Joins</th>
                      <th>Total time</th>
                      <th>First join</th>
                      <th>Last leave</th>
                    </tr>
                  </thead>
                  <tbody>
                    {uniqueAttendees.length === 0 ? (
                      <tr><td colSpan={7} className="muted">No participant records found for this meeting.</td></tr>
                    ) : (
                      uniqueAttendees.map((attendee) => (
                        <tr key={attendee.unique_key}>
                          <td>
                            <div className="primary-cell">{attendee.participant_name || 'Unknown participant'}</div>
                            <div className="muted small mono">{attendee.unique_key}</div>
                          </td>
                          <td className="mono small wrap-anywhere">{attendee.participant_email || '-'}</td>
                          <td className="mono small wrap-anywhere">{attendee.zoom_user_id || '-'}</td>
                          <td>{attendee.join_count}</td>
                          <td>{formatDurationSeconds(attendee.total_duration_seconds)}</td>
                          <td className="muted small">{formatMaybeDate(attendee.first_join_time)}</td>
                          <td className="muted small">{formatMaybeDate(attendee.last_leave_time)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="sessions-section">
              <button type="button" className="sessions-toggle" onClick={() => setShowSessions((v) => !v)} aria-expanded={showSessions}>
                <span className="sessions-toggle-title">Raw participant sessions ({report.total_participant_sessions})</span>
                <span className="muted small">{showSessions ? 'Hide' : 'Show'} session details</span>
              </button>
              {showSessions ? (
                <div className="table-wrap" style={{ marginTop: 12 }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Email</th>
                        <th>Join time</th>
                        <th>Leave time</th>
                        <th>Duration</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.sessions.length === 0 ? (
                        <tr><td colSpan={6} className="muted">No sessions found.</td></tr>
                      ) : (
                        report.sessions.map((session, index) => (
                          <tr key={`${session.participant_email ?? 'unknown'}-${session.join_time ?? 'no-join'}-${index}`}>
                            <td>{session.participant_name || 'Unknown participant'}</td>
                            <td className="mono small wrap-anywhere">{session.participant_email || '-'}</td>
                            <td className="muted small">{formatMaybeDate(session.join_time)}</td>
                            <td className="muted small">{formatMaybeDate(session.leave_time)}</td>
                            <td>{formatDurationSeconds(session.duration_seconds)}</td>
                            <td className="muted small">{session.status || '-'}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
