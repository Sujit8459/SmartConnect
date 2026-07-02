import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    // In production you'd send this to a logging service like Sentry
    console.error('App error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          minHeight: '100vh', background: 'var(--bg-base)', display: 'flex',
          alignItems: 'center', justifyContent: 'center', flexDirection: 'column',
          gap: 16, padding: 32, textAlign: 'center',
        }}>
          <div style={{ width: 56, height: 56, borderRadius: 16, background: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <span style={{ color: '#fff', fontWeight: 700, fontSize: 18 }}>SC</span>
          </div>
          <h1 style={{ color: 'var(--text-primary)', fontSize: 22, fontWeight: 700 }}>Something went wrong</h1>
          <p style={{ color: 'var(--text-faint)', fontSize: 14, maxWidth: 320 }}>
            An unexpected error occurred. Your data is safe — try refreshing the page.
          </p>
          <button
            onClick={() => window.location.reload()}
            style={{ padding: '10px 24px', borderRadius: 12, border: 'none', background: 'var(--accent)', color: '#fff', fontWeight: 600, cursor: 'pointer', fontSize: 14 }}
          >
            Refresh Page
          </button>
          {import.meta.env.DEV && this.state.error && (
            <pre style={{ color: 'var(--danger)', fontSize: 12, maxWidth: 600, overflow: 'auto', textAlign: 'left', background: 'var(--bg-elevated)', padding: 12, borderRadius: 8 }}>
              {this.state.error.toString()}
            </pre>
          )}
        </div>
      );
    }
    return this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
