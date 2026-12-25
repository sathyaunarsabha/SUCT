import { useState } from 'react';
import { Lock, LogIn } from 'lucide-react';
import { createAuthSession, EXPECTED_PASS, EXPECTED_USER } from '../utils/authSession';

export default function LoginGate({ onAuthenticated }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (username.trim() !== EXPECTED_USER || password !== EXPECTED_PASS) {
      setError('Invalid username or password.');
      return;
    }
    setError('');
    onAuthenticated(createAuthSession());
  };

  return (
    <div className="auth-backdrop">
      <form className="auth-card" onSubmit={handleSubmit}>
        <div className="auth-head">
          <div className="auth-icon">
            <Lock size={18} />
          </div>
          <div>
            <h1>SUCT Requirement Management System</h1>
            <p>Sign in to access your workspace (stays signed in for 24 hours)</p>
          </div>
        </div>

        <label className="auth-field">
          <span>Username</span>
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Enter username"
            autoComplete="username"
            autoFocus
            required
          />
        </label>

        <label className="auth-field">
          <span>Password</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter password"
            autoComplete="current-password"
            required
          />
        </label>

        {error && <div className="auth-error">{error}</div>}

        <button type="submit" className="auth-submit">
          <LogIn size={15} />
          <span>Sign In</span>
        </button>
      </form>
    </div>
  );
}
