import { useQuery } from '@tanstack/react-query'
import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'

import { api } from './api'
import { MeetingDetailPage } from './pages/MeetingDetailPage'
import { MeetingsPage } from './pages/MeetingsPage'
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
          <NavLink to="/users" className={({ isActive }) => (isActive ? 'active' : '')}>
            Users
          </NavLink>
        </nav>
        <MockBadge />
      </header>

      <main className="app-main" key={location.pathname}>
        <Routes>
          <Route path="/" element={<Navigate to="/meetings" replace />} />
          <Route path="/meetings" element={<MeetingsPage />} />
          <Route path="/meetings/:meetingId" element={<MeetingDetailPage />} />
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
        </Routes>
      </main>
    </div>
  )
}

function MockBadge() {
  const { data } = useQuery({ queryKey: ['config'], queryFn: api.config, staleTime: 60_000 })
  if (!data?.zoom_mock) return null
  return <span className="badge mock">Mock mode</span>
}

export default App
