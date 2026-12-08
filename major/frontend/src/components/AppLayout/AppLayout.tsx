import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Activity, Clock, LayoutDashboard, LogOut, Menu, ShieldCheck, Upload, X } from 'lucide-react';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import type { HealthStatus } from '../../types';
import styles from './AppLayout.module.css';

const NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/upload', label: 'New Screening', icon: Upload },
  { to: '/history', label: 'History', icon: Clock },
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
    ? 'Backend Unreachable'
    : !health
    ? 'Checking Services…'
    : allUp
    ? 'All Systems Operational'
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
            <div className={styles.brandIcon}>
              <ShieldCheck size={20} />
            </div>
            <div>
              <span className={styles.brandName}>VeriLens</span>
              <span className={styles.brandTag}>Document Screening</span>
            </div>
          </div>
          <button
            className={styles.closeBtn}
            onClick={() => setDrawerOpen(false)}
            aria-label="Close navigation"
          >
            <X size={16} />
          </button>
        </div>

        <nav className={styles.nav} aria-label="Main navigation">
          <div className={styles.navSectionLabel}>Workstation</div>
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => setDrawerOpen(false)}
              className={({ isActive }) =>
                `${styles.navItem} ${isActive ? styles.active : ''}`
              }
            >
              <Icon size={16} />
              {label}
            </NavLink>
          ))}
        </nav>

        <Link
          to="/system"
          onClick={() => setDrawerOpen(false)}
          className={`${styles.statusSection} ${healthError ? styles.statusSectionDown : degraded ? styles.statusSectionWarn : ''}`}
          title="View system diagnostics"
        >
          <span className={styles.statusDot} />
          <span>{statusLabel}</span>
        </Link>

        <div className={styles.userSection}>
          <Link to="/system" onClick={() => setDrawerOpen(false)} className={styles.userLink}>
            <div className={styles.avatar}>{initials}</div>
            <div className={styles.userInfo}>
              <div className={styles.userName}>{user?.username}</div>
              <div className={styles.userRole}>{user?.role}</div>
            </div>
          </Link>
          <button
            className={styles.logoutBtn}
            onClick={handleLogout}
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut size={16} />
          </button>
        </div>
      </aside>

      <div className={styles.contentWrap}>
        <header className={styles.mobileHeader}>
          <div className={styles.mobileBrand}>
            <div className={styles.brandIcon}>
              <ShieldCheck size={18} />
            </div>
            <span className={styles.brandName}>VeriLens</span>
          </div>
          <button
            className={styles.menuBtn}
            onClick={() => setDrawerOpen(true)}
            aria-label="Open navigation"
          >
            <Menu size={18} />
          </button>
        </header>

        <main id="main-content" className={styles.main} role="main">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
