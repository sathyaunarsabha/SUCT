import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import { api, type Meeting, type MeetingInput } from '../api'
import { MeetingForm } from '../components/MeetingForm'
import { Modal } from '../components/Modal'
import { errorMessage, formatInZone, formatTimeInZone } from '../utils'

export function MeetingsPage() {
  const queryClient = useQueryClient()
  const [showCreate, setShowCreate] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const meetingsQuery = useQuery({ queryKey: ['meetings'], queryFn: api.listMeetings })
  const configQuery = useQuery({ queryKey: ['config'], queryFn: api.config })

  const defaults = useMemo(
    () =>
      configQuery.data?.meeting_defaults ?? {
        timezone: 'Asia/Kolkata',
        duration_minutes: 120,
        waiting_room: false,
        join_before_host: false,
        require_passcode: true,
        approval_type: 1,
      },
    [configQuery.data],
  )

  const createMutation = useMutation({
    mutationFn: (payload: MeetingInput) => api.createMeeting(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['meetings'] })
      setShowCreate(false)
      setFormError(null)
    },
    onError: (error) => setFormError(errorMessage(error)),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.deleteMeeting(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['meetings'] })
      setActionError(null)
    },
    onError: (error) => setActionError(errorMessage(error)),
  })

  const meetings = meetingsQuery.data ?? []
  const totalParticipants = meetings.reduce((sum, item) => sum + item.participant_count, 0)
  const nextMeeting = [...meetings].sort(
    (a, b) => new Date(a.start_time_utc).getTime() - new Date(b.start_time_utc).getTime(),
  )[0]

  const handleDelete = (meeting: Meeting) => {
    const ok = window.confirm(
      `Delete "${meeting.topic}"?\n\nThe meeting is removed from Zoom and all of its registrations are discarded.`,
    )
    if (ok) deleteMutation.mutate(meeting.id)
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Meetings</h1>
          <p className="page-subtitle">
            Create Zoom meetings and invite participants with a unique registration link each.
          </p>
        </div>
        <button type="button" className="button primary" onClick={() => setShowCreate(true)}>
          + New meeting
        </button>
      </div>

      <section className="stats-grid" aria-label="Summary">
        <div className="stat">
          <span className="stat-label">Meetings</span>
          <span className="stat-value">{meetings.length}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Registered participants</span>
          <span className="stat-value">{totalParticipants}</span>
        </div>
        <div className="stat stat-wide">
          <span className="stat-label">Next meeting</span>
          <span className="stat-value stat-value-small">
            {nextMeeting
              ? `${nextMeeting.topic} · ${formatInZone(nextMeeting.start_time_utc, nextMeeting.timezone)}`
              : 'Nothing scheduled yet'}
          </span>
        </div>
      </section>

      {actionError ? <div className="alert error">{actionError}</div> : null}
      {meetingsQuery.isError ? (
        <div className="alert error">
          Could not load meetings. Is the backend running? ({errorMessage(meetingsQuery.error)})
        </div>
      ) : null}

      {meetingsQuery.isLoading ? (
        <div className="card-list">
          {[0, 1, 2].map((key) => (
            <div key={key} className="meeting-card skeleton" />
          ))}
        </div>
      ) : meetings.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon" aria-hidden="true">
            📅
          </div>
          <h2>No meetings yet</h2>
          <p>Create your first Zoom meeting, then add participants from your user directory.</p>
          <button type="button" className="button primary" onClick={() => setShowCreate(true)}>
            Create a meeting
          </button>
        </div>
      ) : (
        <div className="card-list">
          {meetings.map((meeting) => (
            <article key={meeting.id} className="meeting-card">
              <div className="meeting-date">
                <span className="date-time">
                  {formatTimeInZone(meeting.start_time_utc, meeting.timezone)}
                </span>
                <span className="date-zone">{meeting.timezone}</span>
              </div>
              <div className="meeting-info">
                <Link to={`/meetings/${meeting.id}`} className="meeting-topic">
                  {meeting.topic}
                </Link>
                <div className="meeting-meta">
                  <span>{formatInZone(meeting.start_time_utc, meeting.timezone)}</span>
                  <span>{meeting.duration_minutes} min</span>
                  <span>Zoom ID {meeting.zoom_meeting_id}</span>
                </div>
                <div className="chips">
                  <span className="chip">
                    {meeting.participant_count} participant
                    {meeting.participant_count === 1 ? '' : 's'}
                  </span>
                  {meeting.waiting_room ? <span className="chip">Waiting room</span> : null}
                  {meeting.require_passcode ? <span className="chip">Passcode</span> : null}
                  {meeting.join_before_host ? <span className="chip">Join before host</span> : null}
                </div>
              </div>
              <div className="meeting-actions">
                <Link className="button small primary" to={`/meetings/${meeting.id}`}>
                  Manage
                </Link>
                <button
                  type="button"
                  className="button small danger-ghost"
                  onClick={() => handleDelete(meeting)}
                  disabled={deleteMutation.isPending}
                >
                  Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {showCreate ? (
        <Modal
          title="New meeting"
          wide
          onClose={() => {
            setShowCreate(false)
            setFormError(null)
          }}
        >
          {formError ? <div className="alert error">{formError}</div> : null}
          <MeetingForm
            defaults={defaults}
            submitting={createMutation.isPending}
            submitLabel="Create meeting"
            onSubmit={(payload) => createMutation.mutate(payload)}
            onCancel={() => {
              setShowCreate(false)
              setFormError(null)
            }}
          />
        </Modal>
      ) : null}
    </div>
  )
}
