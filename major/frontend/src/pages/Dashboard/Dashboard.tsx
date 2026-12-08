import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Activity, AlertTriangle, ArrowRight, CheckCircle2, FileText, Plus } from 'lucide-react';
import { api } from '../../api/client';
import { RiskBadge } from '../../components/RiskBadge/RiskBadge';
import { StatusBadge } from '../../components/StatusBadge/StatusBadge';
import type { DocumentResponse, HealthStatus, Page } from '../../types';
import styles from './Dashboard.module.css';

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric',
  });
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function Dashboard() {
  const [docs, setDocs] = useState<DocumentResponse[]>([]);
  const [total, setTotal] = useState(0);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [healthErr, setHealthErr] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    Promise.all([
      api.get<Page<DocumentResponse>>('/documents?page=0&size=10&sort=createdAt'),
      api.get<HealthStatus>('/health').catch(() => null),
    ])
      .then(([p, h]) => {
        setDocs(p.content);
        setTotal(p.totalElements);
        if (h) setHealth(h);
        else setHealthErr(true);
      })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const highRisk = docs.filter(d => d.riskLevel === 'HIGH').length;
  const mediumRisk = docs.filter(d => d.riskLevel === 'MEDIUM').length;
  const lowRisk = docs.filter(d => d.riskLevel === 'LOW').length;
  const pendingRisk = docs.length - highRisk - mediumRisk - lowRisk;
  const completed = docs.filter(d => d.status === 'COMPLETED' || d.status === 'PARTIALLY_COMPLETED').length;

  const systemOk = !healthErr && health?.status === 'UP' && health?.database === 'UP' && health?.aiService === 'UP';

  return (
    <div className={styles.page}>
      <div className={styles.pageHeader}>
        <div>
          <h1>Dashboard</h1>
          <p className={styles.subtitle}>Overview of your document screenings</p>
        </div>
        <Link to="/upload" className="btn btn-primary">
          <Plus size={16} /> New Screening
        </Link>
      </div>

      {/* ── Stat cards ── */}
      <div className={styles.stats}>
        <div className={styles.statCard}>
          <div className={`${styles.statIcon} ${styles.blue}`}><FileText size={20} /></div>
          <div>
            <div className={styles.statLabel}>Total Screened</div>
            <div className={styles.statValue}>{loading ? '…' : total}</div>
          </div>
        </div>
        <div className={styles.statCard}>
          <div className={`${styles.statIcon} ${styles.red}`}><AlertTriangle size={20} /></div>
          <div>
            <div className={styles.statLabel}>High Risk</div>
            <div className={styles.statValue}>{loading ? '…' : highRisk}</div>
            {!loading && docs.length > 0 && <div className={styles.statHint}>of last {docs.length}</div>}
          </div>
        </div>
        <div className={styles.statCard}>
          <div className={`${styles.statIcon} ${styles.green}`}><CheckCircle2 size={20} /></div>
          <div>
            <div className={styles.statLabel}>Completed</div>
            <div className={styles.statValue}>{loading ? '…' : completed}</div>
            {!loading && docs.length > 0 && <div className={styles.statHint}>of last {docs.length}</div>}
          </div>
        </div>
        <Link to="/system" className={styles.statCard} style={{ textDecoration: 'none' }}>
          <div className={`${styles.statIcon} ${systemOk ? styles.green : styles.amber}`}><Activity size={20} /></div>
          <div>
            <div className={styles.statLabel}>System</div>
            <div
              className={styles.statStatus}
              style={{ color: healthErr ? 'var(--risk-high)' : systemOk ? 'var(--risk-low)' : 'var(--risk-medium)' }}
            >
              <span
                className={styles.statusDot}
                style={{ background: healthErr ? 'var(--risk-high)' : systemOk ? 'var(--risk-low)' : 'var(--risk-medium)' }}
              />
              {healthErr ? 'Offline' : !health ? 'Checking…' : systemOk ? 'Operational' : 'Degraded'}
            </div>
            {health && (
              <div className={styles.statHint}>
                DB: {health.database} · AI: {health.aiService}
              </div>
            )}
          </div>
        </Link>
      </div>

      {/* ── Risk Distribution Bar ── */}
      {!loading && docs.length > 0 && (
        <div className={styles.distCard}>
          <div className={styles.distHeader}>
            <span className={styles.distTitle}>Recent Risk Distribution</span>
            <div className={styles.distLegend}>
              <span className={styles.distLegendItem}>
                <span className={styles.distDot} style={{ background: 'var(--risk-low)' }} />
                Low ({lowRisk})
              </span>
              <span className={styles.distLegendItem}>
                <span className={styles.distDot} style={{ background: 'var(--risk-medium)' }} />
                Medium ({mediumRisk})
              </span>
              <span className={styles.distLegendItem}>
                <span className={styles.distDot} style={{ background: 'var(--risk-high)' }} />
                High ({highRisk})
              </span>
              {pendingRisk > 0 && (
                <span className={styles.distLegendItem}>
                  <span className={styles.distDot} style={{ background: 'var(--text-muted)' }} />
                  Unscored ({pendingRisk})
                </span>
              )}
            </div>
          </div>
          <div className={styles.distBar} role="img" aria-label={`Risk distribution across ${docs.length} recent documents`}>
            {lowRisk > 0 && (
              <div className={styles.distSeg} style={{ width: `${(lowRisk / docs.length) * 100}%`, background: 'var(--risk-low)' }} />
            )}
            {mediumRisk > 0 && (
              <div className={styles.distSeg} style={{ width: `${(mediumRisk / docs.length) * 100}%`, background: 'var(--risk-medium)' }} />
            )}
            {highRisk > 0 && (
              <div className={styles.distSeg} style={{ width: `${(highRisk / docs.length) * 100}%`, background: 'var(--risk-high)' }} />
            )}
            {pendingRisk > 0 && (
              <div className={styles.distSeg} style={{ width: `${(pendingRisk / docs.length) * 100}%`, background: 'var(--border)' }} />
            )}
          </div>
        </div>
      )}

      {/* ── Recent screenings ── */}
      <div className={`card ${styles.tableCard}`}>
        <div className={styles.tableHeader}>
          <h3>Recent Screenings</h3>
          <Link to="/history" style={{ fontSize: 13 }}>View all →</Link>
        </div>

        {loading && <p className={styles.stateMsg}>Loading…</p>}
        {error && <p className={styles.stateMsg} style={{ color: 'var(--risk-high)' }}>{error}</p>}

        {!loading && !error && docs.length === 0 && (
          <div className={styles.empty}>
            <FileText size={40} className={styles.emptyIcon} />
            <p>No screenings yet.</p>
            <Link to="/upload" className="btn btn-primary" style={{ marginTop: 16 }}>
              <Plus size={16} /> Upload your first document
            </Link>
          </div>
        )}

        {!loading && docs.length > 0 && (
          <div className={styles.tableScroll}>
            <table>
              <thead>
                <tr>
                  <th>Document</th><th>Type</th><th>Size</th>
                  <th>Status</th><th>Risk</th><th>Date</th><th></th>
                </tr>
              </thead>
              <tbody>
                {docs.map(doc => {
                  const isResultsReady = doc.status === 'COMPLETED' || doc.status === 'PARTIALLY_COMPLETED';
                  return (
                    <tr key={doc.id} onClick={() => navigate(`/documents/${doc.id}`)}>
                      <td><span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{doc.filename}</span></td>
                      <td style={{ color: 'var(--text-secondary)' }}>{doc.documentType}</td>
                      <td className="mono" style={{ color: 'var(--text-muted)' }}>{formatBytes(doc.fileSize)}</td>
                      <td><StatusBadge status={doc.status} /></td>
                      <td><RiskBadge level={doc.riskLevel} /></td>
                      <td style={{ color: 'var(--text-muted)' }}>{formatDate(doc.uploadedAt)}</td>
                      <td style={{ textAlign: 'right' }}>
                        <Link
                          to={isResultsReady ? `/documents/${doc.id}/results` : `/documents/${doc.id}`}
                          className={styles.actionLink}
                          onClick={e => e.stopPropagation()}
                        >
                          {isResultsReady ? 'Results' : 'Open'} <ArrowRight size={12} />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
