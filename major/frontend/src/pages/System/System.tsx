import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { api } from '../../api/client';
import ErrorMessage from '../../components/ErrorMessage/ErrorMessage';
import { useAuth } from '../../context/AuthContext';
import type { HealthStatus } from '../../types';
import styles from './System.module.css';

const PIPELINE_MODULES = [
  { key: 'OCR',             name: 'OCR Text Extraction',  engine: 'Tesseract OCR',       desc: 'Extracts raw text, page counts, and token confidence metrics.' },
  { key: 'FORENSICS',       name: 'Image Forensics',      engine: 'OpenCV ELA / Noise',  desc: 'Detects compression discrepancies, noise variance, and edge anomalies.' },
  { key: 'METADATA',        name: 'Metadata Inspection',  engine: 'Pillow / PyMuPDF',    desc: 'Audits EXIF and PDF creator/producer headers and date consistency.' },
  { key: 'IDENTITY',        name: 'Identity Consistency', engine: 'Rule Engine',         desc: 'Cross-validates extracted identifiers, dates, and field structure.' },
  { key: 'FACE',            name: 'Face Verification',    engine: 'Haar + HOG',          desc: 'Compares document portrait against optional reference photo.' },
  { key: 'AI_MANIPULATION', name: 'AI Screening',         engine: 'Spectral & Ghost',    desc: 'Evaluates frequency spectra, JPEG ghosts, gradients, and texture regularity.' },
];

function statusClass(val: string | undefined) {
  if (!val) return styles.pillWarn;
  if (val === 'UP') return styles.pillUp;
  if (val === 'UNKNOWN') return styles.pillWarn;
  return styles.pillDown;
}

export function System() {
  const { user } = useAuth();
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchHealth = useCallback(() => {
    setLoading(true);
    setError('');
    api.get<HealthStatus>('/health')
      .then(setHealth)
      .catch(e => setError(e.message || 'Unable to reach backend health endpoint'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    let cancelled = false;
    api.get<HealthStatus>('/health')
      .then(h => { if (!cancelled) { setHealth(h); setError(''); } })
      .catch(e => { if (!cancelled) setError(e.message || 'Unable to reach backend health endpoint'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  return (
    <div>
      <div className="page-header">
        <div className="page-header-inner">
          <div>
            <h1>System &amp; Profile</h1>
            <p className="page-subtitle">Authenticated analyst details and live backend service telemetry</p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={fetchHealth} disabled={loading}>
            <RefreshCw size={13} className={loading ? 'spinner' : undefined} />
            {loading ? 'Checking…' : 'Refresh Health'}
          </button>
        </div>
      </div>

      <div className="page-body">
        {error && <ErrorMessage message={error} />}

        <div className={styles.grid2}>
          <section className="panel">
            <div className={styles.panelHead}>
              <h2 className={styles.panelTitle}>Analyst Account</h2>
              {user && <span className={styles.panelMeta}>{user.role}</span>}
            </div>
            {user && (
              <div className={styles.propList}>
                <div className={styles.propRow}>
                  <span className={styles.propKey}>Full Name</span>
                  <span className={styles.propVal}>{user.fullName}</span>
                </div>
                <div className={styles.propRow}>
                  <span className={styles.propKey}>Username</span>
                  <span className={`mono ${styles.propVal}`}>{user.username}</span>
                </div>
                <div className={styles.propRow}>
                  <span className={styles.propKey}>Email</span>
                  <span className={styles.propVal}>{user.email}</span>
                </div>
                <div className={styles.propRow}>
                  <span className={styles.propKey}>Account ID</span>
                  <span className={`mono ${styles.propVal}`}>{user.id}</span>
                </div>
                <div className={styles.propRow}>
                  <span className={styles.propKey}>Member Since</span>
                  <span className={`num ${styles.propVal}`}>
                    {new Date(user.createdAt).toLocaleDateString('en-GB', {
                      day: '2-digit', month: 'short', year: 'numeric',
                    })}
                  </span>
                </div>
              </div>
            )}
          </section>

          <section className="panel">
            <div className={styles.panelHead}>
              <h2 className={styles.panelTitle}>Service Health</h2>
              {health?.timestamp && (
                <span className={styles.panelMeta}>
                  {new Date(health.timestamp).toLocaleTimeString('en-GB')}
                </span>
              )}
            </div>
            <div className={styles.propList}>
              <div className={styles.propRow}>
                <div>
                  <div className={styles.serviceName}>Backend API</div>
                  <div className={styles.serviceSub}>{health?.service ?? 'verilens-backend'}</div>
                </div>
                <span className={`${styles.pill} ${error ? styles.pillDown : statusClass(health?.status)}`}>
                  {error ? 'DOWN' : (health?.status ?? 'CHECKING')}
                </span>
              </div>
              <div className={styles.propRow}>
                <div>
                  <div className={styles.serviceName}>PostgreSQL Database</div>
                  <div className={styles.serviceSub}>Documents, tasks, audit logs &amp; reports</div>
                </div>
                <span className={`${styles.pill} ${error ? styles.pillDown : statusClass(health?.database)}`}>
                  {error ? 'DOWN' : (health?.database ?? 'CHECKING')}
                </span>
              </div>
              <div className={styles.propRow}>
                <div>
                  <div className={styles.serviceName}>Python AI Service</div>
                  <div className={styles.serviceSub}>Forensic &amp; deep learning screening engine</div>
                </div>
                <span className={`${styles.pill} ${error ? styles.pillDown : statusClass(health?.aiService)}`}>
                  {error ? 'DOWN' : (health?.aiService ?? 'CHECKING')}
                </span>
              </div>
            </div>
          </section>
        </div>

        <section className="panel" style={{ overflow: 'hidden' }}>
          <div className={styles.panelHead}>
            <h2 className={styles.panelTitle}>Screening Modules</h2>
            <span className={styles.panelMeta}>6 active signals</span>
          </div>
          <div className={styles.tableScroll}>
            <table>
              <thead>
                <tr>
                  <th>Module</th>
                  <th>Key</th>
                  <th>Engine</th>
                  <th>Scope</th>
                </tr>
              </thead>
              <tbody>
                {PIPELINE_MODULES.map(m => (
                  <tr key={m.key} style={{ cursor: 'default' }}>
                    <td style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{m.name}</td>
                    <td className="mono" style={{ color: 'var(--text-muted)' }}>{m.key}</td>
                    <td style={{ color: 'var(--text-secondary)', fontSize: 12.5 }}>{m.engine}</td>
                    <td style={{ color: 'var(--text-secondary)', fontSize: 12.5 }}>{m.desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
