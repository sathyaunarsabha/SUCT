import { Component, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

class AppErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      const msg = this.state.error?.message || 'Unexpected render error';
      const stack = this.state.error?.stack || '';
      return (
        <div style={{ padding: 24, fontFamily: 'system-ui, sans-serif', color: '#f8fafc', background: '#0b1120', minHeight: '100vh' }}>
          <h2 style={{ color: '#f87171', marginTop: 0 }}>UI Error Detected</h2>
          <p style={{ color: '#cbd5e1' }}>{msg}</p>
          {stack && (
            <pre style={{ background: '#0f172a', padding: 12, borderRadius: 8, overflow: 'auto', fontSize: 12, color: '#94a3b8' }}>
              {stack}
            </pre>
          )}
          <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{ padding: '8px 14px', borderRadius: 6, border: '1px solid #334155', background: '#1e293b', color: '#f8fafc', cursor: 'pointer' }}
            >
              Reload Page
            </button>
            <button
              type="button"
              onClick={() => {
                try {
                  localStorage.removeItem('suct-sdd-filters-v1');
                  localStorage.removeItem('suct-specs-sdd-v1');
                  localStorage.removeItem('suct-mermaid-studio-v2');
                } catch {
                  // ignore
                }
                window.location.reload();
              }}
              style={{ padding: '8px 14px', borderRadius: 6, border: '1px solid #ef4444', background: '#7f1d1d', color: '#fef2f2', cursor: 'pointer' }}
            >
              Reset Local Cache &amp; Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </StrictMode>,
)
