import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { api, type MeetingInput, type Participant, type User } from '../api'
import { CopyButton } from '../components/CopyButton'
import { MeetingForm } from '../components/MeetingForm'
import { Modal } from '../components/Modal'
import { displayName, errorMessage, formatInZone } from '../utils'

export function MeetingDetailPage() {
  const { meetingId = '' } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const [showEdit, setShowEdit] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [userSearch, setUserSearch] = useState('')
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([])

  const meetingQuery = useQuery({
    queryKey: ['meeting', meetingId],
    queryFn: () => api.getMeeting(meetingId),
    enabled: Boolean(meetingId),
    retry: false,
  })
  const participantsQuery = useQuery({
    queryKey: ['participants', meetingId],
    queryFn: () => api.listParticipants(meetingId),
    enabled: Boolean(meetingId),
    retry: false,
  })
  const usersQuery = useQuery({ queryKey: ['users'], queryFn: () => api.listUsers() })
  const configQuery = useQuery({ queryKey: ['config'], queryFn: api.config })

  const meeting = meetingQuery.data
  const participants = useMemo(() => participantsQuery.data ?? [], [participantsQuery.data])
  const users = useMemo(() => usersQuery.data ?? [], [usersQuery.data])

  const registeredUserIds = useMemo(
    () => new Set(participants.map((item) => item.user_id)),
    [participants],
  )

  const availableUsers = useMemo(() => {
    const needle = userSearch.trim().toLowerCase()
    return users.filter((user) => {
      if (registeredUserIds.has(user.user_id)) return false
      if (!needle) return true
      return [user.user_id, displayName(user), user.effective_email, user.department ?? '']
        .join(' ')
        .toLowerCase()
        .includes(needle)
    })
  }, [users, registeredUserIds, userSearch])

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

  const addMutation = useMutation({
    mutationFn: (userIds: string[]) => api.addParticipants(meetingId, userIds),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['participants', meetingId] })
      queryClient.invalidateQueries({ queryKey: ['meeting', meetingId] })
      queryClient.invalidateQueries({ queryKey: ['meetings'] })
      setSelectedUserIds([])
      setActionError(null)
    },
    onError: (error) => setActionError(errorMessage(error)),
  })

  const removeMutation = useMutation({
    mutationFn: (userId: string) => api.removeParticipant(meetingId, userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['participants', meetingId] })
      queryClient.invalidateQueries({ queryKey: ['meeting', meetingId] })
      queryClient.invalidateQueries({ queryKey: ['meetings'] })
      setActionError(null)
    },
    onError: (error) => setActionError(errorMessage(error)),
  })

  const updateMutation = useMutation({
    mutationFn: (payload: MeetingInput) => api.updateMeeting(meetingId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['meeting', meetingId] })
      queryClient.invalidateQueries({ queryKey: ['meetings'] })
      setShowEdit(false)
      setEditError(null)
    },
    onError: (error) => setEditError(errorMessage(error)),
  })

  const deleteMutation = useMutation({
    mutationFn: () => api.deleteMeeting(meetingId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['meetings'] })
      navigate('/meetings')
    },
    onError: (error) => setActionError(errorMessage(error)),
  })

  const toggleUser = (userId: string) => {
    setSelectedUserIds((current) =>
      current.includes(userId) ? current.filter((id) => id !== userId) : [...current, userId],
    )
  }

  const handleRemove = (participant: Participant) => {
    const ok = window.confirm(
      `Remove ${displayName(participant)} from "${meeting?.topic ?? 'this meeting'}"?\n\n` +
        'Their registration and unique join link will stop working.',
    )
    if (ok) removeMutation.mutate(participant.user_id)
  }

  const handleDeleteMeeting = () => {
    if (!meeting) return
    const ok = window.confirm(
      `Delete "${meeting.topic}"?\n\nThis removes the meeting from Zoom and discards all registrations.`,
    )
    if (ok) deleteMutation.mutate()
  }

  if (meetingQuery.isLoading) {
    return (
      <div className="page">
        <div className="skeleton skeleton-header" />
        <div className="skeleton skeleton-block" />
      </div>
    )
  }

  if (meetingQuery.isError || !meeting) {
    return (
      <div className="page">
        <div className="empty-state">
          <h1>Meeting not found</h1>
          <p>{errorMessage(meetingQuery.error)}</p>
          <Link className="button primary" to="/meetings">
            Back to meetings
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="page">
      <Link to="/meetings" className="back-link">
        ← All meetings
      </Link>

      <div className="detail-header">
        <div>
          <div className="detail-title-row">
            <h1>{meeting.topic}</h1>
            <span className={`badge status-${meeting.status?.toLowerCase() ?? 'scheduled'}`}>
              {meeting.status ?? 'scheduled'}
            </span>
          </div>
          <p className="page-subtitle">
            {formatInZone(meeting.start_time_utc, meeting.timezone)} · {meeting.duration_minutes}{' '}
            minutes · {meeting.timezone}
          </p>
          {meeting.agenda ? <p className="detail-agenda">{meeting.agenda}</p> : null}
          <div className="chips">
            <span className="chip">Zoom ID {meeting.zoom_meeting_id}</span>
            {meeting.waiting_room ? <span className="chip">Waiting room</span> : null}
            {meeting.join_before_host ? <span className="chip">Join before host</span> : null}
            {meeting.require_passcode ? <span className="chip">Passcode</span> : null}
            <span className="chip">
              {meeting.participant_count} participant{meeting.participant_count === 1 ? '' : 's'}
            </span>
          </div>
        </div>
        <div className="detail-actions">
          <button type="button" className="button" onClick={() => setShowEdit(true)}>
            Edit meeting
          </button>
          <button
            type="button"
            className="button danger-ghost"
            onClick={handleDeleteMeeting}
            disabled={deleteMutation.isPending}
          >
            Delete
          </button>
        </div>
      </div>

      {actionError ? <div className="alert error">{actionError}</div> : null}

      {configQuery.data && !configQuery.data.zoom_mock ? (
        <div className="alert warning">
          <strong>Use a browser to verify a participant join</strong>
          <ul>
            <li>
              The <strong>Browser</strong> button opens Zoom’s web client with the registrant token, so the
              registered name is used when the browser is not signed in to Zoom.
            </li>
            <li>
              The Zoom desktop or mobile app uses whichever account is signed in on that device. If
              the host account is signed in, Zoom joins as host and offers “Reclaim host”. Choosing
              “continue without signing in” on a web page does not sign out the app.
            </li>
            <li>
              To test a normal attendee join, sign out of the Zoom app or use a device/browser that
              is not signed in as the host.
            </li>
            <li>
              Share each participant’s own link. The unique <code>tk</code> token identifies their
              registration.
            </li>
          </ul>
        </div>
      ) : null}

      <div className="detail-grid">
        <section className="panel">
          <header className="panel-header">
            <div>
              <h2>Registered participants</h2>
              <p>Each participant has their own Zoom registration link.</p>
            </div>
            <span className="badge neutral">{participants.length}</span>
          </header>

          {participantsQuery.isLoading ? (
            <div className="skeleton skeleton-block" />
          ) : participants.length === 0 ? (
            <div className="panel-empty">
              No participants yet. Add people from the directory on the right.
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Participant</th>
                    <th>Registrant email</th>
                    <th>Status</th>
                    <th className="align-right">Join link</th>
                  </tr>
                </thead>
                <tbody>
                  {participants.map((participant) => (
                    <tr key={participant.id}>
                      <td>
                        <div className="person">
                          <span className="avatar" aria-hidden="true">
                            {participant.first_name.charAt(0).toUpperCase()}
                          </span>
                          <div>
                            <strong>{displayName(participant)}</strong>
                            <span className="muted">ID {participant.user_id}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className="mono small-text">{participant.registrant_email}</span>
                        {participant.email ? null : (
                          <span className="badge alias" title="Generated alias email">
                            alias
                          </span>
                        )}
                      </td>
                      <td>
                        <span className="badge status-approved">{participant.status}</span>
                      </td>
                      <td>
                        <div className="row-actions">
                          <CopyButton value={participant.join_url} />
                          {participant.browser_join_url !== participant.join_url ? (
                            <a
                              className="button small ghost"
                              href={participant.browser_join_url}
                              target="_blank"
                              rel="noreferrer"
                              title="Open Zoom's web client with this registrant token (joins with the registered name when not signed in as host)"
                            >
                              Browser
                            </a>
                          ) : null}
                          <button
                            type="button"
                            className="icon-button danger"
                            onClick={() => handleRemove(participant)}
                            disabled={removeMutation.isPending}
                            aria-label={`Remove ${displayName(participant)}`}
                            title="Remove participant"
                          >
                            ✕
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="panel">
          <header className="panel-header">
            <div>
              <h2>Add participants</h2>
              <p>Select users to register for this meeting.</p>
            </div>
          </header>

          <div className="field">
            <input
              value={userSearch}
              onChange={(event) => setUserSearch(event.target.value)}
              placeholder="Search by name, ID, email or department"
              aria-label="Search users"
            />
          </div>

          {usersQuery.isError ? (
            <div className="alert error">{errorMessage(usersQuery.error)}</div>
          ) : null}

          <div className="user-picker">
            {usersQuery.isLoading ? (
              <div className="panel-empty">Loading users…</div>
            ) : availableUsers.length === 0 ? (
              <div className="panel-empty">
                {users.length === registeredUserIds.size
                  ? 'Every user in the directory is already registered.'
                  : 'No matching users.'}
              </div>
            ) : (
              availableUsers.map((user) => (
                <label key={user.id} className="user-option">
                  <input
                    type="checkbox"
                    checked={selectedUserIds.includes(user.user_id)}
                    onChange={() => toggleUser(user.user_id)}
                  />
                  <UserSummary user={user} />
                </label>
              ))
            )}
          </div>

          <div className="panel-footer">
            <span className="muted small-text">
              {selectedUserIds.length
                ? `${selectedUserIds.length} selected`
                : `${availableUsers.length} available`}
            </span>
            <div className="row-actions">
              {selectedUserIds.length ? (
                <button
                  type="button"
                  className="button small ghost"
                  onClick={() => setSelectedUserIds([])}
                >
                  Clear
                </button>
              ) : null}
              <button
                type="button"
                className="button primary"
                disabled={!selectedUserIds.length || addMutation.isPending}
                onClick={() => addMutation.mutate(selectedUserIds)}
              >
                {addMutation.isPending ? 'Adding…' : 'Add selected'}
              </button>
            </div>
          </div>
        </section>
      </div>

      {showEdit ? (
        <Modal
          title="Edit meeting"
          wide
          onClose={() => {
            setShowEdit(false)
            setEditError(null)
          }}
        >
          {editError ? <div className="alert error">{editError}</div> : null}
          <MeetingForm
            meeting={meeting}
            defaults={defaults}
            submitting={updateMutation.isPending}
            submitLabel="Save changes"
            onSubmit={(payload) => updateMutation.mutate(payload)}
            onCancel={() => {
              setShowEdit(false)
              setEditError(null)
            }}
          />
        </Modal>
      ) : null}
    </div>
  )
}

function UserSummary({ user }: { user: User }) {
  return (
    <>
      <span className="avatar" aria-hidden="true">
        {user.first_name.charAt(0).toUpperCase()}
      </span>
      <span className="user-option-text">
        <strong>{displayName(user)}</strong>
        <span className="muted">
          ID {user.user_id} · {user.effective_email}
          {user.is_alias ? ' (alias)' : ''}
        </span>
      </span>
    </>
  )
}
