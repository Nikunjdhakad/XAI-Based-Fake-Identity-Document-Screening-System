import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, FileText, Plus, Upload } from 'lucide-react';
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
  const healthColor = healthErr ? 'var(--risk-high)' : !health ? 'var(--text-muted)' : systemOk ? 'var(--risk-low)' : 'var(--risk-medium)';

  return (
    <div>
      <div className="page-header">
        <div className="page-header-inner">
          <div>
            <h1>Overview</h1>
            <p className="page-subtitle">Recent document intake, risk verdicts, and screening pipeline status</p>
          </div>
          <Link to="/upload" className="btn btn-primary">
            <Plus size={15} /> New Screening
          </Link>
        </div>
      </div>

      <div className="page-body">
        {/* ── Unified 4-cell KPI strip ── */}
        <section className={styles.kpiStrip} aria-label="Key metrics">
          <div className={styles.kpiCell}>
            <div className={styles.kpiTop}>
              <span className={styles.kpiLabel}>Total Screened</span>
              <span className={styles.kpiMeta}>All time</span>
            </div>
            <div className={styles.kpiValue}>{loading ? '—' : total}</div>
          </div>

          <div className={styles.kpiCell}>
            <div className={styles.kpiTop}>
              <span className={styles.kpiLabel}>High Risk Flagged</span>
              {!loading && docs.length > 0 && <span className={styles.kpiMeta}>Last {docs.length}</span>}
            </div>
            <div className={`${styles.kpiValue} ${highRisk > 0 ? styles.kpiValueHigh : ''}`}>
              {loading ? '—' : highRisk}
            </div>
          </div>

          <div className={styles.kpiCell}>
            <div className={styles.kpiTop}>
              <span className={styles.kpiLabel}>Completed</span>
              {!loading && docs.length > 0 && (
                <span className={styles.kpiMeta}>
                  {Math.round((completed / docs.length) * 100)}%
                </span>
              )}
            </div>
            <div className={styles.kpiValue}>{loading ? '—' : completed}</div>
          </div>

          <Link to="/system" className={styles.kpiCell}>
            <div className={styles.kpiTop}>
              <span className={styles.kpiLabel}>Pipeline Services</span>
              <span className={styles.kpiMeta}>
                {health ? `DB ${health.database} · AI ${health.aiService}` : 'Status'}
              </span>
            </div>
            <div className={styles.healthStatus} style={{ color: healthColor }}>
              <span className={styles.healthDot} style={{ background: healthColor }} />
              {healthErr ? 'Offline' : !health ? 'Checking…' : systemOk ? 'Operational' : 'Degraded'}
            </div>
          </Link>
        </section>

        {/* ── Two-column workspace ── */}
        <div className={styles.workspace}>
          {/* Main screenings table */}
          <div className="panel" style={{ overflow: 'hidden' }}>
            <div className={styles.panelHeader}>
              <h2 className={styles.panelTitle}>Recent Screenings</h2>
              <Link to="/history" className={styles.panelLink}>
                All screenings <ArrowRight size={13} />
              </Link>
            </div>

            {loading && <p className={styles.stateMsg}>Loading recent documents…</p>}
            {error && <p className={styles.stateMsg} style={{ color: 'var(--risk-high)' }}>{error}</p>}

            {!loading && !error && docs.length === 0 && (
              <div className={styles.empty}>
                <FileText size={32} className={styles.emptyIcon} />
                <p style={{ fontSize: 13.5, fontWeight: 500, color: 'var(--text-primary)' }}>No documents screened yet</p>
                <p style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>Upload an identity document, certificate, or report to begin.</p>
                <Link to="/upload" className="btn btn-primary btn-sm" style={{ marginTop: 6 }}>
                  <Upload size={14} /> Upload Document
                </Link>
              </div>
            )}

            {!loading && docs.length > 0 && (
              <div className={styles.tableScroll}>
                <table>
                  <thead>
                    <tr>
                      <th>Document</th>
                      <th>Category</th>
                      <th>Size</th>
                      <th>Status</th>
                      <th>Risk</th>
                      <th>Uploaded</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {docs.map(doc => {
                      const isResultsReady = doc.status === 'COMPLETED' || doc.status === 'PARTIALLY_COMPLETED';
                      return (
                        <tr key={doc.id} onClick={() => navigate(`/documents/${doc.id}`)}>
                          <td><span className={styles.docName}>{doc.filename}</span></td>
                          <td style={{ color: 'var(--text-secondary)', fontSize: 12.5 }}>{doc.documentType}</td>
                          <td className="mono" style={{ color: 'var(--text-muted)' }}>{formatBytes(doc.fileSize)}</td>
                          <td><StatusBadge status={doc.status} /></td>
                          <td><RiskBadge level={doc.riskLevel} /></td>
                          <td className="num" style={{ color: 'var(--text-muted)', fontSize: 12 }}>{formatDate(doc.uploadedAt)}</td>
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

          {/* Right inspector rail */}
          <aside className={styles.rail}>
            <div className="panel">
              <div className={styles.panelHeader}>
                <h2 className={styles.panelTitle}>Risk Distribution</h2>
                <span className="mono" style={{ color: 'var(--text-muted)', fontSize: 11 }}>
                  {docs.length} recent
                </span>
              </div>
              <div className={styles.railBody}>
                {docs.length > 0 ? (
                  <>
                    <div className={styles.distBar} role="img" aria-label="Risk distribution bar">
                      {lowRisk > 0 && <div className={styles.distSeg} style={{ width: `${(lowRisk / docs.length) * 100}%`, background: 'var(--risk-low)' }} />}
                      {mediumRisk > 0 && <div className={styles.distSeg} style={{ width: `${(mediumRisk / docs.length) * 100}%`, background: 'var(--risk-medium)' }} />}
                      {highRisk > 0 && <div className={styles.distSeg} style={{ width: `${(highRisk / docs.length) * 100}%`, background: 'var(--risk-high)' }} />}
                      {pendingRisk > 0 && <div className={styles.distSeg} style={{ width: `${(pendingRisk / docs.length) * 100}%`, background: 'var(--border-strong)' }} />}
                    </div>
                    <div className={styles.breakdownList}>
                      <div className={styles.breakdownRow}>
                        <span className={styles.breakdownLeft}><span className={styles.dot} style={{ background: 'var(--risk-low)' }} />Low risk</span>
                        <span className={styles.breakdownVal}>{lowRisk}</span>
                      </div>
                      <div className={styles.breakdownRow}>
                        <span className={styles.breakdownLeft}><span className={styles.dot} style={{ background: 'var(--risk-medium)' }} />Medium risk</span>
                        <span className={styles.breakdownVal}>{mediumRisk}</span>
                      </div>
                      <div className={styles.breakdownRow}>
                        <span className={styles.breakdownLeft}><span className={styles.dot} style={{ background: 'var(--risk-high)' }} />High risk</span>
                        <span className={styles.breakdownVal}>{highRisk}</span>
                      </div>
                      {pendingRisk > 0 && (
                        <div className={styles.breakdownRow}>
                          <span className={styles.breakdownLeft}><span className={styles.dot} style={{ background: 'var(--text-muted)' }} />Unscored</span>
                          <span className={styles.breakdownVal}>{pendingRisk}</span>
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  <p className={styles.intakeDesc}>Distribution appears once documents are screened.</p>
                )}
              </div>
            </div>

            <div className="panel">
              <div className={styles.panelHeader}>
                <h2 className={styles.panelTitle}>Intake Specifications</h2>
              </div>
              <div className={styles.railBody}>
                <p className={styles.intakeDesc}>
                  Submit a document for automated OCR, ELA/noise forensics, metadata verification, and AI manipulation screening.
                </p>
                <div className={styles.intakeSpecs}>
                  <div className={styles.intakeSpecRow}><span>Formats</span><span>PDF, JPG, PNG</span></div>
                  <div className={styles.intakeSpecRow}><span>Size limit</span><span>20 MB</span></div>
                  <div className={styles.intakeSpecRow}><span>Reference photo</span><span>Optional JPG/PNG</span></div>
                </div>
                <Link to="/upload" className="btn btn-ghost btn-sm" style={{ width: '100%' }}>
                  <Upload size={13} /> Go to Intake Form
                </Link>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
