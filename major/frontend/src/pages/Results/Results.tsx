import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft, BrainCircuit, Check, ChevronDown, Database,
  Download, FileSearch, FileText, Fingerprint, Loader2,
  ScanFace, Shield, X,
} from 'lucide-react';
import { api } from '../../api/client';
import ErrorMessage from '../../components/ErrorMessage/ErrorMessage';
import { RiskBadge } from '../../components/RiskBadge/RiskBadge';
import { StatusBadge } from '../../components/StatusBadge/StatusBadge';
import { parseArray, parseObject, parseRegions, parseStringArray, safePromise } from '../../utils/jsonUtils';
import type {
  AiManipulationResponse, AnalysisTaskResponse, DocumentResponse,
  FaceVerificationResponse, ForensicResultResponse, IdentityConsistencyResponse,
  MetadataResultResponse, OcrResultResponse, ReportResponse,
  RiskAssessmentResponse, SuspiciousRegion,
} from '../../types';
import styles from './Results.module.css';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatDate(iso: string) {
  return new Date(iso).toLocaleString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

function scorePercent(score: number | null | undefined): string {
  if (score == null) return '—';
  return Math.round(score * 100) + '/100';
}

function moduleRiskColor(score: number | null): string {
  if (score == null) return 'var(--text-muted)';
  if (score >= 0.67) return 'var(--risk-high)';
  if (score >= 0.34) return 'var(--risk-medium)';
  return 'var(--risk-low)';
}

function moduleRiskLabel(score: number | null): string {
  if (score == null) return '—';
  if (score >= 0.67) return 'HIGH';
  if (score >= 0.34) return 'MEDIUM';
  return 'LOW';
}

// ---------------------------------------------------------------------------
// Risk Gauge
// ---------------------------------------------------------------------------

function RiskGauge({ score, level }: { score: number | null; level: string | null }) {
  const pct = score != null ? Math.round(score * 100) : 0;
  const circumference = 2 * Math.PI * 34;
  const offset = circumference - (pct / 100) * circumference;
  const color = level === 'HIGH' ? 'var(--risk-high)'
    : level === 'MEDIUM' ? 'var(--risk-medium)'
    : level === 'LOW' ? 'var(--risk-low)'
    : 'var(--text-muted)';

  return (
    <div className={styles.gauge}>
      <svg className={styles.gaugeSvg} width="80" height="80" viewBox="0 0 80 80">
        <circle className={styles.gaugeTrack} cx="40" cy="40" r="34" />
        <circle
          className={styles.gaugeValue}
          cx="40" cy="40" r="34"
          stroke={color}
          strokeDasharray={circumference}
          strokeDashoffset={score != null ? offset : circumference}
        />
      </svg>
      <div className={styles.gaugeCenter}>
        <span className={styles.gaugeScore} style={{ color }}>{score != null ? pct : '—'}</span>
        <span className={styles.gaugeLabel}>Risk</span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Suspicious Region Overlay
// ---------------------------------------------------------------------------

function RegionOverlay({ regions }: { regions: SuspiciousRegion[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  if (regions.length === 0) return <div className={styles.noRegions}>No suspicious regions detected.</div>;

  const W = 595;
  const H = 842;

  const sourceColors: Record<string, string> = {
    FORENSICS_ELA: '#f59e0b',
    FORENSICS_NOISE: '#3b82f6',
    FORENSICS_EDGE: '#8b5cf6',
    AI_MANIPULATION_SPECTRAL_ANALYSIS: '#ef4444',
    AI_MANIPULATION_JPEG_GHOST: '#f97316',
    AI_MANIPULATION_GRADIENT_CONSISTENCY: '#ec4899',
    AI_MANIPULATION_TEXTURE_REGULARITY: '#14b8a6',
  };

  function regionColor(source: string): string {
    for (const [key, color] of Object.entries(sourceColors)) {
      if (source.toUpperCase().includes(key.split('_').slice(-1)[0])) return color;
    }
    return '#f59e0b';
  }

  function shortSource(source: string): string {
    const parts = source.split('_');
    return parts[parts.length - 1] || source;
  }

  return (
    <div className={styles.regionContainer}>
      <div className={styles.regionWorkspace}>
        <div className={styles.regionCanvas} ref={containerRef} style={{ aspectRatio: `${W}/${H}` }}>
          <div className={styles.docOutline} />
          {regions.map((r, i) => {
            const left   = (r.x / W) * 100;
            const top    = (r.y / H) * 100;
            const width  = (r.width  / W) * 100;
            const height = (r.height / H) * 100;
            const color  = regionColor(r.source);
            const isActive = activeIndex === i;
            return (
              <div
                key={i}
                className={`${styles.regionBox} ${isActive ? styles.regionBoxActive : ''}`}
                style={{
                  left: `${left}%`, top: `${top}%`,
                  width: `${Math.max(width, 2)}%`, height: `${Math.max(height, 2)}%`,
                  borderColor: color,
                  boxShadow: isActive ? `0 0 0 2px ${color}66, 0 0 12px ${color}55` : `0 0 0 1px ${color}22`,
                }}
                onMouseEnter={() => setActiveIndex(i)}
                onMouseLeave={() => setActiveIndex(null)}
                onClick={() => setActiveIndex(isActive ? null : i)}
                title={`${r.source}: ${r.description} (conf: ${(r.confidence * 100).toFixed(0)}%)`}
              >
                <span className={styles.regionLabel} style={{ background: color }}>
                  {shortSource(r.source)} {(r.confidence * 100).toFixed(0)}%
                </span>
              </div>
            );
          })}
        </div>

        <div className={styles.regionList}>
          {regions.map((r, i) => {
            const color = regionColor(r.source);
            const isActive = activeIndex === i;
            return (
              <button
                key={i}
                type="button"
                className={`${styles.regionCard} ${isActive ? styles.regionCardActive : ''}`}
                onMouseEnter={() => setActiveIndex(i)}
                onMouseLeave={() => setActiveIndex(null)}
                onClick={() => setActiveIndex(isActive ? null : i)}
              >
                <div className={styles.regionCardTop}>
                  <span className={styles.regionCardSource}>
                    <span className={styles.legendDot} style={{ background: color }} />
                    {r.source.replace(/_/g, ' ')}
                  </span>
                  <span className={styles.regionCardConf}>
                    {(r.confidence * 100).toFixed(0)}% conf
                  </span>
                </div>
                <div className={styles.regionCardDesc}>{r.description}</div>
                <div className={styles.regionCardCoords}>
                  x:{Math.round(r.x)} y:{Math.round(r.y)} · {Math.round(r.width)}×{Math.round(r.height)}px
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className={styles.regionLegend}>
        {Array.from(new Set(regions.map(r => r.source))).map(source => (
          <div key={source} className={styles.legendItem}>
            <span className={styles.legendDot} style={{ background: regionColor(source) }} />
            <span>{source.replace(/_/g, ' ')}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Module icons
// ---------------------------------------------------------------------------

const MODULE_ICONS: Record<string, typeof FileSearch> = {
  ocr: FileSearch, forensics: Fingerprint, metadata: Database,
  identity: Shield, face: ScanFace, ai: BrainCircuit,
};

const ALL_MODULE_KEYS = ['ocr', 'forensics', 'metadata', 'identity', 'face', 'ai'] as const;

// ---------------------------------------------------------------------------
// Main Results page
// ---------------------------------------------------------------------------

export function Results() {
  const { id } = useParams() as { id?: string };

  const [doc,      setDoc]      = useState(null as DocumentResponse | null);
  const [task,     setTask]     = useState(null as AnalysisTaskResponse | null);
  const [risk,     setRisk]     = useState(null as RiskAssessmentResponse | null);
  const [ocr,      setOcr]      = useState(null as OcrResultResponse | null);
  const [meta,     setMeta]     = useState(null as MetadataResultResponse | null);
  const [identity, setIdentity] = useState(null as IdentityConsistencyResponse | null);
  const [forensics,setForensics]= useState(null as ForensicResultResponse | null);
  const [face,     setFace]     = useState(null as FaceVerificationResponse | null);
  const [aiManip,  setAiManip]  = useState(null as AiManipulationResponse | null);
  const [report,   setReport]   = useState(null as ReportResponse | null);
  const [openMods, setOpenMods] = useState({} as { [k: string]: boolean });
  const [error,    setError]    = useState('');
  const [downloadError, setDownloadError] = useState('');
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!id) return;
    const safe = safePromise;
    Promise.all([
      api.get(`/documents/${id}`) as Promise<DocumentResponse>,
      safe(api.get(`/documents/${id}/analysis`) as Promise<AnalysisTaskResponse>),
      safe(api.get(`/documents/${id}/analysis/risk`) as Promise<RiskAssessmentResponse>),
      safe(api.get(`/documents/${id}/analysis/ocr`) as Promise<OcrResultResponse>),
      safe(api.get(`/documents/${id}/analysis/metadata`) as Promise<MetadataResultResponse>),
      safe(api.get(`/documents/${id}/analysis/identity`) as Promise<IdentityConsistencyResponse>),
      safe(api.get(`/documents/${id}/analysis/forensics`) as Promise<ForensicResultResponse>),
      safe(api.get(`/documents/${id}/analysis/face`) as Promise<FaceVerificationResponse>),
      safe(api.get(`/documents/${id}/analysis/ai-manipulation`) as Promise<AiManipulationResponse>),
      safe(api.get(`/documents/${id}/analysis/report`) as Promise<ReportResponse>),
    ]).then(([d, t, r, o, m, ident, f, fc, ai, rpt]) => {
      setDoc(d); setTask(t); setRisk(r); setOcr(o); setMeta(m);
      setIdentity(ident); setForensics(f); setFace(fc); setAiManip(ai); setReport(rpt);

      // Evidence-first: auto-expand modules with elevated scores or failures
      const autoOpen: { [k: string]: boolean } = {};
      if ((f?.riskScore ?? 0) >= 0.34 || f?.status === 'FAILED') autoOpen['forensics'] = true;
      if ((m?.evidenceScore ?? 0) >= 0.34 || m?.status === 'FAILED') autoOpen['metadata'] = true;
      if (ident?.consistent === false || ident?.status === 'FAILED') autoOpen['identity'] = true;
      if (fc?.status === 'POSSIBLE_MISMATCH' || fc?.status === 'FAILED') autoOpen['face'] = true;
      if ((ai?.riskScore ?? 0) >= 0.34 || ai?.status === 'FAILED') autoOpen['ai'] = true;
      if (o?.status === 'FAILED') autoOpen['ocr'] = true;
      setOpenMods(autoOpen);
    }).catch(e => setError(e.message));
  }, [id]);

  const suspiciousRegions = [
    ...parseRegions(forensics?.suspiciousRegionsJson),
    ...parseRegions(aiManip?.suspiciousRegionsJson),
  ];

  const explanations  = parseStringArray(risk?.explanationJson);
  const contributions = parseObject(risk?.moduleContributionsJson) as { [k: string]: number | null };

  function toggle(key: string) { setOpenMods(prev => ({ ...prev, [key]: !prev[key] })); }

  const anyOpen = ALL_MODULE_KEYS.some(k => openMods[k]);
  function toggleAll() {
    const nextState = !anyOpen;
    const next: { [k: string]: boolean } = {};
    for (const k of ALL_MODULE_KEYS) next[k] = nextState;
    setOpenMods(next);
  }

  async function handleDownloadReport() {
    if (!id || downloading) return;
    setDownloading(true);
    setDownloadError('');
    try {
      const filename = `VeriLens_Report_${doc?.filename ?? id}.pdf`;
      await api.download(`/documents/${id}/analysis/report/download`, filename);
    } catch (e) {
      setDownloadError(e instanceof Error ? e.message : 'Report download failed.');
    } finally {
      setDownloading(false);
    }
  }

  if (error) return <div className={styles.page}><ErrorMessage message={error} /></div>;
  if (!doc)  return <div className={styles.state}><span className="spinner spinner--lg" /> Loading screening results…</div>;

  const analysisComplete = doc.status === 'COMPLETED' || doc.status === 'PARTIALLY_COMPLETED';
  const reportAvailable = report != null;

  const MODULE_ROWS = [
    { key: 'ocr',       label: 'OCR',                  status: ocr?.status ?? null, score: null },
    { key: 'forensics', label: 'Image Forensics',      status: forensics?.status ?? null, score: forensics?.riskScore ?? null },
    { key: 'metadata',  label: 'Metadata',             status: meta?.status ?? null, score: meta?.evidenceScore ?? null },
    { key: 'identity',  label: 'Identity Consistency', status: identity?.status ?? null, score: null },
    { key: 'face',      label: 'Face Verification',    status: face?.status ?? null, score: face?.similarity ?? null },
    { key: 'ai',        label: 'AI Screening',         status: aiManip?.status ?? null, score: aiManip?.riskScore ?? null },
  ];

  const contribEntries = Object.entries(contributions)
    .filter(([, v]) => v != null)
    .sort(([, a], [, b]) => (b ?? 0) - (a ?? 0));

  return (
    <div className={styles.page}>
      <nav className={styles.breadcrumb} aria-label="Breadcrumb">
        <Link to="/history">History</Link>
        <span className={styles.sep}>/</span>
        <Link to={`/documents/${id}`}>{doc.filename}</Link>
        <span className={styles.sep}>/</span>
        <span>Results</span>
      </nav>

      {/* ── Risk header with gauge ── */}
      <div className={styles.riskHeader} data-level={doc.riskLevel}>
        <div className={styles.riskLeft}>
          <span className="label">Screening Result</span>
          <RiskBadge level={doc.riskLevel} />
          <StatusBadge status={doc.status} />
        </div>
        <div className={styles.gaugeContainer}>
          <RiskGauge score={risk?.score ?? null} level={doc.riskLevel} />
          <div className={styles.riskRight}>
            <span className="label">Risk Score</span>
            <span className={styles.scoreValue} style={{ color: moduleRiskColor(risk?.score ?? null) }}>
              {risk ? scorePercent(risk.score) : '—'}
            </span>
            {risk && <span className={styles.scoreNote}>v{risk.scoringVersion}</span>}
            {!risk && <span className={styles.scoreNote}>{analysisComplete ? 'No assessment yet' : 'After analysis'}</span>}
          </div>
        </div>
      </div>

      {/* ── Document info + Evidence summary ── */}
      <div className={styles.grid2}>
        <div className="card">
          <h3 className={styles.sectionTitle}>
            <FileText size={16} className={styles.sectionIcon} />
            Document
          </h3>
          <div className={styles.docName}>{doc.filename}</div>
          <div className={styles.docMeta}>{doc.documentType} · {doc.mimeType}</div>
          {doc.uploadedAt && <div className={styles.docMeta}>Uploaded {formatDate(doc.uploadedAt)}</div>}
          {task && (
            <div style={{ marginTop: 16, fontSize: 12, color: 'var(--text-muted)' }}>
              Job: <span className="mono">{task.jobId.slice(0, 8)}…</span>
              {task.startedAt && <> · Started {formatDate(task.startedAt)}</>}
              {task.completedAt && <> · Completed {formatDate(task.completedAt)}</>}
            </div>
          )}
        </div>

        <div className="card">
          <h3 className={styles.sectionTitle}>
            <Shield size={16} className={styles.sectionIcon} />
            Evidence Summary
          </h3>
          <div className={styles.evidenceTable}>
            {MODULE_ROWS.map(m => {
              const Icon = MODULE_ICONS[m.key] ?? FileSearch;
              return (
                <div key={m.key} className={styles.evidenceRow}>
                  <span className={styles.moduleName}>
                    <Icon size={14} className={styles.moduleIcon} />
                    {m.label}
                  </span>
                  <div className={styles.moduleRight}>
                    {m.status ? (
                      <>
                        {m.score != null && (
                          <span className={styles.moduleScore} style={{ color: moduleRiskColor(m.score) }}>
                            {moduleRiskLabel(m.score)}
                          </span>
                        )}
                        <span className={styles.moduleStatus} data-status={m.status}>
                          {m.status === 'NOT_APPLICABLE' ? 'N/A'
                            : m.status === 'SUCCESS' ? <Check size={12} />
                            : m.status === 'FAILED' ? <X size={12} />
                            : m.status === 'POSSIBLE_MATCH' ? '≈ Match'
                            : m.status === 'POSSIBLE_MISMATCH' ? '≠ Mismatch'
                            : m.status}
                        </span>
                      </>
                    ) : (
                      <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {analysisComplete ? '—' : 'Pending'}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {!analysisComplete && <p className={styles.evidenceNote}>Start analysis to populate module results.</p>}
        </div>
      </div>

      {/* ── Module contribution bars ── */}
      {contribEntries.length > 0 && (
        <div className="card">
          <h3 className={styles.sectionTitle}>
            <Shield size={16} className={styles.sectionIcon} />
            Module Contributions
          </h3>
          <div className={styles.contributionBars}>
            {contribEntries.map(([key, val]) => {
              const pct = Math.round((val ?? 0) * 100);
              return (
                <div key={key} className={styles.contribRow}>
                  <span className={styles.contribLabel}>{key.replace(/_/g, ' ')}</span>
                  <div className={styles.contribTrack}>
                    <div
                      className={styles.contribFill}
                      style={{ width: `${pct}%`, background: moduleRiskColor(val) }}
                    />
                  </div>
                  <span className={styles.contribValue}>{pct}%</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Suspicious region overlay ── */}
      <div className="card">
        <h3 className={styles.sectionTitle} style={{ marginBottom: 12 }}>
          <Fingerprint size={16} className={styles.sectionIcon} />
          Suspicious Regions
        </h3>
        {!analysisComplete ? (
          <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>Region overlay will appear after analysis completes.</p>
        ) : suspiciousRegions.length > 0 ? (
          <>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 16, lineHeight: 1.6 }}>
              {suspiciousRegions.length} suspicious region(s) detected. Hover or select a region to highlight its location.
              Higher confidence indicates stronger indication of potential manipulation.
            </p>
            <RegionOverlay regions={suspiciousRegions} />
          </>
        ) : (
          <p style={{ color: 'var(--text-secondary)', fontSize: 13, lineHeight: 1.7 }}>
            No suspicious regions detected by image forensics or AI screening modules.
          </p>
        )}
      </div>

      {/* ── Risk explanation ── */}
      <div className="card">
        <h3 className={styles.sectionTitle} style={{ marginBottom: 12 }}>Risk Explanation</h3>
        {explanations.length > 0 ? (
          <ul className={styles.explanationList}>
            {explanations.map((e, i) => <li key={i} className={styles.explanationItem}>{e}</li>)}
          </ul>
        ) : (
          <p style={{ color: 'var(--text-secondary)', fontSize: 13, lineHeight: 1.8 }}>
            {analysisComplete ? 'No explanation available.' : 'Risk explanation will appear after analysis completes.'}
          </p>
        )}
        <p className={styles.disclaimer}>
          VeriLens provides risk assessments — not legal determinations.
          Results indicate "potential manipulation" and "elevated risk",
          not definitive proof of authenticity or forgery.
        </p>
      </div>

      {/* ── Detailed analysis accordions ── */}
      <div className="card" style={{ padding: 0 }}>
        <div className={styles.detailHeader}>
          <h3>Detailed Analysis</h3>
          <button type="button" className="btn btn-ghost btn-sm" onClick={toggleAll}>
            {anyOpen ? 'Collapse All' : 'Expand All'}
          </button>
        </div>

        <ModuleAccordion label="OCR" desc="Text extraction and field recognition" open={Boolean(openMods['ocr'])} onToggle={() => toggle('ocr')} status={ocr?.status} moduleKey="ocr">
          {ocr?.status === 'SUCCESS' && (
            <div>
              <p className={styles.detailMeta}>Pages: {ocr.pageCount} · Confidence: {ocr.overallConfidence != null ? (ocr.overallConfidence * 100).toFixed(1) + '%' : '—'} · {ocr.processingTimeMs}ms</p>
              {ocr.extractedText ? (
                <pre className={styles.codeBlock}>{ocr.extractedText.slice(0, 1500)}{ocr.extractedText.length > 1500 ? '\n…(truncated)' : ''}</pre>
              ) : <p className={styles.detailNote}>No text was extracted from this document.</p>}
            </div>
          )}
          {ocr?.status === 'FAILED' && <p className={styles.detailError}>{ocr.errorMessage ?? 'OCR failed.'}</p>}
          {!ocr && <p className={styles.detailNote}>OCR has not been run for this document.</p>}
        </ModuleAccordion>

        <ModuleAccordion label="Image Forensics" desc="ELA, noise inconsistency, and edge density analysis" open={Boolean(openMods['forensics'])} onToggle={() => toggle('forensics')} status={forensics?.status} score={forensics?.riskScore ?? null} moduleKey="forensics">
          {forensics?.status === 'SUCCESS' && (
            <div>
              <p className={styles.detailMeta}>
                Risk score: <strong style={{ color: moduleRiskColor(forensics.riskScore) }}>{scorePercent(forensics.riskScore)}</strong>
                {' '} · {forensics.processingTimeMs}ms
              </p>
              <div className={styles.metricGrid}>
                <div className={styles.metricTile}>
                  <span className={styles.metricLabel}>ELA Mean Error</span>
                  <span className={styles.metricVal}>{forensics.elaMeanError?.toFixed(3) ?? '—'}</span>
                </div>
                <div className={styles.metricTile}>
                  <span className={styles.metricLabel}>Noise Mean / Std</span>
                  <span className={styles.metricVal}>
                    {forensics.noiseMean != null ? forensics.noiseMean.toFixed(2) : '—'}
                    {' / '}
                    {forensics.noiseStd != null ? forensics.noiseStd.toFixed(2) : '—'}
                  </span>
                </div>
                <div className={styles.metricTile}>
                  <span className={styles.metricLabel}>Edge Mean / Std</span>
                  <span className={styles.metricVal}>
                    {forensics.edgeMean != null ? forensics.edgeMean.toFixed(2) : '—'}
                    {' / '}
                    {forensics.edgeStd != null ? forensics.edgeStd.toFixed(2) : '—'}
                  </span>
                </div>
              </div>
              <FindingsList json={forensics.findingsJson} />
            </div>
          )}
          {forensics?.status === 'FAILED' && <p className={styles.detailError}>{forensics.errorMessage ?? 'Forensics analysis failed.'}</p>}
          {!forensics && <p className={styles.detailNote}>Image forensics has not been run for this document.</p>}
        </ModuleAccordion>

        <ModuleAccordion label="Metadata Analysis" desc="File metadata inspection and anomaly detection" open={Boolean(openMods['metadata'])} onToggle={() => toggle('metadata')} status={meta?.status} score={meta?.evidenceScore ?? null} moduleKey="metadata">
          {meta?.status === 'SUCCESS' && (
            <div>
              <p className={styles.detailMeta}>
                Evidence score: <strong style={{ color: moduleRiskColor(meta.evidenceScore) }}>{scorePercent(meta.evidenceScore)}</strong>
                {' '} · Metadata available: {meta.available ? 'Yes' : 'No'} · {meta.processingTimeMs}ms
              </p>
              <AnomalyList json={meta.anomaliesJson} />
              <PropertiesBlock json={meta.propertiesJson} />
            </div>
          )}
          {meta?.status === 'FAILED' && <p className={styles.detailError}>{meta.errorMessage ?? 'Metadata analysis failed.'}</p>}
          {!meta && <p className={styles.detailNote}>Metadata analysis has not been run for this document.</p>}
        </ModuleAccordion>

        <ModuleAccordion label="Identity Consistency" desc="Internal field validation and date consistency" open={Boolean(openMods['identity'])} onToggle={() => toggle('identity')} status={identity?.status} moduleKey="identity">
          {identity?.status === 'SUCCESS' && (
            <div>
              <p className={styles.detailMeta}>
                Consistent: <strong style={{ color: identity.consistent ? 'var(--risk-low)' : 'var(--risk-high)' }}>{identity.consistent === true ? 'Yes' : identity.consistent === false ? 'No' : '—'}</strong>
                {' '} · Failed: HIGH {identity.failedHigh ?? 0} / MED {identity.failedMedium ?? 0} / LOW {identity.failedLow ?? 0} · {identity.processingTimeMs}ms
              </p>
              <CheckList json={identity.checksJson} />
            </div>
          )}
          {identity?.status === 'NOT_APPLICABLE' && <p className={styles.detailNote}>No text was extracted by OCR — identity consistency checks could not run.</p>}
          {identity?.status === 'FAILED' && <p className={styles.detailError}>{identity.errorMessage ?? 'Identity check failed.'}</p>}
          {!identity && <p className={styles.detailNote}>Identity consistency has not been run for this document.</p>}
        </ModuleAccordion>

        <ModuleAccordion label="Face Verification" desc="Document face compared to reference image" open={Boolean(openMods['face'])} onToggle={() => toggle('face')} status={face?.status} moduleKey="face">
          {face && (
            <div>
              {face.status === 'NOT_APPLICABLE' ? (
                <p className={styles.detailNote}>{face.reason ?? 'No reference face was provided — face verification was not performed.'}</p>
              ) : (
                <>
                  <p className={styles.detailMeta}>
                    Result: <strong>{face.status}</strong>
                    {face.similarity != null && <> · Similarity: {(face.similarity * 100).toFixed(1)}%</>}
                    {face.threshold != null && <> · Threshold: {(face.threshold * 100).toFixed(0)}%</>}
                    {' '} · {face.processingTimeMs}ms
                  </p>
                  <div className={styles.metricGrid}>
                    <div className={styles.metricTile}>
                      <span className={styles.metricLabel}>Document Face</span>
                      <span className={styles.metricVal}>
                        {face.documentFaceDetected === true ? 'Detected' : face.documentFaceDetected === false ? 'Not Detected' : '—'}
                      </span>
                    </div>
                    <div className={styles.metricTile}>
                      <span className={styles.metricLabel}>Reference Face</span>
                      <span className={styles.metricVal}>
                        {face.referenceFaceDetected === true ? 'Detected' : face.referenceFaceDetected === false ? 'Not Detected' : '—'}
                      </span>
                    </div>
                  </div>
                  {face.note && <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 8 }}>{face.note}</p>}
                  {face.errorMessage && <p className={styles.detailError}>{face.errorMessage}</p>}
                </>
              )}
            </div>
          )}
          {!face && <p className={styles.detailNote}>Face verification has not been run for this document.</p>}
        </ModuleAccordion>

        <ModuleAccordion label="AI Screening" desc="Frequency-domain and statistical AI manipulation detection" open={Boolean(openMods['ai'])} onToggle={() => toggle('ai')} status={aiManip?.status} score={aiManip?.riskScore ?? null} moduleKey="ai">
          {aiManip?.status === 'SUCCESS' && (
            <div>
              <p className={styles.detailMeta}>
                Risk: <strong style={{ color: moduleRiskColor(aiManip.riskScore) }}>{scorePercent(aiManip.riskScore)}</strong>
                {' '} · Type: {aiManip.manipulationType ?? '—'} · Confidence: {aiManip.confidence != null ? (aiManip.confidence * 100).toFixed(0) + '%' : '—'} · {aiManip.processingTimeMs}ms
              </p>
              <FindingsList json={aiManip.findingsJson} />
              <ModelInfoBlock json={aiManip.modelInfoJson} />
            </div>
          )}
          {aiManip?.status === 'FAILED' && <p className={styles.detailError}>{aiManip.errorMessage ?? 'AI manipulation screening failed.'}</p>}
          {!aiManip && <p className={styles.detailNote}>AI manipulation screening has not been run for this document.</p>}
        </ModuleAccordion>
      </div>

      {/* ── Report card ── */}
      {reportAvailable && (
        <div className={styles.reportCard}>
          <div className={styles.reportInfo}>
            <div className={styles.reportIconWrap}><FileText size={18} /></div>
            <div>
              <div className={styles.reportTitle}>Screening Report Available</div>
              <div className={styles.reportMeta}>
                Generated {formatDate(report.generatedAt)}
                {report.fileSize != null && <> · {(report.fileSize / 1024).toFixed(0)} KB</>}
                {' '} · {report.format}
              </div>
            </div>
          </div>
        </div>
      )}

      {downloadError && <ErrorMessage message={downloadError} />}

      {/* ── Actions ── */}
      <div className={styles.actions}>
        {reportAvailable ? (
          <button className="btn btn-primary" onClick={handleDownloadReport} disabled={downloading}>
            {downloading ? <><Loader2 size={16} /> Downloading…</> : <><Download size={16} /> Download Report</>}
          </button>
        ) : (
          <button className="btn btn-ghost" disabled title={analysisComplete ? 'Report is being generated…' : 'Report is generated after analysis completes'}>
            <Download size={16} /> Download Report
          </button>
        )}
        <Link to={`/documents/${id}/analysis`} className="btn btn-ghost">
          <ArrowLeft size={16} /> Pipeline &amp; Re-run
        </Link>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

interface AccordionProps {
  label: string; desc: string; open: boolean;
  onToggle: () => void; status?: string | null;
  score?: number | null; moduleKey: string; children: React.ReactNode;
}

function ModuleAccordion({ label, desc, open, onToggle, status, score, moduleKey, children }: AccordionProps) {
  const Icon = MODULE_ICONS[moduleKey] ?? FileSearch;
  return (
    <div className={styles.accordion}>
      <button className={styles.accordionBtn} onClick={onToggle} aria-expanded={open}>
        <Icon size={16} className={styles.accordionIcon} />
        <span className={styles.accordionLabel}>{label}</span>
        <span className={styles.accordionDesc}>{desc}</span>
        {score != null && <span className={styles.accordionScore} style={{ color: moduleRiskColor(score) }}>{moduleRiskLabel(score)}</span>}
        {status && (
          <span className={styles.accordionStatus} data-status={status}>
            {status === 'SUCCESS' ? <Check size={12} /> : status === 'FAILED' ? <X size={12} /> : status === 'NOT_APPLICABLE' ? 'N/A' : status}
          </span>
        )}
        <ChevronDown size={14} className={`${styles.chevron} ${open ? styles.chevronOpen : ''}`} />
      </button>
      {open && <div className={styles.accordionBody}>{children}</div>}
    </div>
  );
}

function FindingsList({ json }: { json: string | null | undefined }) {
  const findings = parseArray(json);
  if (findings.length === 0) return <p className={styles.detailNote}>No findings recorded.</p>;
  return (
    <div className={styles.findingsList}>
      {findings.map((item, i) => {
        const f = item as { [k: string]: unknown };
        return (
          <div key={i} className={styles.findingItem} data-suspicious={String(f['suspicious'])}>
            <span className={styles.findingType}>{String(f['type'] ?? 'Unknown').replace(/_/g, ' ')}</span>
            <span className={styles.findingSeverity} data-severity={String(f['severity'] ?? 'LOW')}>{String(f['severity'] ?? 'LOW')}</span>
            <span className={styles.findingDesc}>{String(f['description'] ?? '')}</span>
          </div>
        );
      })}
    </div>
  );
}

function AnomalyList({ json }: { json: string | null | undefined }) {
  const anomalies = parseArray(json);
  if (anomalies.length === 0) return <p className={styles.detailNote}>No anomalies detected.</p>;
  return (
    <div className={styles.findingsList}>
      {anomalies.map((item, i) => {
        const a = item as { [k: string]: unknown };
        return (
          <div key={i} className={styles.findingItem} data-suspicious="true">
            <span className={styles.findingType}>{String(a['type'] ?? 'Unknown').replace(/_/g, ' ')}</span>
            <span className={styles.findingSeverity} data-severity={String(a['severity'] ?? 'LOW')}>{String(a['severity'] ?? 'LOW')}</span>
            <span className={styles.findingDesc}>{String(a['description'] ?? '')}</span>
          </div>
        );
      })}
    </div>
  );
}

function CheckList({ json }: { json: string | null | undefined }) {
  const checks = parseArray(json);
  if (checks.length === 0) return <p className={styles.detailNote}>No checks recorded.</p>;
  return (
    <div className={styles.findingsList}>
      {checks.map((item, i) => {
        const c = item as { [k: string]: unknown };
        const passed = Boolean(c['passed']);
        const severity = String(c['severity'] ?? 'LOW');
        return (
          <div key={i} className={styles.findingItem} data-suspicious={String(!passed)}>
            <span className={styles.findingType}>{String(c['rule'] ?? 'Check').replace(/_/g, ' ')}</span>
            <span className={styles.findingSeverity} data-severity={passed ? 'LOW' : severity}>{passed ? 'PASS' : 'FAIL'}</span>
            <span className={styles.findingDesc}>{String(c['message'] ?? '')}</span>
          </div>
        );
      })}
    </div>
  );
}

function PropertiesBlock({ json }: { json: string | null | undefined }) {
  const props = parseObject(json);
  const keys = Object.keys(props).filter(k => props[k] != null && typeof props[k] !== 'object');
  if (keys.length === 0) return null;
  return (
    <dl className={styles.propList}>
      {keys.map(k => (
        <span key={k} className={styles.propItem}>
          <dt>{k}</dt>
          <dd className="mono">{String(props[k])}</dd>
        </span>
      ))}
    </dl>
  );
}

function ModelInfoBlock({ json }: { json: string | null | undefined }) {
  const info = parseObject(json);
  if (Object.keys(info).length === 0) return null;
  const rawLimitations = info['limitations'];
  const limitations: string[] = Array.isArray(rawLimitations) ? (rawLimitations as string[]) : [];
  return (
    <div className={styles.modelInfo}>
      <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '12px 0 4px' }}>
        Model: <strong>{String(info['name'] ?? '')}</strong> v{String(info['version'] ?? '')}
      </p>
      {limitations.length > 0 && (
        <ul className={styles.limitationList}>
          {limitations.map((l, i) => <li key={i}>{l}</li>)}
        </ul>
      )}
    </div>
  );
}
