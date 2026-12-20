<<<<<<< HEAD
﻿import { useQuery } from '@tanstack/react-query'
=======
import { useQuery } from '@tanstack/react-query'
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53
import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'

import { api } from './api'
import { MeetingDetailPage } from './pages/MeetingDetailPage'
import { MeetingsPage } from './pages/MeetingsPage'
<<<<<<< HEAD
import { PastMeetingsPage } from './pages/PastMeetingsPage'
=======
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53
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
<<<<<<< HEAD
          <NavLink to="/reports" className={({ isActive }) => (isActive ? 'active' : '')}>
            Past meetings
          </NavLink>
=======
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53
          <NavLink to="/users" className={({ isActive }) => (isActive ? 'active' : '')}>
            Users
          </NavLink>
        </nav>
<<<<<<< HEAD
        <div className="header-meta">
          <MockBadge />
        </div>
=======
        <MockBadge />
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53
      </header>

      <main className="app-main" key={location.pathname}>
        <Routes>
          <Route path="/" element={<Navigate to="/meetings" replace />} />
          <Route path="/meetings" element={<MeetingsPage />} />
          <Route path="/meetings/:meetingId" element={<MeetingDetailPage />} />
<<<<<<< HEAD
          <Route path="/reports" element={<PastMeetingsPage />} />
          <Route path="/users" element={<UsersPage />} />
          <Route path="*" element={<Navigate to="/meetings" replace />} />
=======
          <Route path="/users" element={<UsersPage />} />
          <Route
            path="*"
            element={
              <div className="empty-state">
                <h1>Page not found</h1>
                <p>The page you were looking for does not exist.</p>
                <NavLink className="button primary" to="/meetings">
                  Back to meetings
                </NavLink>
              </div>
            }
          />
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53
        </Routes>
      </main>
    </div>
  )
}

function MockBadge() {
<<<<<<< HEAD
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
=======
  const { data } = useQuery({ queryKey: ['config'], queryFn: api.config, staleTime: 60_000 })
  if (!data?.zoom_mock) return null
  return <span className="badge mock">Mock mode</span>
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53
}

export default App
