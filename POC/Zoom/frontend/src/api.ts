<<<<<<< HEAD
﻿export interface User {
=======
export interface User {
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53
  id: string
  user_id: string
  first_name: string
  last_name: string | null
  email: string | null
  effective_email: string
  is_alias: boolean
  phone: string | null
  department: string | null
  created_at: string
  updated_at: string
}

export interface Meeting {
  id: string
  zoom_meeting_id: string
  topic: string
  agenda: string | null
  start_time_utc: string
  duration_minutes: number
  timezone: string
  waiting_room: boolean
  join_before_host: boolean
  require_passcode: boolean
  participant_count: number
  status: string
  created_at: string
  updated_at: string
}

export interface Participant {
  id: string
  user_id: string
  first_name: string
  last_name: string | null
  email: string | null
  registrant_email: string
  join_url: string
  browser_join_url: string
  status: string
  created_at: string
}

export interface MeetingInput {
  topic: string
  agenda?: string | null
  start_time: string
  duration_minutes: number
  timezone: string
  waiting_room: boolean
  join_before_host: boolean
  require_passcode: boolean
  passcode?: string | null
}

export interface UserInput {
  user_id: string
  first_name: string
  last_name?: string | null
  email?: string | null
  phone?: string | null
  department?: string | null
}

export interface ImportSummary {
  created: number
  updated: number
  skipped: number
<<<<<<< HEAD
  errors: Array<string | { row?: number | null; message: string; user_id?: string | null }>
=======
  errors: string[]
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53
}

export interface AppConfig {
  zoom_mock: boolean
  alias_email_domain: string
  meeting_defaults: {
    timezone: string
    duration_minutes: number
    waiting_room: boolean
    join_before_host: boolean
    require_passcode: boolean
<<<<<<< HEAD
  }
}

export interface PastMeeting {
  uuid?: string | null
  id: string
  topic: string
  start_time?: string | null
  duration?: number | null
  timezone?: string | null
  host_id?: string | null
  source?: string | null
}

export interface AttendanceSession {
  participant_name?: string | null
  participant_email?: string | null
  zoom_user_id?: string | null
  join_time?: string | null
  leave_time?: string | null
  duration_seconds?: number | null
  status?: string | null
}

export interface UniqueAttendee {
  unique_key: string
  participant_name?: string | null
  participant_email?: string | null
  zoom_user_id?: string | null
  total_duration_seconds: number
  join_count: number
  first_join_time?: string | null
  last_leave_time?: string | null
}

export interface AttendanceReport {
  meeting_id: string
  meeting_uuid?: string | null
  topic?: string | null
  start_time?: string | null
  total_participant_sessions: number
  total_unique_attendees: number
  unique_attendees: UniqueAttendee[]
  sessions: AttendanceSession[]
}

export class ApiError extends Error {
  status: number
  detail: string
  code?: string

  constructor(status: number, detail: string, code?: string) {
    super(detail)
    this.name = 'ApiError'
    this.status = status
    this.detail = detail
=======
    approval_type: number
  }
}

export class ApiError extends Error {
  status: number
  code?: string | number

  constructor(message: string, status: number, code?: string | number) {
    super(message)
    this.status = status
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53
    this.code = code
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
<<<<<<< HEAD
  const headers = new Headers(init?.headers)
  if (init?.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const response = await fetch(path, { ...init, headers })
  if (response.status === 204) {
    return undefined as T
  }

  const text = await response.text()
  let data: unknown = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = text
    }
  }

  if (!response.ok) {
    let detail = `Request failed (${response.status}).`
    let code: string | undefined
    if (data && typeof data === 'object' && 'detail' in data) {
      const value = (data as { detail?: unknown }).detail
      if (typeof value === 'string') detail = value
      if ('code' in data && typeof (data as { code?: unknown }).code === 'string') {
        code = (data as { code: string }).code
      }
    } else if (typeof data === 'string' && data) {
      detail = data
    }
    throw new ApiError(response.status, detail, code)
  }

  return data as T
}

export const api = {
  config: () => request<AppConfig>('/api/config'),

  listUsers: (search = '') => {
    const params = new URLSearchParams()
    if (search.trim()) params.set('search', search.trim())
    const query = params.toString()
    return request<User[]>(`/api/users${query ? `?${query}` : ''}`)
  },

  createUser: (payload: UserInput) =>
    request<User>('/api/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  importUsers: async (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return request<ImportSummary>('/api/users/import', {
      method: 'POST',
      body: form,
    })
  },

  listMeetings: () => request<Meeting[]>('/api/meetings'),

  getMeeting: (id: string) => request<Meeting>(`/api/meetings/${id}`),

  createMeeting: (payload: MeetingInput) =>
    request<Meeting>('/api/meetings', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

=======
  const response = await fetch(path, {
    ...init,
    headers: {
      ...(init?.body && !(init.body instanceof FormData)
        ? { 'Content-Type': 'application/json' }
        : {}),
      ...(init?.headers ?? {}),
    },
  })

  if (!response.ok) {
    let message = `Request failed with HTTP ${response.status}`
    let code: string | number | undefined
    try {
      const body = await response.json()
      if (body?.detail) {
        message =
          typeof body.detail === 'string'
            ? body.detail
            : JSON.stringify(body.detail)
      }
      code = body?.code
    } catch {
      // Keep the default message when the response is not JSON.
    }
    throw new ApiError(message, response.status, code)
  }

  if (response.status === 204) {
    return undefined as T
  }
  return (await response.json()) as T
}

