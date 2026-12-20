import { useQuery } from '@tanstack/react-query'
import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'

import { api } from './api'
import { MeetingDetailPage } from './pages/MeetingDetailPage'
import { MeetingsPage } from './pages/MeetingsPage'
import { PastMeetingsPage } from './pages/PastMeetingsPage'
import { UsersPage } from './pages/UsersPage'

function App() {
  const location = useLocation()

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
              <rect x="2" y="5" width="13" height="14" rx="3" fill="currentColor" />
              <path d="M16 9.4 21.3 6v12L16 14.6V9.4Z" fill="currentColor" opacity=".72" />
            </svg>
          </span>
          <div>
            <strong>Zoom Integrator</strong>
            <span className="brand-sub">Meeting &amp; registration POC</span>
          </div>
        </div>
        <nav className="main-nav" aria-label="Main navigation">
          <NavLink to="/meetings" className={({ isActive }) => (isActive ? 'active' : '')}>
            Meetings
          </NavLink>
          <NavLink to="/reports" className={({ isActive }) => (isActive ? 'active' : '')}>
            Past meetings
          </NavLink>
          <NavLink to="/users" className={({ isActive }) => (isActive ? 'active' : '')}>
            Users
          </NavLink>
        </nav>
        <div className="header-meta">
          <MockBadge />
        </div>
      </header>

      <main className="app-main" key={location.pathname}>
        <Routes>
          <Route path="/" element={<Navigate to="/meetings" replace />} />
          <Route path="/meetings" element={<MeetingsPage />} />
          <Route path="/meetings/:meetingId" element={<MeetingDetailPage />} />
          <Route path="/reports" element={<PastMeetingsPage />} />
          <Route path="/users" element={<UsersPage />} />
          <Route path="*" element={<Navigate to="/meetings" replace />} />
        </Routes>
      </main>
    </div>
  )
}

function MockBadge() {
  const { data } = useQuery({
    queryKey: ['config'],
    queryFn: api.config,
    staleTime: 60_000,
  })

  if (!data) return null
  return (
    <span
      className={`badge ${data.zoom_mock ? 'mock' : 'live'}`}
      title={
        data.zoom_mock
          ? 'Using the local mock Zoom service. No real Zoom calls are made.'
          : 'Using real Zoom API credentials.'
      }
    >
      {data.zoom_mock ? 'Mock mode' : 'Live Zoom'}
    </span>
  )
}

export default App
