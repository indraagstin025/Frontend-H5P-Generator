import { BookmarkIcon, DashboardIcon, ExitIcon, FileTextIcon, GearIcon, PersonIcon, ViewGridIcon } from '@radix-ui/react-icons';
import { useEffect, useRef, useState } from 'react';
import { FloatingShapes } from '../../components/UI/FloatingShapes';

interface HomeSidebarProps {
  displayName: string;
  userEmail?: string;
  avatarUrl?: string | null;
  userRole?: 'USER' | 'ADMIN';
  activeNav: 'dashboard' | 'materi' | 'template' | 'template-saya';
  itemCount: number;
  onNavigateDashboard: () => void;
  onNavigateMateri: () => void;
  onNavigateTemplate: () => void;
  onNavigateMyTemplates: () => void;
  onNavigateAdmin?: () => void;
  onLogout: () => void;
  onSettings: () => void;
}

export function HomeSidebar({
  displayName,
  userEmail,
  avatarUrl,
  userRole,
  activeNav,
  itemCount,
  onNavigateDashboard,
  onNavigateMateri,
  onNavigateTemplate,
  onNavigateMyTemplates,
  onNavigateAdmin,
  onLogout,
  onSettings,
}: HomeSidebarProps) {
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const profileButtonRef = useRef<HTMLButtonElement>(null);
  const name = displayName || 'Akun Anda';
  const roleLabel = userRole === 'ADMIN' ? 'Administrator Sistem' : 'Instruktur LMS';

  useEffect(() => {
    if (!profileOpen) return;
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !profileRef.current?.contains(event.target)) setProfileOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setProfileOpen(false);
        profileButtonRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('keydown', escape);
    };
  }, [profileOpen]);
  return (
    <aside className="db-sidebar floating-shapes-host" aria-label="Navigasi utama">
      <FloatingShapes />
      <div className="db-brand">
        <svg className="db-brand-logo" viewBox="150 75 315 260" role="img" aria-label="H5P Generator">
          <image href="/landing-logo.png" width="640" height="400" />
        </svg>
        <div className="db-brand-text">
          <span className="db-brand-title">H5P Generator</span>
          <div className="db-brand-sub">
            <span className="db-brand-tag">Ruang kreasi pembelajaran</span>
          </div>
        </div>
      </div>

      <p className="db-nav-label">NAVIGASI UTAMA</p>
      <nav className="db-nav" aria-label="Menu navigasi">
        <button
          type="button"
          className={`db-nav-btn ${activeNav === 'dashboard' ? 'active' : ''}`}
          aria-current={activeNav === 'dashboard' ? 'page' : undefined}
          onClick={onNavigateDashboard}
        >
          <div className="db-nav-btn-inner">
            <DashboardIcon />
            <span>Dashboard</span>
          </div>
        </button>

        <button
          type="button"
          className={`db-nav-btn ${activeNav === 'materi' ? 'active' : ''}`}
          aria-current={activeNav === 'materi' ? 'page' : undefined}
          onClick={onNavigateMateri}
        >
          <div className="db-nav-btn-inner">
            <FileTextIcon />
            <span>Materi Saya</span>
          </div>
          <span className="db-nav-badge">{itemCount}</span>
        </button>

        <button type="button" className={`db-nav-btn ${activeNav === 'template' ? 'active' : ''}`} aria-current={activeNav === 'template' ? 'page' : undefined} onClick={onNavigateTemplate}>
          <div className="db-nav-btn-inner"><ViewGridIcon /><span>Template</span></div>
        </button>

        <button type="button" className={`db-nav-btn ${activeNav === 'template-saya' ? 'active' : ''}`} aria-current={activeNav === 'template-saya' ? 'page' : undefined} onClick={onNavigateMyTemplates}>
          <div className="db-nav-btn-inner"><BookmarkIcon /><span>Template Saya</span></div>
        </button>
        {onNavigateAdmin && (
          <button type="button" className="db-nav-btn" onClick={onNavigateAdmin}>
            <div className="db-nav-btn-inner">
              <PersonIcon />
              <span>Kelola Pengguna</span>
            </div>
          </button>
        )}
      </nav>

      {/* User profile footer di sidebar */}
      <div className="db-side-foot" ref={profileRef} onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setProfileOpen(false);
      }}>
        <button className="db-profile-trigger" type="button" ref={profileButtonRef}
          aria-expanded={profileOpen} aria-controls="db-profile-popup"
          onClick={() => setProfileOpen((open) => !open)}>
          <span className="db-user-info">
            <span className="db-avatar" aria-hidden="true">
              {avatarUrl ? <img src={avatarUrl.startsWith('/api/') ? `${API_BASE_URL.replace(/\/api$/, '')}${avatarUrl}` : avatarUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit' }} /> : name.charAt(0).toLocaleUpperCase('id-ID')}
            </span>
            <span className="db-profile-name">
              <strong>{name}</strong>
              <small>{userEmail || roleLabel}</small>
            </span>
          </span>
        </button>
        <div id="db-profile-popup" className="db-profile-popup" hidden={!profileOpen}>
          <p>{userEmail ? `${name} (${roleLabel})` : 'Akun Anda'}</p>
          <button type="button" style={{ color: '#173d25' }} onClick={() => { setProfileOpen(false); onSettings(); }}><GearIcon aria-hidden="true" /><span>Pengaturan Profil</span></button>
          <button type="button" onClick={() => { setProfileOpen(false); onLogout(); }}>
            <ExitIcon aria-hidden="true" /><span>Keluar</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
import { API_BASE_URL } from '../../config/env';
