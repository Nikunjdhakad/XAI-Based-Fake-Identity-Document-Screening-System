import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, Check, Circle, Loader2, Play, RotateCcw, XCircle } from 'lucide-react';
import { api } from '../../api/client';
import ErrorMessage from '../../components/ErrorMessage/ErrorMessage';
import { StatusBadge } from '../../components/StatusBadge/StatusBadge';
import type { AnalysisTaskResponse, DocumentResponse } from '../../types';
import styles from './AnalysisProgress.module.css';

const SELECTABLE_MODULES = [
  { key: 'OCR',             label: 'OCR Text Extraction',  desc: 'Extract text content and recognition confidence scores' },
  { key: 'FORENSICS',       label: 'Image Forensics',      desc: 'Error Level Analysis (ELA), noise floor, and edge density' },
  { key: 'METADATA',        label: 'Metadata Inspection',  desc: 'EXIF/PDF creation headers and producer anomalies' },
  { key: 'IDENTITY',        label: 'Identity Consistency', desc: 'Cross-field rules and date consistency validation' },
  { key: 'FACE',            label: 'Face Verification',    desc: 'Portrait comparison when a reference photo is present' },
  { key: 'AI_MANIPULATION', label: 'AI Screening',         desc: 'Frequency-domain, JPEG ghost, and texture regularity' },
] as const;

type StepState = 'done' | 'active' | 'pending' | 'failed';

function formatTime(iso: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-GB', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
}

