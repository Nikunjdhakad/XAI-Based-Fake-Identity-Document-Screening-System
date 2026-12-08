import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, ArrowRight, Check, Circle, CircleDot, Loader2, Play, RotateCcw, XCircle } from 'lucide-react';
import { api } from '../../api/client';
import type { AnalysisTaskResponse, DocumentResponse } from '../../types';
import styles from './AnalysisProgress.module.css';

const SELECTABLE_MODULES = [
  { key: 'OCR', label: 'OCR Text Extraction' },
  { key: 'FORENSICS', label: 'Image Forensics' },
  { key: 'METADATA', label: 'Metadata Analysis' },
  { key: 'IDENTITY', label: 'Identity Consistency' },
  { key: 'FACE', label: 'Face Verification' },
  { key: 'AI_MANIPULATION', label: 'AI Screening' },
] as const;

const STAGES = [
  { key: 'upload',        label: 'Upload',               desc: 'Document received and stored securely' },
  { key: 'preprocessing', label: 'Preprocessing',        desc: 'Image normalisation and format conversion' },
  { key: 'ocr',           label: 'OCR',                  desc: 'Extracting text and fields from document' },
  { key: 'forensics',     label: 'Image Forensics',      desc: 'Analysing image for signs of manipulation' },
  { key: 'metadata',      label: 'Metadata Analysis',    desc: 'Inspecting file metadata and properties' },
  { key: 'identity',      label: 'Identity Consistency', desc: 'Checking internal field consistency' },
  { key: 'face',          label: 'Face Verification',    desc: 'Comparing document face to reference' },
  { key: 'ai',            label: 'AI Screening',         desc: 'Deep learning manipulation detection' },
  { key: 'fusion',        label: 'Evidence Fusion',      desc: 'Combining module evidence into risk assessment' },
  { key: 'report',        label: 'Report Generation',    desc: 'Compiling final screening report' },
];

type StageState = 'done' | 'active' | 'pending' | 'failed';

function getStageState(taskStatus: string | undefined, idx: number): StageState {
  if (!taskStatus || taskStatus === 'QUEUED') return idx === 0 ? 'done' : 'pending';
  if (taskStatus === 'PROCESSING') {
    if (idx < 1) return 'done';
    if (idx === 1) return 'active';
    return 'pending';
  }
  if (taskStatus === 'COMPLETED' || taskStatus === 'PARTIALLY_COMPLETED') return 'done';
  if (taskStatus === 'FAILED') return idx === 0 ? 'done' : idx === 1 ? 'failed' : 'pending';
  return 'pending';
}

function StageIcon({ state }: { state: StageState }) {
  if (state === 'done')   return <Check size={12} />;
  if (state === 'active') return <Loader2 size={12} />;
  if (state === 'failed') return <XCircle size={12} />;
  return <Circle size={12} />;
}

