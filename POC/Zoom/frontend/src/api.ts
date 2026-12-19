export interface User {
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
  errors: string[]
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
    approval_type: number
  }
}

export class ApiError extends Error {
  status: number
  code?: string | number

  constructor(message: string, status: number, code?: string | number) {
    super(message)
    this.status = status
    this.code = code
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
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
  updateMeeting: (id: string, payload: Partial<MeetingInput>) =>
    request<Meeting>(`/api/meetings/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteMeeting: (id: string) =>
    request<void>(`/api/meetings/${id}`, { method: 'DELETE' }),

  listParticipants: (meetingId: string) =>
    request<Participant[]>(`/api/meetings/${meetingId}/participants`),
  addParticipants: (meetingId: string, userIds: string[]) =>
    request<Participant[]>(`/api/meetings/${meetingId}/participants`, {
      method: 'POST',
      body: JSON.stringify({ user_ids: userIds }),
    }),
  removeParticipant: (meetingId: string, userId: string) =>
    request<void>(`/api/meetings/${meetingId}/participants/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
    }),
}
