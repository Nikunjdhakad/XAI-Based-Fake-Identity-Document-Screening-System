import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Check, Download, Loader2, RotateCcw, X } from 'lucide-react';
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

type TabKey = 'overview' | 'forensics' | 'ai' | 'ocr_identity' | 'metadata' | 'face';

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

function RiskGauge({ score, level }: { score: number | null; level: string | null }) {
  const pct = score != null ? Math.round(score * 100) : 0;
  const circumference = 2 * Math.PI * 28;
  const offset = circumference - (pct / 100) * circumference;
  const color = level === 'HIGH' ? 'var(--risk-high)'
    : level === 'MEDIUM' ? 'var(--risk-medium)'
    : level === 'LOW' ? 'var(--risk-low)'
    : 'var(--text-muted)';

  return (
    <div className={styles.gauge}>
      <svg className={styles.gaugeSvg} width="68" height="68" viewBox="0 0 68 68">
        <circle className={styles.gaugeTrack} cx="34" cy="34" r="28" />
        <circle
          className={styles.gaugeValue}
          cx="34" cy="34" r="28"
          stroke={color}
          strokeDasharray={circumference}
          strokeDashoffset={score != null ? offset : circumference}
        />
      </svg>
      <div className={styles.gaugeCenter}>
        <span className={styles.gaugeScore} style={{ color }}>{score != null ? pct : '—'}</span>
        <span className={styles.gaugeLabel}>Score</span>
      </div>
    </div>
  );
}

function RegionOverlay({ regions }: { regions: SuspiciousRegion[] }) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  if (regions.length === 0) return <p className={styles.blockNote}>No suspicious regions flagged by image forensics or AI screening.</p>;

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
    <div className={styles.regionWorkspace}>
      <div className={styles.regionCanvas} style={{ aspectRatio: `${W}/${H}` }}>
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
                boxShadow: isActive ? `0 0 0 2px ${color}66` : `0 0 0 1px ${color}22`,
              }}
              onMouseEnter={() => setActiveIndex(i)}
              onMouseLeave={() => setActiveIndex(null)}
              onClick={() => setActiveIndex(isActive ? null : i)}
              title={`${r.source}: ${r.description} (${(r.confidence * 100).toFixed(0)}%)`}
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
                <span className={styles.regionCardConf}>{(r.confidence * 100).toFixed(0)}%</span>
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
  );
}

