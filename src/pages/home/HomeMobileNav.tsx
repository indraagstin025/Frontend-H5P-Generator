import { BookmarkIcon, DashboardIcon, ExitIcon, FileTextIcon, GearIcon, PersonIcon, PlusIcon, ViewGridIcon } from '@radix-ui/react-icons';
import { FloatingShapes } from '../../components/UI/FloatingShapes';

interface HomeMobileNavProps {
  activeNav: 'dashboard' | 'materi' | 'template' | 'template-saya';
  itemCount: number;
  onOpenNewModal: () => void;
  onNavigateDashboard: () => void;
  onNavigateMateri: () => void;
  onNavigateTemplate: () => void;
  onNavigateMyTemplates: () => void;
  onNavigateAdmin?: () => void;
  onSettings: () => void;
  onLogout: () => void;
}

export function HomeMobileNav({
  activeNav,
  itemCount,
  onOpenNewModal,
  onNavigateDashboard,
  onNavigateMateri,
  onNavigateTemplate,
  onNavigateMyTemplates,
  onNavigateAdmin,
  onSettings,
  onLogout,
}: HomeMobileNavProps) {
  return (
    <nav className="db-mobile-nav floating-shapes-host" aria-label="Navigasi seluler">
      <FloatingShapes />
      <button
        type="button"
        className={`db-nav-btn ${activeNav === 'dashboard' ? 'active' : ''}`}
        aria-current={activeNav === 'dashboard' ? 'page' : undefined}
        onClick={onNavigateDashboard}
      >
        <DashboardIcon />
        <span>Dashboard</span>
      </button>
      <button
        type="button"
        className={`db-nav-btn ${activeNav === 'materi' ? 'active' : ''}`}
        aria-current={activeNav === 'materi' ? 'page' : undefined}
        onClick={onNavigateMateri}
      >
        <FileTextIcon />
        <span>Materi Saya ({itemCount})</span>
      </button>
      <button type="button" className={`db-nav-btn ${activeNav === 'template' ? 'active' : ''}`} aria-current={activeNav === 'template' ? 'page' : undefined} onClick={onNavigateTemplate}><ViewGridIcon /><span>Template</span></button>
      <button type="button" className={`db-nav-btn ${activeNav === 'template-saya' ? 'active' : ''}`} aria-current={activeNav === 'template-saya' ? 'page' : undefined} onClick={onNavigateMyTemplates}><BookmarkIcon /><span>Template Saya</span></button>
      <button type="button" className="db-nav-btn" onClick={onOpenNewModal}>
        <PlusIcon />
        <span>Buat materi</span>
      </button>
      {onNavigateAdmin && (
        <button type="button" className="db-nav-btn" onClick={onNavigateAdmin}>
          <PersonIcon />
          <span>Admin</span>
        </button>
      )}
      <button type="button" className="db-nav-btn" onClick={onSettings}><GearIcon /><span>Pengaturan Profil</span></button>
      <button type="button" className="db-nav-btn" onClick={onLogout}><ExitIcon /><span>Keluar</span></button>
    </nav>
  );
}
