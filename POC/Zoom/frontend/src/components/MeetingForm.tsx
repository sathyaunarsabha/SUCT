import { useState, type FormEvent } from 'react'

import type { Meeting, MeetingInput } from '../api'
import { toDateTimeLocalValue, todayAtNextHour } from '../utils'

const TIMEZONES = [
  'Asia/Kolkata',
  'UTC',
  'Asia/Dubai',
  'Asia/Singapore',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Australia/Sydney',
]

const DURATIONS = [
  { label: '30 minutes', value: 30 },
  { label: '1 hour', value: 60 },
  { label: '90 minutes', value: 90 },
  { label: '2 hours', value: 120 },
  { label: '3 hours', value: 180 },
  { label: '4 hours', value: 240 },
]

export interface MeetingFormDefaults {
  timezone: string
  duration_minutes: number
  waiting_room: boolean
  join_before_host: boolean
  require_passcode: boolean
}

interface MeetingFormProps {
  meeting?: Meeting
  defaults: MeetingFormDefaults
  submitting: boolean
  submitLabel: string
  onSubmit: (payload: MeetingInput) => void
  onCancel?: () => void
}

function initialState(
  meeting: Meeting | undefined,
  defaults: MeetingFormDefaults,
): MeetingInput {
  if (meeting) {
    return {
      topic: meeting.topic,
      agenda: meeting.agenda ?? '',
      start_time: toDateTimeLocalValue(meeting.start_time_utc, meeting.timezone),
      duration_minutes: meeting.duration_minutes,
      timezone: meeting.timezone,
      waiting_room: meeting.waiting_room,
      join_before_host: meeting.join_before_host,
      require_passcode: meeting.require_passcode,
      passcode: null,
    }
  }
  return {
    topic: '',
    agenda: '',
    start_time: todayAtNextHour(),
    duration_minutes: defaults.duration_minutes,
    timezone: defaults.timezone,
    waiting_room: defaults.waiting_room,
    join_before_host: defaults.join_before_host,
    require_passcode: defaults.require_passcode,
    passcode: null,
  }
}

export function MeetingForm({
  meeting,
  defaults,
  submitting,
  submitLabel,
  onSubmit,
  onCancel,
}: MeetingFormProps) {
  const [form, setForm] = useState<MeetingInput>(() => initialState(meeting, defaults))
  const [passcodeEnabled, setPasscodeEnabled] = useState(
    Boolean(meeting ? meeting.require_passcode : defaults.require_passcode),
  )
  const [passcode, setPasscode] = useState('')

  const update = <K extends keyof MeetingInput>(key: K, value: MeetingInput[K]) => {
    setForm((current) => ({ ...current, [key]: value }))
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    onSubmit({
      ...form,
      topic: form.topic.trim(),
      agenda: form.agenda?.trim() || null,
      passcode: passcodeEnabled && passcode.trim() ? passcode.trim() : null,
      require_passcode: passcodeEnabled,
      duration_minutes: Number(form.duration_minutes),
    })
  }

  const timezoneOptions = TIMEZONES.includes(form.timezone)
    ? TIMEZONES
    : [form.timezone, ...TIMEZONES]
  const durationOptions = DURATIONS.some((item) => item.value === form.duration_minutes)
    ? DURATIONS
    : [...DURATIONS, { label: `${form.duration_minutes} minutes`, value: form.duration_minutes }]

  return (
    <form className="form" onSubmit={handleSubmit}>
      <div className="field">
        <label htmlFor="meeting-topic">Topic</label>
        <input
          id="meeting-topic"
          value={form.topic}
          onChange={(event) => update('topic', event.target.value)}
          placeholder="e.g. Weekly engineering sync"
          required
          maxLength={200}
          autoFocus={!meeting}
        />
      </div>

      <div className="field">
        <label htmlFor="meeting-agenda">Agenda</label>
        <textarea
          id="meeting-agenda"
          value={form.agenda ?? ''}
          onChange={(event) => update('agenda', event.target.value)}
          placeholder="Optional agenda or notes"
          rows={3}
          maxLength={2000}
        />
      </div>

      <div className="field-row">
        <div className="field">
          <label htmlFor="meeting-start">Start time</label>
          <input
            id="meeting-start"
            type="datetime-local"
            value={form.start_time}
            onChange={(event) => update('start_time', event.target.value)}
            required
          />
        </div>
        <div className="field">
          <label htmlFor="meeting-timezone">Timezone</label>
          <select
            id="meeting-timezone"
            value={form.timezone}
            onChange={(event) => update('timezone', event.target.value)}
          >
            {timezoneOptions.map((zone) => (
              <option key={zone} value={zone}>
                {zone}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="field-row">
        <div className="field">
          <label htmlFor="meeting-duration">Duration</label>
          <select
            id="meeting-duration"
            value={form.duration_minutes}
            onChange={(event) => update('duration_minutes', Number(event.target.value))}
          >
            {durationOptions.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="meeting-passcode">Passcode</label>
          <div className="passcode-row">
            <label className="checkbox inline">
              <input
                type="checkbox"
                checked={passcodeEnabled}
                onChange={(event) => setPasscodeEnabled(event.target.checked)}
              />
              Require passcode
            </label>
            <input
              id="meeting-passcode"
              value={passcode}
              onChange={(event) => setPasscode(event.target.value)}
              placeholder={
                meeting
                  ? 'Leave blank to keep current'
                  : passcodeEnabled
                    ? 'Auto-generated if blank'
                    : 'No passcode'
              }
              disabled={!passcodeEnabled}
              minLength={4}
              maxLength={10}
            />
          </div>
        </div>
      </div>

      <div className="toggle-grid">
        <label className="checkbox">
          <input
            type="checkbox"
            checked={form.waiting_room}
            onChange={(event) => update('waiting_room', event.target.checked)}
          />
          <span>
            Waiting room
            <small>Hold attendees until the host admits them.</small>
          </span>
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={form.join_before_host}
            onChange={(event) => update('join_before_host', event.target.checked)}
          />
          <span>
            Join before host
            <small>Allow attendees to join before the host arrives.</small>
          </span>
        </label>
      </div>

      <div className="form-actions">
        {onCancel ? (
          <button type="button" className="button ghost" onClick={onCancel}>
            Cancel
          </button>
        ) : null}
        <button type="submit" className="button primary" disabled={submitting}>
          {submitting ? 'Saving…' : submitLabel}
        </button>
      </div>
    </form>
  )
}