function StepIcon({ state }: { state: StepState }) {
  if (state === 'done')   return <Check size={12} />;
  if (state === 'active') return <Loader2 size={12} className="spinner" style={{ border: 'none' }} />;
  if (state === 'failed') return <XCircle size={12} />;
  return <Circle size={11} />;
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
    isResultsReady ? 100
    : task?.status === 'PROCESSING' ? 55
    : task?.status === 'QUEUED' ? 18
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

  const lifecycleSteps: Array<{ label: string; desc: string; state: StepState }> = task
    ? [
        {
          label: 'Task Queued',
          desc: 'Document validated and queued for background worker execution',
          state: 'done',
        },
        {
          label: 'AI Forensic Pipeline',
          desc: 'Running OCR, image forensics, metadata, identity, face, and AI screening modules',
          state:
            task.status === 'QUEUED' ? 'pending'
            : task.status === 'PROCESSING' ? 'active'
            : task.status === 'FAILED' ? 'failed'
            : 'done',
        },
        {
          label: 'Risk Fusion & Report',
          desc: 'Aggregating module evidence into unified risk score and PDF report',
          state: isResultsReady ? 'done' : 'pending',
        },
      ]
    : [];

  return (
    <div>
      <div className="page-header">
        <div className="page-header-inner">
          <div style={{ minWidth: 0 }}>
            <nav className="breadcrumb" aria-label="Breadcrumb">
              <Link to="/history">Screenings</Link>
              <span>/</span>
              <Link to={`/documents/${id}`}>{doc?.filename ?? 'Document'}</Link>
              <span>/</span>
              <span>Pipeline</span>
            </nav>
            <h1>Screening Pipeline</h1>
          </div>

          {task && (
            <div className={styles.headerActions}>
              <StatusBadge status={task.status} />
              {!isDone && <span className={styles.elapsed}>{elapsed}s elapsed</span>}
              {isDone && (
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => void startAnalysis(SELECTABLE_MODULES.map(m => m.key))}
                  disabled={starting}
                >
                  <RotateCcw size={13} /> {task.status === 'FAILED' ? 'Retry' : 'Re-run All'}
                </button>
              )}
              {isResultsReady && (
                <Link to={`/documents/${id}/results`} className="btn btn-primary btn-sm">
                  View Results <ArrowRight size={13} />
                </Link>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="page-body">
        {error && <ErrorMessage message={error} />}

        <div className={styles.grid}>
          {/* ── Left column: Configuration or Live Lifecycle ── */}
          {!task ? (
            <section className="panel">
              <div className={styles.panelHead}>
                <h2 className={styles.panelTitle}>Configure Screening Modules</h2>
                <button
                  type="button"
                  className="btn btn-subtle btn-sm"
                  onClick={() => setSelectedModules(SELECTABLE_MODULES.map(m => m.key))}
                  disabled={selectedModules.length === SELECTABLE_MODULES.length}
                >
                  Select All
                </button>
              </div>
              <div className={styles.panelBody}>
                <p className={styles.lead}>
                  Choose the forensic checks to run on this document. All 6 modules are enabled by default.
                </p>

                <div className={styles.moduleList}>
                  {SELECTABLE_MODULES.map(m => {
                    const active = selectedModules.includes(m.key);
                    return (
                      <button
                        key={m.key}
                        type="button"
                        className={`${styles.moduleRow} ${active ? styles.moduleRowActive : ''}`}
                        onClick={() => toggleModule(m.key)}
                        aria-pressed={active}
                      >
                        <span className={styles.checkBox}>{active && <Check size={11} />}</span>
                        <div>
                          <div className={styles.moduleName}>{m.label}</div>
                          <div className={styles.moduleDesc}>{m.desc}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div>
                  <button
                    className="btn btn-primary"
                    onClick={() => void startAnalysis()}
                    disabled={starting || selectedModules.length === 0}
                  >
                    {starting ? <><span className="spinner" /> Starting…</> : <><Play size={14} /> Start Screening</>}
                  </button>
                </div>
              </div>
            </section>
          ) : (
            <section className="panel" style={{ overflow: 'hidden' }}>
              <div className={styles.panelHead}>
                <h2 className={styles.panelTitle}>Execution Progress</h2>
                <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                  Job {task.jobId.slice(0, 8)}
                </span>
              </div>
              <div className={styles.progressTrack}>
                <div className={styles.progressFill} style={{ width: `${progressPct}%`, background: progressColor }} />
              </div>
              <div className={styles.lifecycleList}>
                {lifecycleSteps.map(step => {
                  const cls =
                    step.state === 'done' ? styles.stepDone
                    : step.state === 'active' ? styles.stepActive
                    : step.state === 'failed' ? styles.stepFailed
                    : styles.stepPending;
                  return (
                    <div key={step.label} className={`${styles.lifecycleStep} ${cls}`}>
                      <div className={styles.stepIcon}><StepIcon state={step.state} /></div>
                      <div>
                        <div className={styles.stepLabel}>{step.label}</div>
                        <div className={styles.stepDesc}>{step.desc}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* ── Right column: Job Metadata or Module Reference ── */}
          <aside style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {task && (
              <section className="panel">
                <div className={styles.panelHead}>
                  <h2 className={styles.panelTitle}>Job Telemetry</h2>
                </div>
                <div className={styles.metaTable}>
                  <div className={styles.metaRow}>
                    <span className={styles.metaKey}>Job ID</span>
                    <span className={`mono ${styles.metaVal}`}>{task.jobId}</span>
                  </div>
                  <div className={styles.metaRow}>
                    <span className={styles.metaKey}>Requested</span>
                    <span className={`num ${styles.metaVal}`}>{formatTime(task.requestedAt)}</span>
                  </div>
                  <div className={styles.metaRow}>
                    <span className={styles.metaKey}>Started</span>
                    <span className={`num ${styles.metaVal}`}>{formatTime(task.startedAt)}</span>
                  </div>
                  <div className={styles.metaRow}>
                    <span className={styles.metaKey}>Completed</span>
                    <span className={`num ${styles.metaVal}`}>{formatTime(task.completedAt)}</span>
                  </div>
                </div>
                {requestedList.length > 0 && (
                  <div style={{ padding: '12px 18px', borderTop: '1px solid var(--border-light)' }}>
                    <div className="label" style={{ marginBottom: 8 }}>Requested Modules</div>
                    <div className={styles.chips}>
                      {requestedList.map(m => <span key={m} className={styles.chip}>{m}</span>)}
                    </div>
                  </div>
                )}
              </section>
            )}

            <section className="panel">
              <div className={styles.panelHead}>
                <h2 className={styles.panelTitle}>Pipeline Reference</h2>
              </div>
              <div className={styles.metaTable}>
                {SELECTABLE_MODULES.map(m => (
                  <div key={m.key} className={styles.metaRow}>
                    <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{m.label}</span>
                    <span className="mono" style={{ color: 'var(--text-muted)', fontSize: 11 }}>{m.key}</span>
                  </div>
                ))}
              </div>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}
