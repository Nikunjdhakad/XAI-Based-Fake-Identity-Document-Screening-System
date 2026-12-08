import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

export function NotFound() {
  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '70vh',
      textAlign: 'center',
      gap: 12,
      padding: 32,
    }}>
      <span className="mono" style={{ fontSize: 13, color: 'var(--text-muted)', letterSpacing: '0.08em' }}>
        404 · NOT FOUND
      </span>
      <h1>Page not found</h1>
      <p style={{ color: 'var(--text-secondary)', maxWidth: 380, fontSize: 13, lineHeight: 1.6 }}>
        The requested document or workspace view does not exist or you do not have permission to view it.
      </p>
      <Link to="/dashboard" className="btn btn-primary btn-sm" style={{ marginTop: 8 }}>
        <ArrowLeft size={14} /> Return to Overview
      </Link>
    </div>
  );
}
