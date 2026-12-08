import {
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, FileText, Play, ScanFace, ShieldCheck, Upload as UploadIcon, X } from 'lucide-react';
import { api, ApiException } from '../../api/client';
import type { DocumentResponse } from '../../types';
import styles from './Upload.module.css';

const DOC_TYPES = [
  { value: 'IDENTITY',      label: 'Identity' },
  { value: 'CERTIFICATE',   label: 'Certificate' },
  { value: 'EXPERIENCE',    label: 'Experience' },
  { value: 'INSTITUTIONAL', label: 'Institutional' },
  { value: 'REPORT',        label: 'Report' },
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

  useEffect(() => {
    return () => {
      if (filePreview) URL.revokeObjectURL(filePreview);
    };
  }, [filePreview]);

  useEffect(() => {
    return () => {
      if (facePreview) URL.revokeObjectURL(facePreview);
    };
  }, [facePreview]);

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
          // Document uploaded successfully; fall back to details page if analysis initiation failed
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

  return (
    <div className={styles.page}>
      <div className={styles.pageHeader}>
        <h1>New Screening</h1>
        <p className={styles.subtitle}>Upload a document to begin multi-signal forensic analysis</p>
      </div>

      <form onSubmit={handleSubmit} className={styles.form} noValidate>
        <div className={styles.grid}>
          {/* ── Document file section ── */}
          <div className={styles.section}>
            <h3 className={styles.sectionTitle}>
              <FileText size={16} className={styles.sectionIcon} />
              Document File
            </h3>

            <div
              className={`${styles.dropZone} ${dragging ? styles.dragging : ''} ${file ? styles.hasFile : ''}`}
              onDragOver={e => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              onClick={() => fileRef.current?.click()}
              role="button"
              tabIndex={0}
              aria-label="Upload document — click or drag and drop"
              onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && fileRef.current?.click()}
            >
              <input ref={fileRef} type="file" accept=".pdf,.jpg,.jpeg,.png" hidden onChange={onFileChange} />
              {file ? (
                <div className={styles.fileInfo}>
                  <div className={styles.fileIconWrap}>
                    {filePreview ? <img src={filePreview} alt="" className={styles.thumbImg} /> : <FileText size={18} />}
                  </div>
                  <div className={styles.fileText}>
                    <div className={styles.fileName}>{file.name}</div>
                    <div className={styles.fileMeta}>{formatBytes(file.size)} · {file.type || 'file'}</div>
                  </div>
                  <button
                    type="button"
                    className={styles.clearBtn}
                    onClick={e => { e.stopPropagation(); setFile(null); if (fileRef.current) fileRef.current.value = ''; }}
                    aria-label="Remove file"
                  >
                    <X size={16} />
                  </button>
                </div>
              ) : (
                <div className={styles.dropPrompt}>
                  <UploadIcon size={28} className={styles.dropIcon} />
                  <span className={styles.dropMain}>Drop document here or click to browse</span>
                  <span className={styles.dropSub}>PDF, JPG, PNG · Max 20 MB</span>
                </div>
              )}
            </div>

            {filePreview && (
              <div className={styles.previewBox}>
                <img src={filePreview} alt="Document preview" className={styles.previewImg} />
              </div>
            )}

            <div className={styles.fields}>
              <div className={styles.field}>
                <span className="label">Document Type</span>
                <div className={styles.typeGrid} role="radiogroup" aria-label="Document Type">
                  {DOC_TYPES.map(t => (
                    <button
                      key={t.value}
                      type="button"
                      className={`${styles.typeCard} ${docType === t.value ? styles.selected : ''}`}
                      onClick={() => setDocType(t.value)}
                      role="radio"
                      aria-checked={docType === t.value}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className={styles.field}>
                <label htmlFor="description" className="label">
                  Description <span style={{ color: 'var(--text-muted)', textTransform: 'none', letterSpacing: 0 }}>(optional)</span>
                </label>
                <textarea
                  id="description"
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  rows={2}
                  placeholder="Brief description of the document…"
                  style={{ width: '100%', resize: 'vertical' }}
                />
              </div>
            </div>
          </div>

          {/* ── Reference face section ── */}
          <div className={styles.section}>
            <h3 className={styles.sectionTitle}>
              <ScanFace size={16} className={styles.sectionIcon} />
              Reference Face <span className={styles.optional}>— Optional</span>
            </h3>
            <p className={styles.sectionDesc}>
              Provide a reference portrait to enable biometric face verification against
              the photo on the document. If omitted, that module will be marked Not Applicable.
            </p>

            <div
              className={`${styles.dropZoneSm} ${faceFile ? styles.hasFile : ''}`}
              onClick={() => faceRef.current?.click()}
              role="button"
              tabIndex={0}
              aria-label="Upload reference face photo"
              onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && faceRef.current?.click()}
            >
              <input ref={faceRef} type="file" accept=".jpg,.jpeg,.png" hidden onChange={e => { const f = e.target.files?.[0]; setFaceFile(f ?? null); }} />
              {faceFile ? (
                <div className={styles.fileInfo}>
                  {facePreview ? (
                    <img src={facePreview} alt="Reference face preview" className={styles.faceThumb} />
                  ) : (
                    <ScanFace size={16} className={styles.faceIcon} />
                  )}
                  <div className={styles.fileText}>
                    <div className={styles.fileName}>{faceFile.name}</div>
                    <div className={styles.fileMeta}>{formatBytes(faceFile.size)}</div>
                  </div>
                  <button
                    type="button"
                    className={styles.clearBtn}
                    onClick={e => { e.stopPropagation(); setFaceFile(null); if (faceRef.current) faceRef.current.value = ''; }}
                    aria-label="Remove reference face"
                  >
                    <X size={14} />
                  </button>
                </div>
              ) : (
                <>
                  <ScanFace size={16} className={styles.faceIcon} />
                  <span>Click to add reference face (JPG, PNG)</span>
                </>
              )}
            </div>

            <div className={styles.pipelineHint}>
              <div className={styles.pipelineHintTitle}>
                <ShieldCheck size={13} style={{ color: 'var(--accent)' }} />
                6-Signal Screening Pipeline
              </div>
              Documents are evaluated across OCR extraction, ELA/noise image forensics,
              metadata inspection, identity field consistency, optional face matching,
              and frequency-domain AI manipulation screening.
            </div>
          </div>
        </div>

        {error && (
          <div className={styles.error} role="alert">
            <AlertCircle size={16} style={{ flexShrink: 0 }} />
            {error}
          </div>
        )}

        <div className={styles.actions}>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={!file || loading}
            onClick={() => void submitUpload(false)}
          >
            <UploadIcon size={16} /> Save Without Analysing
          </button>
          <button type="submit" className="btn btn-primary" disabled={!file || loading}>
            {loading ? (
              <><span className="spinner" /> Uploading…</>
            ) : (
              <><Play size={16} /> Upload &amp; Start Screening</>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
