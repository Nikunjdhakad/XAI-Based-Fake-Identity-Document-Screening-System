import { useCallback, useEffect, useState } from 'react';
import {
  BrainCircuit, Cpu, Database, FileSearch, Fingerprint,
  RefreshCw, ScanFace, Server, Shield, UserCheck,
} from 'lucide-react';
import { api } from '../../api/client';
import ErrorMessage from '../../components/ErrorMessage/ErrorMessage';
import { useAuth } from '../../context/AuthContext';
import type { HealthStatus } from '../../types';
import styles from './System.module.css';

const PIPELINE_MODULES = [
  { key: 'OCR', title: 'OCR Extraction', icon: FileSearch, desc: 'Extracts text, document identifiers, and confidence metrics via Tesseract.' },
  { key: 'FORENSICS', title: 'Image Forensics', icon: Fingerprint, desc: 'Error Level Analysis (ELA), noise floor variance, and edge density anomaly detection.' },
  { key: 'METADATA', title: 'Metadata Inspection', icon: Database, desc: 'Inspects EXIF/PDF creation properties, software signatures, and timestamp anomalies.' },
  { key: 'IDENTITY', title: 'Identity Consistency', icon: Shield, desc: 'Cross-checks dates, required fields, and structural rules across extracted OCR text.' },
  { key: 'FACE', title: 'Face Verification', icon: ScanFace, desc: 'Compares document portrait against an optional reference photo using biometric similarity.' },
  { key: 'AI_MANIPULATION', title: 'AI Screening', icon: BrainCircuit, desc: 'Frequency-domain, JPEG ghost, gradient, and texture regularity manipulation screening.' },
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
    <div className={styles.page}>
      <div className={styles.pageHeader}>
        <div>
          <h1>System &amp; Profile</h1>
          <p className={styles.subtitle}>Analyst account credentials and live service telemetry</p>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={fetchHealth} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'spinner' : undefined} />
          {loading ? 'Checking…' : 'Refresh Health'}
        </button>
      </div>

      {error && <ErrorMessage message={error} />}

      <div className={styles.grid2}>
        {/* ── Analyst profile ── */}
        <div className="card">
          <div className={styles.sectionHeader}>
            <h3 className={styles.sectionTitle}>
              <UserCheck size={16} className={styles.sectionIcon} />
              Analyst Profile
            </h3>
          </div>
          {user && (
            <dl className={styles.dl}>
              <dt>Full Name</dt><dd>{user.fullName}</dd>
              <dt>Username</dt><dd className="mono">{user.username}</dd>
              <dt>Email</dt><dd>{user.email}</dd>
              <dt>Role</dt><dd className="mono">{user.role}</dd>
              <dt>Account ID</dt><dd className="mono">{user.id}</dd>
              <dt>Created</dt>
              <dd>{new Date(user.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</dd>
            </dl>
          )}
        </div>

        {/* ── Live Infrastructure Health ── */}
        <div className="card">
          <div className={styles.sectionHeader}>
            <h3 className={styles.sectionTitle}>
              <Server size={16} className={styles.sectionIcon} />
              Service Health
            </h3>
          </div>
          <div className={styles.serviceList}>
            <div className={styles.serviceRow}>
              <div className={styles.serviceLeft}>
                <Server size={16} className={styles.serviceIcon} />
                <div>
                  <div className={styles.serviceName}>Backend API</div>
                  <div className={styles.serviceSub}>{health?.service ?? 'verilens-backend'}</div>
                </div>
              </div>
              <span className={`${styles.pill} ${error ? styles.pillDown : statusClass(health?.status)}`}>
                {error ? 'DOWN' : (health?.status ?? 'CHECKING')}
              </span>
            </div>

            <div className={styles.serviceRow}>
              <div className={styles.serviceLeft}>
                <Database size={16} className={styles.serviceIcon} />
                <div>
                  <div className={styles.serviceName}>PostgreSQL Database</div>
                  <div className={styles.serviceSub}>Documents, audit logs &amp; results</div>
                </div>
              </div>
              <span className={`${styles.pill} ${error ? styles.pillDown : statusClass(health?.database)}`}>
                {error ? 'DOWN' : (health?.database ?? 'CHECKING')}
              </span>
            </div>

            <div className={styles.serviceRow}>
              <div className={styles.serviceLeft}>
                <Cpu size={16} className={styles.serviceIcon} />
                <div>
                  <div className={styles.serviceName}>Python AI Screening Engine</div>
                  <div className={styles.serviceSub}>OCR, Forensics, Face &amp; AI Models</div>
                </div>
              </div>
              <span className={`${styles.pill} ${error ? styles.pillDown : statusClass(health?.aiService)}`}>
                {error ? 'DOWN' : (health?.aiService ?? 'CHECKING')}
              </span>
            </div>
          </div>

          {health?.timestamp && (
            <div className={styles.checkedAt}>
              Last verified: {new Date(health.timestamp).toLocaleString('en-GB')}
            </div>
          )}
        </div>
      </div>

      {/* ── Screening Pipeline Capabilities ── */}
      <div className="card">
        <div className={styles.sectionHeader}>
          <h3 className={styles.sectionTitle}>
            <Shield size={16} className={styles.sectionIcon} />
            Active Screening Pipeline Modules
          </h3>
        </div>
        <div className={styles.modulesGrid}>
          {PIPELINE_MODULES.map(m => {
            const Icon = m.icon;
            return (
              <div key={m.key} className={styles.moduleCard}>
                <div className={styles.moduleHead}>
                  <Icon size={15} className={styles.sectionIcon} />
                  <span>{m.title}</span>
                </div>
                <p className={styles.moduleDesc}>{m.desc}</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