export const api = {
  health: () => request<{ status: string; zoom_mock: boolean }>('/api/health'),
  config: () => request<AppConfig>('/api/config'),

  listUsers: (search?: string) =>
    request<User[]>(`/api/users${search ? `?search=${encodeURIComponent(search)}` : ''}`),
  createUser: (payload: UserInput) =>
    request<User>('/api/users', { method: 'POST', body: JSON.stringify(payload) }),
  importUsers: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return request<ImportSummary>('/api/users/import', { method: 'POST', body: form })
  },

  listMeetings: () => request<Meeting[]>('/api/meetings'),
  getMeeting: (id: string) => request<Meeting>(`/api/meetings/${id}`),
  createMeeting: (payload: MeetingInput) =>
    request<Meeting>('/api/meetings', { method: 'POST', body: JSON.stringify(payload) }),
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53
  updateMeeting: (id: string, payload: Partial<MeetingInput>) =>
    request<Meeting>(`/api/meetings/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
<<<<<<< HEAD

=======
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53
  deleteMeeting: (id: string) =>
    request<void>(`/api/meetings/${id}`, { method: 'DELETE' }),

  listParticipants: (meetingId: string) =>
    request<Participant[]>(`/api/meetings/${meetingId}/participants`),
<<<<<<< HEAD

=======
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53
  addParticipants: (meetingId: string, userIds: string[]) =>
    request<Participant[]>(`/api/meetings/${meetingId}/participants`, {
      method: 'POST',
      body: JSON.stringify({ user_ids: userIds }),
    }),
<<<<<<< HEAD

  removeParticipant: (meetingId: string, userId: string) =>
    request<void>(`/api/meetings/${meetingId}/participants/${userId}`, {
      method: 'DELETE',
    }),

  listPastMeetings: (months = 4) => request<PastMeeting[]>(`/api/reports/past-meetings?months=${encodeURIComponent(String(months))}`),

  getAttendanceReport: (meetingId: string) =>
    request<AttendanceReport>(`/api/reports/attendance?meeting_id=${encodeURIComponent(meetingId)}`),

  downloadAttendanceCsvUrl: (meetingId: string) =>
    `/api/reports/attendance.csv?meeting_id=${encodeURIComponent(meetingId)}`,
=======
  removeParticipant: (meetingId: string, userId: string) =>
    request<void>(`/api/meetings/${meetingId}/participants/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
    }),
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53
}
