import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, BrainCircuit, Eye, EyeOff, FileSearch, Fingerprint, ScanFace, ShieldCheck } from 'lucide-react';
import { ApiException } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import styles from './Login.module.css';

export function Login() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login, register } = useAuth();
  const navigate = useNavigate();

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'login') {
        await login(username, password);
      } else {
        await register(username, email, password, fullName);
      }
      navigate('/dashboard');
    } catch (err) {
      if (err instanceof ApiException) setError(err.message);
      else setError('An unexpected error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  function switchMode(m: 'login' | 'register') {
    setMode(m);
    setError('');
  }

  return (
    <div className={styles.page}>
      {/* ── Left brand showcase ── */}
      <div className={styles.showcase}>
        <div className={styles.showcaseContent}>
          <div className={styles.logoIcon}>
            <ShieldCheck size={32} />
          </div>
          <h1 className={styles.showcaseTitle}>VeriLens</h1>
          <p className={styles.showcaseTagline}>
            AI-powered document screening workstation. Detect potential manipulation
            with multi-signal forensic analysis.
          </p>
          <div className={styles.features}>
            <div className={styles.feature}>
              <FileSearch size={18} className={styles.featureIcon} />
              <div>
                <div className={styles.featureLabel}>OCR &amp; Text Extraction</div>
                <div className={styles.featureDesc}>Field recognition and content consistency analysis</div>
              </div>
            </div>
            <div className={styles.feature}>
              <Fingerprint size={18} className={styles.featureIcon} />
              <div>
                <div className={styles.featureLabel}>Image Forensics</div>
                <div className={styles.featureDesc}>ELA, noise inconsistency, and edge detection</div>
              </div>
            </div>
            <div className={styles.feature}>
              <ScanFace size={18} className={styles.featureIcon} />
              <div>
                <div className={styles.featureLabel}>Face Verification</div>
                <div className={styles.featureDesc}>Biometric comparison with reference photos</div>
              </div>
            </div>
            <div className={styles.feature}>
              <BrainCircuit size={18} className={styles.featureIcon} />
              <div>
                <div className={styles.featureLabel}>AI Screening</div>
                <div className={styles.featureDesc}>Frequency-domain and statistical tamper analysis</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── Right form panel ── */}
      <div className={styles.formPanel}>
        <div className={styles.formContainer}>
          <div className={styles.mobileBrand}>
            <div className={styles.mobileBrandIcon}>
              <ShieldCheck size={20} />
            </div>
            <span className={styles.mobileBrandName}>VeriLens</span>
          </div>

          <div className={styles.formHeader}>
            <h2 className={styles.formTitle}>
              {mode === 'login' ? 'Welcome back' : 'Create account'}
            </h2>
            <p className={styles.formSubtitle}>
              {mode === 'login'
                ? 'Sign in to your screening workspace'
                : 'Set up your analyst credentials'}
            </p>
          </div>

          <div className={styles.tabs} role="tablist">
            <button
              role="tab"
              aria-selected={mode === 'login'}
              className={`${styles.tab} ${mode === 'login' ? styles.tabActive : ''}`}
              onClick={() => switchMode('login')}
            >
              Sign In
            </button>
            <button
              role="tab"
              aria-selected={mode === 'register'}
              className={`${styles.tab} ${mode === 'register' ? styles.tabActive : ''}`}
              onClick={() => switchMode('register')}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleSubmit} className={styles.form} noValidate>
            {mode === 'register' && (
              <div className={styles.field}>
                <label htmlFor="fullName" className={styles.fieldLabel}>Full Name</label>
                <input id="fullName" type="text" value={fullName} onChange={e => setFullName(e.target.value)} placeholder="Jane Smith" required autoComplete="name" />
              </div>
            )}

            <div className={styles.field}>
              <label htmlFor="username" className={styles.fieldLabel}>Username</label>
              <input id="username" type="text" value={username} onChange={e => setUsername(e.target.value)} placeholder="username" required autoComplete="username" />
            </div>

            {mode === 'register' && (
              <div className={styles.field}>
                <label htmlFor="email" className={styles.fieldLabel}>Email</label>
                <input id="email" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="user@example.com" required autoComplete="email" />
              </div>
            )}

            <div className={styles.field}>
              <label htmlFor="password" className={styles.fieldLabel}>Password</label>
              <div className={styles.passwordWrap}>
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                />
                <button
                  type="button"
                  className={styles.eyeBtn}
                  onClick={() => setShowPassword(s => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {error && (
              <div className={styles.error} role="alert">
                <AlertCircle size={16} style={{ flexShrink: 0 }} />
                {error}
              </div>
            )}

            <button type="submit" className={`btn btn-primary ${styles.submitBtn}`} disabled={loading}>
              {loading ? <><span className="spinner" /> Please wait…</> : mode === 'login' ? 'Sign In' : 'Create Account'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