export function Results() {
  const { id } = useParams() as { id?: string };

  const [doc,      setDoc]      = useState<DocumentResponse | null>(null);
  const [task,     setTask]     = useState<AnalysisTaskResponse | null>(null);
  const [risk,     setRisk]     = useState<RiskAssessmentResponse | null>(null);
  const [ocr,      setOcr]      = useState<OcrResultResponse | null>(null);
  const [meta,     setMeta]     = useState<MetadataResultResponse | null>(null);
  const [identity, setIdentity] = useState<IdentityConsistencyResponse | null>(null);
  const [forensics,setForensics]= useState<ForensicResultResponse | null>(null);
  const [face,     setFace]     = useState<FaceVerificationResponse | null>(null);
  const [aiManip,  setAiManip]  = useState<AiManipulationResponse | null>(null);
  const [report,   setReport]   = useState<ReportResponse | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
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
    }).catch(e => setError(e.message));
  }, [id]);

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

  if (error) return <div className="page-body"><ErrorMessage message={error} /></div>;
  if (!doc)  return <div className={styles.state}><span className="spinner spinner--lg" /> Loading screening results…</div>;

  const analysisComplete = doc.status === 'COMPLETED' || doc.status === 'PARTIALLY_COMPLETED';
  const reportAvailable = report != null;

  const suspiciousRegions = [
    ...parseRegions(forensics?.suspiciousRegionsJson),
    ...parseRegions(aiManip?.suspiciousRegionsJson),
  ];

  const explanations  = parseStringArray(risk?.explanationJson);
  const contributions = parseObject(risk?.moduleContributionsJson) as { [k: string]: number | null };
  const contribEntries = Object.entries(contributions)
    .filter(([, v]) => v != null)
    .sort(([, a], [, b]) => (b ?? 0) - (a ?? 0));

  const SIGNAL_ROWS: Array<{ key: string; tab: TabKey; label: string; status: string | null; score: number | null }> = [
    { key: 'ocr',       tab: 'ocr_identity', label: 'OCR Extraction',       status: ocr?.status ?? null,       score: null },
    { key: 'forensics', tab: 'forensics',    label: 'Image Forensics',      status: forensics?.status ?? null, score: forensics?.riskScore ?? null },
    { key: 'metadata',  tab: 'metadata',     label: 'Metadata Inspection',  status: meta?.status ?? null,      score: meta?.evidenceScore ?? null },
    { key: 'identity',  tab: 'ocr_identity', label: 'Identity Consistency', status: identity?.status ?? null,  score: null },
    { key: 'face',      tab: 'face',         label: 'Face Verification',    status: face?.status ?? null,      score: face?.similarity ?? null },
    { key: 'ai',        tab: 'ai',           label: 'AI Screening',         status: aiManip?.status ?? null,   score: aiManip?.riskScore ?? null },
  ];

  const TABS: Array<{ key: TabKey; label: string; dotColor?: string }> = [
    { key: 'overview',     label: `Overview & Regions (${suspiciousRegions.length})` },
    { key: 'forensics',    label: 'Image Forensics', dotColor: forensics?.riskScore != null ? moduleRiskColor(forensics.riskScore) : undefined },
    { key: 'ai',           label: 'AI Screening',    dotColor: aiManip?.riskScore != null ? moduleRiskColor(aiManip.riskScore) : undefined },
    { key: 'ocr_identity', label: 'OCR & Identity',  dotColor: identity?.consistent === false ? 'var(--risk-high)' : undefined },
    { key: 'metadata',     label: 'Metadata',        dotColor: meta?.evidenceScore != null ? moduleRiskColor(meta.evidenceScore) : undefined },
    { key: 'face',         label: 'Face Verification' },
  ];

  const headline =
    explanations[0] ??
    (analysisComplete ? 'Screening complete across enabled modules.' : 'Awaiting screening completion.');

  return (
    <div>
      <div className="page-header">
        <div className="page-header-inner">
          <div style={{ minWidth: 0, flex: 1 }}>
            <nav className="breadcrumb" aria-label="Breadcrumb">
              <Link to="/history">Screenings</Link>
              <span>/</span>
              <Link to={`/documents/${id}`}>{doc.filename}</Link>
              <span>/</span>
              <span>Results</span>
            </nav>
            <div className={styles.titleRow}>
              <h1 className={styles.docName}>{doc.filename}</h1>
              <RiskBadge level={doc.riskLevel} />
              <StatusBadge status={doc.status} />
            </div>
          </div>

          <div className={styles.headerActions}>
            <Link to={`/documents/${id}/analysis`} className="btn btn-ghost btn-sm">
              <RotateCcw size={13} /> Pipeline &amp; Re-run
            </Link>
            {reportAvailable ? (
              <button className="btn btn-primary btn-sm" onClick={handleDownloadReport} disabled={downloading}>
                {downloading ? <><Loader2 size={13} className="spinner" /> Downloading…</> : <><Download size={13} /> Download PDF Report</>}
              </button>
            ) : (
              <button className="btn btn-ghost btn-sm" disabled title={analysisComplete ? 'Report unavailable' : 'Generated after analysis'}>
                <Download size={13} /> Report Pending
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="page-body">
        {downloadError && <ErrorMessage message={downloadError} />}

        {/* ── Verdict Strip ── */}
        <section className={styles.verdictStrip}>
          <div className={styles.verdictLeft}>
            <RiskGauge score={risk?.score ?? null} level={doc.riskLevel} />
            <div style={{ minWidth: 0 }}>
              <div className={styles.verdictHeadline}>
                {doc.riskLevel ? `${doc.riskLevel} RISK ASSESSMENT` : 'PENDING ASSESSMENT'}
              </div>
              <p className={styles.verdictSub}>{headline}</p>
            </div>
          </div>

          <div className={styles.verdictRight}>
            <div className={styles.scoreBlock}>
              <span className="label">Composite Score</span>
              <span className={styles.scoreBig} style={{ color: moduleRiskColor(risk?.score ?? null) }}>
                {risk ? scorePercent(risk.score) : '—'}
              </span>
              <span className={styles.scoreMeta}>
                {risk ? `Model v${risk.scoringVersion}` : (analysisComplete ? 'Unavailable' : 'Pending')}
              </span>
            </div>
          </div>
        </section>

        {/* ── Two-Column Forensics Workbench ── */}
        <div className={styles.workbench}>
          {/* Left: Tabbed Evidence Panels */}
          <section className="panel" style={{ overflow: 'hidden' }}>
            <div className={styles.tabBar} role="tablist" aria-label="Evidence modules">
              {TABS.map(tab => (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.key}
                  className={`${styles.tabBtn} ${activeTab === tab.key ? styles.tabBtnActive : ''}`}
                  onClick={() => setActiveTab(tab.key)}
                >
                  {tab.dotColor && <span className={styles.tabDot} style={{ background: tab.dotColor }} />}
                  {tab.label}
                </button>
              ))}
            </div>

            <div className={styles.tabContent}>
              {activeTab === 'overview' && (
                <>
                  <div className={styles.sectionBlock}>
                    <h2 className={styles.blockHeading}>Risk Explanations</h2>
                    {explanations.length > 0 ? (
                      <ul className={styles.explanationList}>
                        {explanations.map((e, i) => <li key={i} className={styles.explanationItem}>{e}</li>)}
                      </ul>
                    ) : (
                      <p className={styles.blockNote}>
                        {analysisComplete ? 'No detailed explanations recorded.' : 'Explanations appear once analysis finishes.'}
                      </p>
                    )}
                    <p className={styles.disclaimer}>
                      VeriLens provides probabilistic screening assessments — not legal determinations.
                      Findings indicate potential manipulation and elevated risk rather than definitive proof of authenticity or forgery.
                    </p>
                  </div>

                  <div className={styles.sectionBlock}>
                    <h2 className={styles.blockHeading}>Suspicious Regions ({suspiciousRegions.length})</h2>
                    {!analysisComplete ? (
                      <p className={styles.blockNote}>Region coordinates populate after analysis completes.</p>
                    ) : (
                      <RegionOverlay regions={suspiciousRegions} />
                    )}
                  </div>
                </>
              )}

              {activeTab === 'forensics' && (
                <div className={styles.sectionBlock}>
                  <h2 className={styles.blockHeading}>Image Forensics Telemetry</h2>
                  {forensics?.status === 'SUCCESS' ? (
                    <>
                      <div className={styles.metricGrid}>
                        <div className={styles.metricTile}>
                          <span className={styles.metricLabel}>Risk Score</span>
                          <span className={styles.metricVal} style={{ color: moduleRiskColor(forensics.riskScore) }}>
                            {scorePercent(forensics.riskScore)}
                          </span>
                        </div>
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
                        <div className={styles.metricTile}>
                          <span className={styles.metricLabel}>Latency</span>
                          <span className={styles.metricVal}>{forensics.processingTimeMs ?? '—'}ms</span>
                        </div>
                      </div>
                      <h3 className={styles.blockHeading} style={{ marginTop: 6 }}>Findings</h3>
                      <FindingsList json={forensics.findingsJson} />
                    </>
                  ) : forensics?.status === 'FAILED' ? (
                    <p className={styles.detailError}>{forensics.errorMessage ?? 'Image forensics failed.'}</p>
                  ) : (
                    <p className={styles.blockNote}>Image forensics has not been run for this document.</p>
                  )}
                </div>
              )}

              {activeTab === 'ai' && (
                <div className={styles.sectionBlock}>
                  <h2 className={styles.blockHeading}>AI Manipulation Screening</h2>
                  {aiManip?.status === 'SUCCESS' ? (
                    <>
                      <div className={styles.metricGrid}>
                        <div className={styles.metricTile}>
                          <span className={styles.metricLabel}>Risk Score</span>
                          <span className={styles.metricVal} style={{ color: moduleRiskColor(aiManip.riskScore) }}>
                            {scorePercent(aiManip.riskScore)}
                          </span>
                        </div>
                        <div className={styles.metricTile}>
                          <span className={styles.metricLabel}>Manipulation Type</span>
                          <span className={styles.metricVal}>{aiManip.manipulationType ?? '—'}</span>
                        </div>
                        <div className={styles.metricTile}>
                          <span className={styles.metricLabel}>Confidence</span>
                          <span className={styles.metricVal}>
                            {aiManip.confidence != null ? `${(aiManip.confidence * 100).toFixed(0)}%` : '—'}
                          </span>
                        </div>
                        <div className={styles.metricTile}>
                          <span className={styles.metricLabel}>Latency</span>
                          <span className={styles.metricVal}>{aiManip.processingTimeMs ?? '—'}ms</span>
                        </div>
                      </div>
                      <h3 className={styles.blockHeading} style={{ marginTop: 6 }}>Signal Findings</h3>
                      <FindingsList json={aiManip.findingsJson} />
                      <ModelInfoBlock json={aiManip.modelInfoJson} />
                    </>
                  ) : aiManip?.status === 'FAILED' ? (
                    <p className={styles.detailError}>{aiManip.errorMessage ?? 'AI manipulation screening failed.'}</p>
                  ) : (
                    <p className={styles.blockNote}>AI manipulation screening has not been run for this document.</p>
                  )}
                </div>
              )}

              {activeTab === 'ocr_identity' && (
                <>
                  <div className={styles.sectionBlock}>
                    <h2 className={styles.blockHeading}>OCR Text Extraction</h2>
                    {ocr?.status === 'SUCCESS' ? (
                      <>
                        <div className={styles.metricGrid}>
                          <div className={styles.metricTile}>
                            <span className={styles.metricLabel}>Pages</span>
                            <span className={styles.metricVal}>{ocr.pageCount ?? 0}</span>
                          </div>
                          <div className={styles.metricTile}>
                            <span className={styles.metricLabel}>Confidence</span>
                            <span className={styles.metricVal}>
                              {ocr.overallConfidence != null ? `${(ocr.overallConfidence * 100).toFixed(1)}%` : '—'}
                            </span>
                          </div>
                          <div className={styles.metricTile}>
                            <span className={styles.metricLabel}>Latency</span>
                            <span className={styles.metricVal}>{ocr.processingTimeMs ?? '—'}ms</span>
                          </div>
                        </div>
                        {ocr.extractedText ? (
                          <pre className={styles.codeBlock}>
                            {ocr.extractedText.slice(0, 2500)}
                            {ocr.extractedText.length > 2500 ? '\n…(truncated)' : ''}
                          </pre>
                        ) : (
                          <p className={styles.blockNote}>No readable text was extracted from this document.</p>
                        )}
                      </>
                    ) : ocr?.status === 'FAILED' ? (
                      <p className={styles.detailError}>{ocr.errorMessage ?? 'OCR failed.'}</p>
                    ) : (
                      <p className={styles.blockNote}>OCR has not been run for this document.</p>
                    )}
                  </div>

                  <div className={styles.sectionBlock}>
                    <h2 className={styles.blockHeading}>Identity Consistency Checks</h2>
                    {identity?.status === 'SUCCESS' ? (
                      <>
                        <div className={styles.metricGrid}>
                          <div className={styles.metricTile}>
                            <span className={styles.metricLabel}>Consistent</span>
                            <span
                              className={styles.metricVal}
                              style={{ color: identity.consistent ? 'var(--risk-low)' : 'var(--risk-high)' }}
                            >
                              {identity.consistent === true ? 'Yes' : identity.consistent === false ? 'No' : '—'}
                            </span>
                          </div>
                          <div className={styles.metricTile}>
                            <span className={styles.metricLabel}>Failed (H / M / L)</span>
                            <span className={styles.metricVal}>
                              {identity.failedHigh ?? 0} / {identity.failedMedium ?? 0} / {identity.failedLow ?? 0}
                            </span>
                          </div>
                          <div className={styles.metricTile}>
                            <span className={styles.metricLabel}>Latency</span>
                            <span className={styles.metricVal}>{identity.processingTimeMs ?? '—'}ms</span>
                          </div>
                        </div>
                        <CheckList json={identity.checksJson} />
                      </>
                    ) : identity?.status === 'NOT_APPLICABLE' ? (
                      <p className={styles.blockNote}>No text was extracted by OCR — identity consistency checks were skipped.</p>
                    ) : identity?.status === 'FAILED' ? (
                      <p className={styles.detailError}>{identity.errorMessage ?? 'Identity check failed.'}</p>
                    ) : (
                      <p className={styles.blockNote}>Identity consistency has not been run for this document.</p>
                    )}
                  </div>
                </>
              )}

              {activeTab === 'metadata' && (
                <div className={styles.sectionBlock}>
                  <h2 className={styles.blockHeading}>Metadata Inspection</h2>
                  {meta?.status === 'SUCCESS' ? (
                    <>
                      <div className={styles.metricGrid}>
                        <div className={styles.metricTile}>
                          <span className={styles.metricLabel}>Evidence Score</span>
                          <span className={styles.metricVal} style={{ color: moduleRiskColor(meta.evidenceScore) }}>
                            {scorePercent(meta.evidenceScore)}
                          </span>
                        </div>
                        <div className={styles.metricTile}>
                          <span className={styles.metricLabel}>Metadata Present</span>
                          <span className={styles.metricVal}>{meta.available ? 'Yes' : 'No'}</span>
                        </div>
                        <div className={styles.metricTile}>
                          <span className={styles.metricLabel}>Latency</span>
                          <span className={styles.metricVal}>{meta.processingTimeMs ?? '—'}ms</span>
                        </div>
                      </div>
                      <h3 className={styles.blockHeading} style={{ marginTop: 4 }}>Anomalies</h3>
                      <AnomalyList json={meta.anomaliesJson} />
                      <PropertiesBlock json={meta.propertiesJson} />
                    </>
                  ) : meta?.status === 'FAILED' ? (
                    <p className={styles.detailError}>{meta.errorMessage ?? 'Metadata analysis failed.'}</p>
                  ) : (
                    <p className={styles.blockNote}>Metadata analysis has not been run for this document.</p>
                  )}
                </div>
              )}

              {activeTab === 'face' && (
                <div className={styles.sectionBlock}>
                  <h2 className={styles.blockHeading}>Biometric Face Verification</h2>
                  {face ? (
                    face.status === 'NOT_APPLICABLE' ? (
                      <p className={styles.blockNote}>
                        {face.reason ?? 'No reference face portrait was provided — face verification was marked Not Applicable.'}
                      </p>
                    ) : (
                      <>
                        <div className={styles.metricGrid}>
                          <div className={styles.metricTile}>
                            <span className={styles.metricLabel}>Result</span>
                            <span className={styles.metricVal}>{face.status}</span>
                          </div>
                          <div className={styles.metricTile}>
                            <span className={styles.metricLabel}>Similarity</span>
                            <span className={styles.metricVal}>
                              {face.similarity != null ? `${(face.similarity * 100).toFixed(1)}%` : '—'}
                            </span>
                          </div>
                          <div className={styles.metricTile}>
                            <span className={styles.metricLabel}>Threshold</span>
                            <span className={styles.metricVal}>
                              {face.threshold != null ? `${(face.threshold * 100).toFixed(0)}%` : '—'}
                            </span>
                          </div>
                          <div className={styles.metricTile}>
                            <span className={styles.metricLabel}>Document Face</span>
                            <span className={styles.metricVal}>
                              {face.documentFaceDetected === true ? 'Detected' : face.documentFaceDetected === false ? 'Missing' : '—'}
                            </span>
                          </div>
                          <div className={styles.metricTile}>
                            <span className={styles.metricLabel}>Reference Face</span>
                            <span className={styles.metricVal}>
                              {face.referenceFaceDetected === true ? 'Detected' : face.referenceFaceDetected === false ? 'Missing' : '—'}
                            </span>
                          </div>
                        </div>
                        {face.note && <p className={styles.blockNote}>{face.note}</p>}
                        {face.errorMessage && <p className={styles.detailError}>{face.errorMessage}</p>}
                      </>
                    )
                  ) : (
                    <p className={styles.blockNote}>Face verification has not been run for this document.</p>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* Right: Inspector Rail */}
          <aside className={styles.rail}>
            <section className="panel" style={{ overflow: 'hidden' }}>
              <div className={styles.railHead}>
                <h2 className={styles.railTitle}>Module Signals</h2>
              </div>
              <div className={styles.signalList}>
                {SIGNAL_ROWS.map(m => (
                  <button
                    key={m.key}
                    type="button"
                    className={styles.signalRow}
                    onClick={() => setActiveTab(m.tab)}
                  >
                    <span className={styles.signalName}>{m.label}</span>
                    <span className={styles.signalRight}>
                      {m.score != null && (
                        <span style={{ color: moduleRiskColor(m.score), fontWeight: 600 }}>
                          {moduleRiskLabel(m.score)}
                        </span>
                      )}
                      {m.status === 'SUCCESS' ? (
                        <Check size={13} style={{ color: 'var(--risk-low)' }} />
                      ) : m.status === 'FAILED' ? (
                        <X size={13} style={{ color: 'var(--risk-high)' }} />
                      ) : (
                        <span style={{ color: 'var(--text-muted)' }}>
                          {m.status === 'NOT_APPLICABLE' ? 'N/A' : (m.status ?? (analysisComplete ? '—' : 'Pending'))}
                        </span>
                      )}
                    </span>
                  </button>
                ))}
              </div>
            </section>

            {contribEntries.length > 0 && (
              <section className="panel">
                <div className={styles.railHead}>
                  <h2 className={styles.railTitle}>Risk Contributions</h2>
                </div>
                <div className={styles.contribBody}>
                  {contribEntries.map(([key, val]) => {
                    const pct = Math.round((val ?? 0) * 100);
                    return (
                      <div key={key} className={styles.contribRow}>
                        <span className={styles.contribLabel}>{key.replace(/_/g, ' ')}</span>
                        <div className={styles.contribTrack}>
                          <div className={styles.contribFill} style={{ width: `${pct}%`, background: moduleRiskColor(val) }} />
                        </div>
                        <span className={styles.contribVal}>{pct}%</span>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            <section className="panel">
              <div className={styles.railHead}>
                <h2 className={styles.railTitle}>Case &amp; Report</h2>
              </div>
              <div>
                <div className={styles.metaRow}>
                  <span className={styles.metaKey}>Category</span>
                  <span className={styles.metaVal}>{doc.documentType}</span>
                </div>
                <div className={styles.metaRow}>
                  <span className={styles.metaKey}>MIME Type</span>
                  <span className={`mono ${styles.metaVal}`}>{doc.mimeType}</span>
                </div>
                {doc.uploadedAt && (
                  <div className={styles.metaRow}>
                    <span className={styles.metaKey}>Uploaded</span>
                    <span className={`num ${styles.metaVal}`}>{formatDate(doc.uploadedAt)}</span>
                  </div>
                )}
                {task && (
                  <div className={styles.metaRow}>
                    <span className={styles.metaKey}>Job ID</span>
                    <span className={`mono ${styles.metaVal}`}>{task.jobId.slice(0, 8)}</span>
                  </div>
                )}
                {report && (
                  <div className={styles.metaRow}>
                    <span className={styles.metaKey}>PDF Report</span>
                    <span className={`mono ${styles.metaVal}`}>
                      {report.fileSize != null ? `${(report.fileSize / 1024).toFixed(0)} KB` : 'Ready'}
                    </span>
                  </div>
                )}
              </div>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function FindingsList({ json }: { json: string | null | undefined }) {
  const findings = parseArray(json);
  if (findings.length === 0) return <p className={styles.blockNote}>No findings recorded.</p>;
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
  if (anomalies.length === 0) return <p className={styles.blockNote}>No metadata anomalies detected.</p>;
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
  if (checks.length === 0) return <p className={styles.blockNote}>No consistency checks recorded.</p>;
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
    <div style={{ marginTop: 8 }}>
      <h3 className={styles.blockHeading} style={{ marginBottom: 8 }}>Extracted Properties</h3>
      <div className={styles.propGrid}>
        {keys.map(k => (
          <div key={k} className={styles.propCard}>
            <div className={styles.propKey}>{k}</div>
            <div className={styles.propVal}>{String(props[k])}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ModelInfoBlock({ json }: { json: string | null | undefined }) {
  const info = parseObject(json);
  if (Object.keys(info).length === 0) return null;
  const rawLimitations = info['limitations'];
  const limitations: string[] = Array.isArray(rawLimitations) ? (rawLimitations as string[]) : [];
  return (
    <div style={{ marginTop: 8 }}>
      <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
        Model: <strong style={{ color: 'var(--text-secondary)' }}>{String(info['name'] ?? '')}</strong> v{String(info['version'] ?? '')}
      </p>
      {limitations.length > 0 && (
        <ul className={styles.limitationList}>
          {limitations.map((l, i) => <li key={i}>{l}</li>)}
        </ul>
      )}
    </div>
  );
}
