import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Activity, FolderSearch, LayoutGrid, LogOut, Menu, PlusCircle, ShieldCheck, X } from 'lucide-react';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import type { HealthStatus } from '../../types';
import styles from './AppLayout.module.css';

const NAV = [
  { to: '/dashboard', label: 'Overview', icon: LayoutGrid },
  { to: '/upload', label: 'New Screening', icon: PlusCircle },
  { to: '/history', label: 'Screenings', icon: FolderSearch },
  { to: '/system', label: 'System & Profile', icon: Activity },
] as const;

export function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [healthError, setHealthError] = useState(false);

  useEffect(() => {
    let active = true;
    const check = () => {
      api.get<HealthStatus>('/health')
        .then(h => { if (active) { setHealth(h); setHealthError(false); } })
        .catch(() => { if (active) { setHealthError(true); } });
    };
    check();
    const timer = setInterval(check, 60000);
    return () => { active = false; clearInterval(timer); };
  }, []);

  function handleLogout() {
    logout();
    navigate('/login');
  }

  const initials = user?.username?.slice(0, 2).toUpperCase() ?? '??';
  const allUp = !healthError && health?.status === 'UP' && health?.database === 'UP' && health?.aiService === 'UP';
  const degraded = !healthError && health != null && !allUp;
  const statusLabel = healthError
    ? 'Services offline'
    : !health
    ? 'Checking services…'
    : allUp
    ? 'All systems operational'
    : `Degraded (${health.aiService !== 'UP' ? 'AI' : 'DB'})`;

  return (
    <div className={styles.shell}>
      <a href="#main-content" className="skip-link">Skip to content</a>

      {drawerOpen && (
        <div
          className={styles.backdrop}
          onClick={() => setDrawerOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`${styles.sidebar} ${drawerOpen ? styles.sidebarOpen : ''}`}
        role="complementary"
        aria-label="Sidebar"
      >
        <div className={styles.brand}>
          <div className={styles.brandLeft}>
            <div className={styles.brandMark}>
              <ShieldCheck size={16} />
            </div>
            <div>
              <span className={styles.brandName}>VeriLens</span>
              <span className={styles.brandTag}>Forensics Console</span>
            </div>
          </div>
          <button
            className={styles.closeBtn}
            onClick={() => setDrawerOpen(false)}
            aria-label="Close navigation"
          >
            <X size={15} />
          </button>
        </div>

        <nav className={styles.nav} aria-label="Main navigation">
          <div className={styles.navSectionLabel}>Workspace</div>
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => setDrawerOpen(false)}
              className={({ isActive }) =>
                `${styles.navItem} ${isActive ? styles.active : ''}`
              }
            >
              <Icon size={15} className={styles.navIcon} />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className={styles.footerGroup}>
          <Link
            to="/system"
            onClick={() => setDrawerOpen(false)}
            className={styles.statusLink}
            title="Inspect system diagnostics"
          >
            <span
              className={`${styles.statusDot} ${healthError ? styles.statusDotDown : degraded ? styles.statusDotWarn : ''}`}
            />
            <span>{statusLabel}</span>
          </Link>

          <div className={styles.userRow}>
            <Link to="/system" onClick={() => setDrawerOpen(false)} className={styles.userLink}>
              <div className={styles.avatar}>{initials}</div>
              <div className={styles.userInfo}>
                <div className={styles.userName}>{user?.fullName || user?.username}</div>
                <div className={styles.userRole}>{user?.role}</div>
              </div>
            </Link>
            <button
              className={styles.logoutBtn}
              onClick={handleLogout}
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut size={14} />
            </button>
          </div>
        </div>
      </aside>

      <div className={styles.contentWrap}>
        <header className={styles.mobileHeader}>
          <div className={styles.mobileBrand}>
            <div className={styles.brandMark}>
              <ShieldCheck size={15} />
            </div>
            <span className={styles.brandName}>VeriLens</span>
          </div>
          <button
            className={styles.menuBtn}
            onClick={() => setDrawerOpen(true)}
            aria-label="Open navigation"
          >
            <Menu size={16} />
          </button>
        </header>

        <main id="main-content" className={styles.main} role="main">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
