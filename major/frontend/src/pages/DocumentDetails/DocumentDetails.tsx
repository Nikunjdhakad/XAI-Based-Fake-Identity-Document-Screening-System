import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Activity, ArrowRight, Eye, Play, Trash2 } from 'lucide-react';
import { api, ApiException } from '../../api/client';
import ErrorMessage from '../../components/ErrorMessage/ErrorMessage';
import { RiskBadge } from '../../components/RiskBadge/RiskBadge';
import { StatusBadge } from '../../components/StatusBadge/StatusBadge';
import type { DocumentResponse } from '../../types';
import styles from './DocumentDetails.module.css';

function formatDate(iso: string) {
  return new Date(iso).toLocaleString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

function formatBytes(b: number) {
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`;
  return `${(b / 1024 / 1024).toFixed(1)} MB`;
}

export function DocumentDetails() {
  const { id } = useParams<{ id: string }>();
  const [doc, setDoc] = useState<DocumentResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (!id) return;
    api.get<DocumentResponse>(`/documents/${id}`)
      .then(setDoc)
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, [id]);

  async function handleDelete() {
    if (!id) return;
    setDeleting(true);
    try {
      await api.delete(`/documents/${id}`);
      navigate('/history');
    } catch (e) {
      setError(e instanceof ApiException ? e.message : 'Delete failed');
      setDeleting(false);
      setConfirmDelete(false);
    }
  }

  if (loading) return <div className={styles.state}><span className="spinner" /> Loading document…</div>;
  if (!doc && error) return <div className="page-body"><ErrorMessage message={error} /></div>;
  if (!doc) return null;

  const isFinished = doc.status === 'COMPLETED' || doc.status === 'PARTIALLY_COMPLETED';
  const isRunning = doc.status === 'QUEUED' || doc.status === 'PROCESSING';
  const primaryHref = isFinished ? `/documents/${id}/results` : `/documents/${id}/analysis`;

  const analysisMsg =
    doc.status === 'UPLOADED'
      ? 'Document stored and ready for screening. Configure modules and initiate analysis from the pipeline view.'
      : isRunning
      ? 'Analysis is currently queued or running across the Python AI screening service. Open live progress to monitor completion.'
      : doc.status === 'COMPLETED'
      ? 'Screening completed across all requested modules. Open the forensic results workbench to inspect evidence, suspicious regions, and download the PDF report.'
      : doc.status === 'PARTIALLY_COMPLETED'
      ? 'Screening finished with partial module results (such as optional face verification marked Not Applicable). Open the results workbench to review available evidence.'
      : 'The latest screening job failed. Inspect the pipeline view to review status or retry analysis.';

  return (
    <div>
      <div className="page-header">
        <div className="page-header-inner">
          <div style={{ minWidth: 0, flex: 1 }}>
            <nav className="breadcrumb" aria-label="Breadcrumb">
              <Link to="/history">Screenings</Link>
              <span>/</span>
              <span>Case Detail</span>
            </nav>
            <div className={styles.titleRow}>
              <h1 className={styles.docName}>{doc.filename}</h1>
              <StatusBadge status={doc.status} />
              <RiskBadge level={doc.riskLevel} />
            </div>
          </div>

          <div className={styles.headerActions}>
            {isFinished && (
              <Link to={`/documents/${id}/analysis`} className="btn btn-ghost btn-sm">
                <Activity size={14} /> Pipeline Log
              </Link>
            )}
            <Link to={primaryHref} className="btn btn-primary btn-sm">
              {isFinished ? (
                <><Eye size={14} /> View Results</>
              ) : isRunning ? (
                <><Activity size={14} /> Live Progress</>
              ) : (
                <><Play size={14} /> Start Screening <ArrowRight size={13} /></>
              )}
            </Link>
            <button
              className="btn btn-danger btn-sm"
              onClick={() => setConfirmDelete(true)}
              disabled={deleting || confirmDelete}
            >
              <Trash2 size={14} /> Delete
            </button>
          </div>
        </div>
      </div>

      <div className="page-body">
        {error && <ErrorMessage message={error} />}

        {confirmDelete && (
          <div className={styles.confirmBar} role="alertdialog" aria-label="Confirm deletion">
            <span className={styles.confirmText}>
              Permanently delete <strong>{doc.filename}</strong> and all forensic results? This cannot be undone.
            </span>
            <div className={styles.confirmActions}>
              <button className="btn btn-ghost btn-sm" onClick={() => setConfirmDelete(false)} disabled={deleting}>
                Cancel
              </button>
              <button className="btn btn-danger btn-sm" onClick={handleDelete} disabled={deleting}>
                {deleting ? 'Deleting…' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        )}

        <div className={styles.grid}>
          {/* Left: Case Overview */}
          <section className="panel">
            <div className={styles.panelHead}>
              <h2 className={styles.panelTitle}>Screening Status</h2>
            </div>
            <div className={styles.panelBody}>
              <p className={styles.statusMessage}>{analysisMsg}</p>

              {doc.description && (
                <div className={styles.notesBlock}>
                  <div className={styles.notesLabel}>Case Notes</div>
                  <p className={styles.notesText}>{doc.description}</p>
                </div>
              )}
            </div>
          </section>

          {/* Right: File Properties */}
          <section className="panel">
            <div className={styles.panelHead}>
              <h2 className={styles.panelTitle}>Document Properties</h2>
            </div>
            <div className={styles.propTable}>
              <div className={styles.propRow}>
                <span className={styles.propKey}>Document ID</span>
                <span className={`mono ${styles.propVal}`}>{doc.id}</span>
              </div>
              <div className={styles.propRow}>
                <span className={styles.propKey}>Category</span>
                <span className={styles.propVal}>{doc.documentType}</span>
              </div>
              <div className={styles.propRow}>
                <span className={styles.propKey}>MIME Type</span>
                <span className={`mono ${styles.propVal}`}>{doc.mimeType}</span>
              </div>
              <div className={styles.propRow}>
                <span className={styles.propKey}>File Size</span>
                <span className={`mono ${styles.propVal}`}>{formatBytes(doc.fileSize)}</span>
              </div>
              <div className={styles.propRow}>
                <span className={styles.propKey}>Uploaded</span>
                <span className={`num ${styles.propVal}`}>{formatDate(doc.uploadedAt)}</span>
              </div>
              <div className={styles.propRow}>
                <span className={styles.propKey}>Status</span>
                <span className={styles.propVal}><StatusBadge status={doc.status} /></span>
              </div>
              <div className={styles.propRow}>
                <span className={styles.propKey}>Risk Verdict</span>
                <span className={styles.propVal}><RiskBadge level={doc.riskLevel} /></span>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