export function AnalysisProgress() {
  const { id } = useParams<{ id: string }>();
  const [doc, setDoc] = useState<DocumentResponse | null>(null);
  const [task, setTask] = useState<AnalysisTaskResponse | null>(null);
  const [selectedModules, setSelectedModules] = useState<string[]>(
    SELECTABLE_MODULES.map(m => m.key)
  );
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!id) return;
    api.get<DocumentResponse>(`/documents/${id}`)
      .then(setDoc)
      .catch(e => setError(e.message));
  }, [id]);

  useEffect(() => {
    if (!id) return;
    api.get<AnalysisTaskResponse>(`/documents/${id}/analysis/status`)
      .then(setTask)
      .catch(() => { /* no task yet */ });
  }, [id]);

  useEffect(() => {
    if (!id || !task) return;
    if (
      task.status === 'COMPLETED' ||
      task.status === 'PARTIALLY_COMPLETED' ||
      task.status === 'FAILED'
    ) {
      return;
    }

    pollRef.current = setInterval(async () => {
      try {
        const updated = await api.get<AnalysisTaskResponse>(`/documents/${id}/analysis/status`);
        setTask(updated);
        if (
          updated.status === 'COMPLETED' ||
          updated.status === 'PARTIALLY_COMPLETED' ||
          updated.status === 'FAILED'
        ) {
          clearInterval(pollRef.current!);
          clearInterval(timerRef.current!);
        }
      } catch { /* ignore */ }
    }, 3000);

    timerRef.current = setInterval(() => setElapsed(e => e + 1), 1000);

    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [id, task?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  function toggleModule(key: string) {
    setSelectedModules(prev =>
      prev.includes(key) ? prev.filter(m => m !== key) : [...prev, key]
    );
  }

  async function startAnalysis(modulesOverride?: string[]) {
    if (!id) return;
    const mods = modulesOverride ?? selectedModules;
    if (mods.length === 0) return;
    setStarting(true);
    setError('');
    try {
      const payload = mods.length === SELECTABLE_MODULES.length ? {} : { modules: mods };
      const t = await api.post<AnalysisTaskResponse>(`/documents/${id}/analysis`, payload);
      setTask(t);
      setElapsed(0);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to start analysis');
    } finally {
      setStarting(false);
    }
  }

  const isResultsReady = task?.status === 'COMPLETED' || task?.status === 'PARTIALLY_COMPLETED';
  const isDone = isResultsReady || task?.status === 'FAILED';

  const progressPct =
    task?.status === 'COMPLETED' || task?.status === 'PARTIALLY_COMPLETED' ? 100
    : task?.status === 'PROCESSING' ? 55
    : task?.status === 'QUEUED' ? 15
    : task?.status === 'FAILED' ? 100
    : 0;

  const progressColor =
    task?.status === 'COMPLETED' ? 'var(--risk-low)'
    : task?.status === 'FAILED' ? 'var(--risk-high)'
    : task?.status === 'PARTIALLY_COMPLETED' ? 'var(--risk-medium)'
    : 'var(--accent)';

  const requestedList = task?.requestedModules
    ? task.requestedModules.split(',').map(s => s.trim()).filter(Boolean)
    : [];

  return (
    <div className={styles.page}>
      <nav className={styles.breadcrumb} aria-label="Breadcrumb">
        <Link to="/history">History</Link>
        <span className={styles.sep}>/</span>
        <Link to={`/documents/${id}`}>{doc?.filename ?? 'Document'}</Link>
        <span className={styles.sep}>/</span>
        <span>Analysis</span>
      </nav>

      <div className={styles.pageHeader}>
        <h1>Screening Analysis</h1>
        {doc && <p className={styles.docName}>{doc.filename}</p>}
      </div>

      {error && (
        <div className={styles.error} role="alert">
          <AlertCircle size={16} style={{ flexShrink: 0 }} />
          {error}
        </div>
      )}

      {/* No task yet — module configuration + start button */}
      {!task && !error && (
        <div className="card">
          <h3 style={{ marginBottom: 8 }}>Ready to analyse</h3>
          <p style={{ color: 'var(--text-secondary)', fontSize: 13, lineHeight: 1.6, marginBottom: 16 }}>
            Select which forensic modules to run on this document, then start the screening pipeline.
          </p>

          <div className={styles.moduleSelectHead}>
            <span className="label">Screening Modules ({selectedModules.length}/{SELECTABLE_MODULES.length})</span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setSelectedModules(SELECTABLE_MODULES.map(m => m.key))}
              disabled={selectedModules.length === SELECTABLE_MODULES.length}
            >
              Select All
            </button>
          </div>

          <div className={styles.moduleGrid}>
            {SELECTABLE_MODULES.map(m => {
              const active = selectedModules.includes(m.key);
              return (
                <button
                  key={m.key}
                  type="button"
                  className={`${styles.moduleToggle} ${active ? styles.moduleToggleActive : ''}`}
                  onClick={() => toggleModule(m.key)}
                  aria-pressed={active}
                >
                  <span className={styles.moduleCheck}>{active && <Check size={11} />}</span>
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>

          <button
            className="btn btn-primary"
            onClick={() => void startAnalysis()}
            disabled={starting || selectedModules.length === 0}
          >
            {starting ? (
              <><span className="spinner" /> Starting…</>
            ) : (
              <><Play size={16} /> Start Screening</>
            )}
          </button>
        </div>
      )}

      {task && (
        <>
          {/* Status bar + progress */}
          <div className={styles.statusCard}>
            <div className={styles.statusBar}>
              <span className={styles.taskStatus} data-status={task.status}>
                {task.status === 'FAILED' ? <XCircle size={15} /> : <CircleDot size={15} />}
                {task.status === 'QUEUED' ? 'Queued'
                  : task.status === 'PROCESSING' ? 'Processing…'
                  : task.status === 'COMPLETED' ? 'Completed'
                  : task.status === 'PARTIALLY_COMPLETED' ? 'Completed (Partial)'
                  : 'Failed'}
              </span>
              {!isDone && <span className={styles.elapsed}>Elapsed: {elapsed}s</span>}
              <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
                {isDone && (
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => void startAnalysis(SELECTABLE_MODULES.map(m => m.key))}
                    disabled={starting}
                  >
                    <RotateCcw size={14} /> {task.status === 'FAILED' ? 'Retry' : 'Re-run'}
                  </button>
                )}
                {isResultsReady && (
                  <Link to={`/documents/${id}/results`} className="btn btn-primary btn-sm">
                    View Results <ArrowRight size={14} />
                  </Link>
                )}
              </div>
            </div>
            {requestedList.length > 0 && (
              <div className={styles.requestedChips}>
                {requestedList.map(m => (
                  <span key={m} className={styles.requestedChip}>{m}</span>
                ))}
              </div>
            )}
            <div className={styles.progressTrack}>
              <div
                className={styles.progressFill}
                style={{ width: `${progressPct}%`, background: progressColor }}
              />
            </div>
          </div>

          {/* Pipeline timeline */}
          <div className={styles.pipeline} aria-label="Analysis pipeline">
            {STAGES.map((stage, idx) => {
              const s = getStageState(task.status, idx);
              return (
                <div key={stage.key} className={`${styles.stage} ${styles[s]}`}>
                  <div className={styles.stageIcon} aria-hidden="true">
                    <StageIcon state={s} />
                  </div>
                  <div className={styles.stageBody}>
                    <div className={styles.stageLabel}>{stage.label}</div>
                    <div className={styles.stageDesc}>{stage.desc}</div>
                  </div>
                </div>
              );
            })}
          </div>

          <p className={styles.note}>
            Detailed per-module progress is tracked live. The stages above reflect
            the analysis job lifecycle. Processing time depends on document
            complexity and AI module load.
          </p>
        </>
      )}
    </div>
  );
}
