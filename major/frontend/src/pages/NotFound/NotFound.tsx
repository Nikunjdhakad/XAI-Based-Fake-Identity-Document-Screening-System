import { Link } from 'react-router-dom';
import { ShieldX } from 'lucide-react';

export function NotFound() {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', minHeight: '60vh', textAlign: 'center',
      gap: '16px', padding: '40px', animation: 'fadeIn 0.2s ease',
    }}>
      <div style={{
        width: 64, height: 64, borderRadius: 'var(--radius-lg)',
        background: 'var(--bg-surface-2)', border: '1px solid var(--border)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: 'var(--text-muted)', marginBottom: 8,
      }}>
        <ShieldX size={32} />
      </div>
      <div style={{ fontSize: 48, fontWeight: 700, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', lineHeight: 1 }}>
        404
      </div>
      <h1 style={{ margin: 0, color: 'var(--text-primary)' }}>Page Not Found</h1>
      <p style={{ color: 'var(--text-secondary)', maxWidth: 400, lineHeight: 1.6 }}>
        The page you're looking for doesn't exist or you may not have access to it.
      </p>
      <Link to="/dashboard" className="btn btn-primary" style={{ marginTop: 8 }}>
        Go to Dashboard
      </Link>
    </div>
  );
}
