import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Activity, ArrowRight, Eye, FileText, Info, Trash2 } from 'lucide-react';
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

  if (loading) return <div className={styles.state}><span className="spinner" /> Loading…</div>;
  if (!doc && error) return <div className={styles.page}><ErrorMessage message={error} /></div>;
  if (!doc) return null;

  const isFinished = doc.status === 'COMPLETED' || doc.status === 'PARTIALLY_COMPLETED';
  const primaryHref = isFinished ? `/documents/${id}/results` : `/documents/${id}/analysis`;

  const analysisMsg =
    doc.status === 'UPLOADED'
      ? 'This document has not been analysed yet. Start a screening to run all forensic modules.'
      : doc.status === 'QUEUED' || doc.status === 'PROCESSING'
      ? 'Analysis is currently running across the forensic pipeline. Check progress for live status updates.'
      : doc.status === 'COMPLETED'
      ? 'Screening completed across all modules. Inspect the risk assessment, suspicious regions, and PDF report.'
      : doc.status === 'PARTIALLY_COMPLETED'
      ? 'Screening finished with partial module results (e.g. optional modules marked Not Applicable). View the full results.'
      : 'Analysis failed. You can inspect the pipeline log or start a new analysis.';

  return (
    <div className={styles.page}>
      <nav className={styles.breadcrumb} aria-label="Breadcrumb">
        <Link to="/history">History</Link>
        <span className={styles.sep}>/</span>
        <span>{doc.filename}</span>
      </nav>

      {error && <ErrorMessage message={error} />}

      <div className={styles.pageHeader}>
        <div className={styles.titleBlock}>
          <h1 className={styles.docName}>{doc.filename}</h1>
          <div className={styles.meta}>
            <StatusBadge status={doc.status} />
            <RiskBadge level={doc.riskLevel} />
            <span className="mono" style={{ color: 'var(--text-muted)', fontSize: 12 }}>{formatBytes(doc.fileSize)}</span>
            <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>{doc.mimeType}</span>
          </div>
        </div>
        <div className={styles.headerActions}>
          <Link to={primaryHref} className="btn btn-primary">
            {isFinished ? <><Eye size={16} /> View Results</> : <>Start / View Analysis <ArrowRight size={16} /></>}
          </Link>
          <button
            className="btn btn-danger"
            onClick={() => setConfirmDelete(true)}
            disabled={deleting || confirmDelete}
          >
            <Trash2 size={16} /> Delete
          </button>
        </div>
      </div>

      {confirmDelete && (
        <div className={styles.confirmBar} role="alertdialog" aria-label="Confirm deletion">
          <span className={styles.confirmText}>
            Delete <strong>{doc.filename}</strong> and all associated screening results? This cannot be undone.
          </span>
          <div className={styles.confirmActions}>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => setConfirmDelete(false)}
              disabled={deleting}
            >
              Cancel
            </button>
            <button
              className="btn btn-danger btn-sm"
              onClick={handleDelete}
              disabled={deleting}
            >
              {deleting ? 'Deleting…' : 'Confirm Delete'}
            </button>
          </div>
        </div>
      )}

      <div className={styles.grid}>
        <div className={`card ${styles.infoCard}`}>
          <h3 className={styles.infoTitle}>
            <FileText size={16} className={styles.infoIcon} />
            Document Information
          </h3>
          <dl className={styles.dl}>
            <dt>Document type</dt><dd>{doc.documentType}</dd>
            <dt>Status</dt><dd><StatusBadge status={doc.status} /></dd>
            <dt>Risk level</dt><dd><RiskBadge level={doc.riskLevel} /></dd>
            <dt>Uploaded</dt><dd>{formatDate(doc.uploadedAt)}</dd>
            <dt>File size</dt><dd className="mono">{formatBytes(doc.fileSize)}</dd>
            <dt>MIME type</dt><dd className="mono">{doc.mimeType}</dd>
            {doc.description && (<><dt>Description</dt><dd>{doc.description}</dd></>)}
          </dl>
        </div>

        <div className={`card ${styles.analysisCard}`}>
          <h3 className={styles.infoTitle}>
            <Info size={16} className={styles.infoIcon} />
            Screening Pipeline
          </h3>
          <p className={styles.analysisMsg}>{analysisMsg}</p>
          <div className={styles.analysisActions}>
            <Link to={primaryHref} className="btn btn-primary">
              {isFinished ? <><Eye size={16} /> View Results</> : <>Start / View Analysis <ArrowRight size={16} /></>}
            </Link>
            {isFinished && (
              <Link to={`/documents/${id}/analysis`} className="btn btn-ghost">
                <Activity size={16} /> Pipeline Log
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
