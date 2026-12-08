import {
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, FileText, Play, ScanFace, Upload as UploadIcon, X } from 'lucide-react';
import { api, ApiException } from '../../api/client';
import type { DocumentResponse } from '../../types';
import styles from './Upload.module.css';

const DOC_TYPES = [
  { value: 'IDENTITY',      label: 'Identity',      hint: 'Passports, IDs, licenses' },
  { value: 'CERTIFICATE',   label: 'Certificate',   hint: 'Academic degrees, credentials' },
  { value: 'EXPERIENCE',    label: 'Experience',    hint: 'Employment & reference letters' },
  { value: 'INSTITUTIONAL', label: 'Institutional', hint: 'Official records & filings' },
  { value: 'REPORT',        label: 'Report',        hint: 'Financial, lab, or audit PDFs' },
];

const ALLOWED_MIME = ['application/pdf', 'image/jpeg', 'image/png'];
const ALLOWED_EXT = /\.(pdf|jpg|jpeg|png)$/i;

function formatBytes(b: number) {
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`;
  return `${(b / 1024 / 1024).toFixed(1)} MB`;
}

function isImageFile(f: File | null): boolean {
  if (!f) return false;
  return f.type.startsWith('image/') || /\.(jpg|jpeg|png)$/i.test(f.name);
}

export function Upload() {
  const [file, setFile] = useState<File | null>(null);
  const [faceFile, setFaceFile] = useState<File | null>(null);
  const [docType, setDocType] = useState('IDENTITY');
  const [description, setDescription] = useState('');
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const faceRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  const filePreview = useMemo(
    () => (file && isImageFile(file) ? URL.createObjectURL(file) : null),
    [file],
  );
  const facePreview = useMemo(
    () => (faceFile && isImageFile(faceFile) ? URL.createObjectURL(faceFile) : null),
    [faceFile],
  );

  useEffect(() => () => { if (filePreview) URL.revokeObjectURL(filePreview); }, [filePreview]);
  useEffect(() => () => { if (facePreview) URL.revokeObjectURL(facePreview); }, [facePreview]);

  function validateFile(f: File): boolean {
    if (!ALLOWED_MIME.includes(f.type) && !ALLOWED_EXT.test(f.name)) {
      setError('Unsupported file type. Allowed: PDF, JPG, PNG.');
      return false;
    }
    if (f.size > 20 * 1024 * 1024) {
      setError('File exceeds the 20 MB size limit.');
      return false;
    }
    return true;
  }

  function pickFile(f: File) {
    if (!validateFile(f)) return;
    setError('');
    setFile(f);
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) pickFile(f);
  }

  function onFileChange(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (f) pickFile(f);
  }

  async function submitUpload(startImmediately: boolean) {
    if (!file) return;
    setLoading(true);
    setError('');
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('documentType', docType);
      if (description.trim()) form.append('description', description.trim());
      if (faceFile) form.append('referenceFace', faceFile);
      const doc = await api.postForm<DocumentResponse>('/documents', form);
      if (startImmediately) {
        try {
          await api.post(`/documents/${doc.id}/analysis`, {});
          navigate(`/documents/${doc.id}/analysis`);
          return;
        } catch {
          navigate(`/documents/${doc.id}`);
          return;
        }
      }
      navigate(`/documents/${doc.id}`);
    } catch (err) {
      setError(err instanceof ApiException ? err.message : 'Upload failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void submitUpload(true);
  }

  const selectedCategory = DOC_TYPES.find(t => t.value === docType);

  return (
    <div>
      <div className="page-header">
        <div className="page-header-inner">
          <div>
            <h1>New Screening</h1>
            <p className="page-subtitle">Upload a document and optional reference portrait to initiate screening</p>
          </div>
          <Link to="/dashboard" className="btn btn-ghost btn-sm">Cancel</Link>
        </div>
      </div>

      <div className="page-body">
        <form onSubmit={handleSubmit} className={styles.layout} noValidate>
          {/* ── Left Column: Files ── */}
          <div className={styles.col}>
            <section className="panel">
              <div className={styles.panelHead}>
                <h2 className={styles.panelTitle}>1. Primary Document</h2>
                <span className={styles.panelSub}>PDF, JPG, PNG · Max 20 MB</span>
              </div>
              <div className={styles.panelBody}>
                <input ref={fileRef} type="file" accept=".pdf,.jpg,.jpeg,.png" hidden onChange={onFileChange} />
                {file ? (
                  <div className={styles.selectedFile}>
                    {filePreview && (
                      <div className={styles.previewFrame}>
                        <img src={filePreview} alt="Document preview" className={styles.previewImg} />
                      </div>
                    )}
                    <div className={styles.fileRow}>
                      <div className={styles.fileBadge}>
                        <FileText size={16} />
                      </div>
                      <div className={styles.fileText}>
                        <div className={styles.fileName}>{file.name}</div>
                        <div className={styles.fileMeta}>{formatBytes(file.size)} · {file.type || 'document'}</div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => fileRef.current?.click()}
                      >
                        Replace
                      </button>
                      <button
                        type="button"
                        className="btn btn-subtle btn-sm"
                        onClick={() => { setFile(null); if (fileRef.current) fileRef.current.value = ''; }}
                        aria-label="Remove file"
                      >
                        <X size={15} />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    className={`${styles.dropZone} ${dragging ? styles.dragging : ''}`}
                    onDragOver={e => { e.preventDefault(); setDragging(true); }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={onDrop}
                    onClick={() => fileRef.current?.click()}
                    role="button"
                    tabIndex={0}
                    aria-label="Upload document — click or drag and drop"
                    onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && fileRef.current?.click()}
                  >
                    <UploadIcon size={22} className={styles.dropIcon} />
                    <div className={styles.dropMain}>Drop document here or click to select</div>
                    <div className={styles.dropSub}>Scanned image or PDF up to 20 MB</div>
                  </div>
                )}
              </div>
            </section>

            <section className="panel">
              <div className={styles.panelHead}>
                <h2 className={styles.panelTitle}>2. Reference Portrait</h2>
                <span className={styles.panelSub}>Optional · Enables face verification</span>
              </div>
              <div className={styles.panelBody}>
                <input
                  ref={faceRef}
                  type="file"
                  accept=".jpg,.jpeg,.png"
                  hidden
                  onChange={e => { const f = e.target.files?.[0]; setFaceFile(f ?? null); }}
                />
                {faceFile ? (
                  <div className={`${styles.faceDrop} ${styles.hasFace}`}>
                    {facePreview ? (
                      <img src={facePreview} alt="Reference face preview" className={styles.faceThumb} />
                    ) : (
                      <ScanFace size={18} className={styles.dropIcon} />
                    )}
                    <div className={styles.fileText}>
                      <div className={styles.fileName}>{faceFile.name}</div>
                      <div className={styles.fileMeta}>{formatBytes(faceFile.size)}</div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-subtle btn-sm"
                      onClick={() => { setFaceFile(null); if (faceRef.current) faceRef.current.value = ''; }}
                      aria-label="Remove reference face"
                    >
                      <X size={15} />
                    </button>
                  </div>
                ) : (
                  <div
                    className={styles.faceDrop}
                    onClick={() => faceRef.current?.click()}
                    role="button"
                    tabIndex={0}
                    aria-label="Upload reference face photo"
                    onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && faceRef.current?.click()}
                  >
                    <ScanFace size={18} className={styles.dropIcon} />
                    <div className={styles.fileText}>
                      <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)' }}>
                        Attach reference portrait (JPG, PNG)
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        If omitted, face verification is marked Not Applicable
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* ── Right Column: Case Configuration & Submit ── */}
          <div className={styles.col}>
            <section className="panel">
              <div className={styles.panelHead}>
                <h2 className={styles.panelTitle}>3. Case Metadata</h2>
              </div>
              <div className={styles.panelBody}>
                <div>
                  <div className="label" style={{ marginBottom: 8 }}>Document Category</div>
                  <div className={styles.typeList} role="radiogroup" aria-label="Document Category">
                    {DOC_TYPES.map(t => {
                      const selected = docType === t.value;
                      return (
                        <button
                          key={t.value}
                          type="button"
                          className={`${styles.typeOption} ${selected ? styles.typeOptionSelected : ''}`}
                          onClick={() => setDocType(t.value)}
                          role="radio"
                          aria-checked={selected}
                        >
                          <div className={styles.typeLeft}>
                            <span className={styles.radioDot}>
                              {selected && <span className={styles.radioInner} />}
                            </span>
                            <span className={styles.typeName}>{t.label}</span>
                          </div>
                          <span className={styles.typeDesc}>{t.hint}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label htmlFor="description" className="label" style={{ display: 'block', marginBottom: 6 }}>
                    Case Notes (Optional)
                  </label>
                  <textarea
                    id="description"
                    value={description}
                    onChange={e => setDescription(e.target.value)}
                    rows={3}
                    placeholder="Context, applicant reference, or review notes…"
                    style={{ width: '100%', resize: 'vertical' }}
                  />
                </div>

                <div className={styles.summaryList}>
                  <div className={styles.summaryRow}>
                    <span>Document</span>
                    <span>{file ? file.name : 'Not selected'}</span>
                  </div>
                  <div className={styles.summaryRow}>
                    <span>Category</span>
                    <span>{selectedCategory?.label}</span>
                  </div>
                  <div className={styles.summaryRow}>
                    <span>Face Match</span>
                    <span>{faceFile ? 'Included' : 'Skipped (N/A)'}</span>
                  </div>
                </div>

                {error && (
                  <div className={styles.error} role="alert">
                    <AlertCircle size={15} style={{ flexShrink: 0 }} />
                    <span>{error}</span>
                  </div>
                )}

                <div className={styles.actions}>
                  <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={!file || loading}>
                    {loading ? (
                      <><span className="spinner" /> Uploading…</>
                    ) : (
                      <><Play size={14} /> Upload &amp; Start Screening</>
                    )}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ width: '100%' }}
                    disabled={!file || loading}
                    onClick={() => void submitUpload(false)}
                  >
                    Save Without Analysing
                  </button>
                </div>
              </div>
            </section>
          </div>
        </form>
      </div>
    </div>
  );
}
