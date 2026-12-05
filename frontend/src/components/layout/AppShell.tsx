import React, { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertOctagon,
  BarChart3,
  ChevronsUpDown,
  ClipboardPlus,
  FileText,
  FolderHeart,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  Stethoscope,
  UserCog,
  X,
} from 'lucide-react';
import { alertsApi } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { LanguageTabs, useLanguage } from '../../context/LanguageContext';

const NAV_ITEMS = [
  { to: '/', labelKey: 'nav_dashboard', icon: LayoutDashboard },
  { to: '/register', labelKey: 'nav_register', icon: ClipboardPlus },
  { to: '/triage', labelKey: 'nav_triage', icon: Stethoscope },
  { to: '/queue', labelKey: 'nav_queue', icon: ListOrdered },
  { to: '/records', labelKey: 'nav_records', icon: FolderHeart },
  { to: '/analytics', labelKey: 'nav_analytics', icon: BarChart3 },
  { to: '/alerts', labelKey: 'nav_alerts', icon: AlertOctagon, showAlertCount: true },
  { to: '/rules', labelKey: 'nav_rules', icon: ShieldCheck },
  { to: '/settings', labelKey: 'nav_settings', icon: Settings },
  { to: '/audit-logs', labelKey: 'nav_audit', icon: FileText },
];

function getInitials(name?: string): string {
  if (!name) return 'OP';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

interface AccountMenuDropdownProps {
  variant: 'sidebar' | 'header';
  userName?: string;
  userRole?: string;
  username?: string;
  activeAlertsCount: number;
  t: (key: string) => string;
  onNavigate: (path: string) => void;
  onLogout: () => void;
}

const AccountMenuDropdown: React.FC<AccountMenuDropdownProps> = ({
  variant,
  userName,
  userRole,
  username,
  activeAlertsCount,
  t,
  onNavigate,
  onLogout,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  const isSidebar = variant === 'sidebar';
  const menuPositionClass = isSidebar
    ? 'bottom-full left-2.5 right-2.5 mb-2'
    : 'right-0 top-full mt-2 w-60';

  return (
    <div ref={containerRef} className={isSidebar ? 'relative shrink-0 border-t border-slate-200 bg-white p-2.5' : 'relative shrink-0'}>
      {open && (
        <div
          role="menu"
          aria-label={t('menu_account_options')}
          className={`absolute ${menuPositionClass} z-50 max-h-[calc(100dvh-5rem)] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg ring-1 ring-slate-900/5`}
        >
          <div className="border-b border-slate-100 bg-slate-50/80 px-3.5 py-2.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              {t('menu_account_options')}
            </div>
            <div className="mt-0.5 truncate text-xs font-semibold text-slate-900">{userName}</div>
            <div className="text-[11px] text-slate-500">
              <span className="capitalize font-medium text-[#0B5E57]">{userRole}</span> · @{username}
            </div>
          </div>

          <div className="space-y-0.5 p-1.5">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onNavigate('/settings');
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
            >
              <Settings className="h-3.5 w-3.5 text-slate-500" />
              <span>{t('menu_settings')}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onNavigate('/audit-logs');
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
            >
              <FileText className="h-3.5 w-3.5 text-slate-500" />
              <span>{t('menu_audit')}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onNavigate('/alerts');
              }}
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
            >
              <span className="flex items-center gap-2.5">
                <AlertOctagon className="h-3.5 w-3.5 text-slate-500" />
                <span>{t('menu_alerts')}</span>
              </span>
              {activeAlertsCount > 0 && (
                <span className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                  {activeAlertsCount}
                </span>
              )}
            </button>

            <div className="my-1 border-t border-slate-100" />

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onLogout();
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
            >
              <UserCog className="h-3.5 w-3.5 text-slate-500" />
              <span>{t('menu_switch_account')}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onLogout();
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-red-600 transition hover:bg-red-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{t('menu_logout')}</span>
            </button>
          </div>
        </div>
      )}

      {isSidebar ? (
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-haspopup="menu"
          className={`flex w-full items-center justify-between gap-2.5 rounded-lg p-2 text-left transition ${
            open ? 'bg-slate-100 ring-1 ring-slate-200' : 'hover:bg-slate-50'
          }`}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0B5E57]/10 text-xs font-bold text-[#0B5E57]">
              {getInitials(userName)}
            </div>
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-slate-900">{userName}</div>
              <div className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
                <span className="capitalize font-medium text-slate-600">{userRole}</span>
                <span>·</span>
                <span className="truncate">@{username}</span>
              </div>
            </div>
          </div>
          <ChevronsUpDown className="h-4 w-4 shrink-0 text-slate-400" />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-haspopup="menu"
          title={t('menu_account_options')}
          className={`inline-flex items-center gap-2 rounded-lg border px-2 py-1 text-left transition ${
            open
              ? 'border-[#0B5E57]/40 bg-slate-100'
              : 'border-slate-200 bg-white hover:bg-slate-50'
          }`}
        >
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0B5E57]/10 text-[11px] font-bold text-[#0B5E57]">
            {getInitials(userName)}
          </span>
          <span className="hidden max-w-28 truncate text-xs font-semibold text-slate-800 md:inline">
            {userName}
          </span>
          <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        </button>
      )}
    </div>
  );
};

export const AppShell: React.FC = () => {
  const { user, logout } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeAlertsCount, setActiveAlertsCount] = useState(0);

  useEffect(() => {
    let mounted = true;
    const loadStatus = async () => {
      try {
        const alerts = await alertsApi.list();
        if (!mounted) return;
        const openCount = alerts.filter((a) => a.status !== 'RESOLVED').length;
        setActiveAlertsCount(openCount);
      } catch {
        // ignore transient polling errors
      }
    };
    loadStatus();
    const timer = window.setInterval(loadStatus, 15000);
    return () => {
      mounted = false;
      window.clearInterval(timer);
    };
  }, []);

  const handleLogout = () => {
    setSidebarOpen(false);
    logout();
    navigate('/login');
  };

  const navigateFromAccountMenu = (path: string) => {
    setSidebarOpen(false);
    navigate(path);
  };

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Enterprise Clean White & Clinical Teal Sidebar (pinned to viewport height so bottom Account tab never scrolls off) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex h-dvh w-64 shrink-0 flex-col border-r border-slate-200 bg-white text-slate-800 transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200 px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0B5E57] text-white">
              <Activity className="h-4.5 w-4.5" />
            </div>
            <div>
              <div className="text-sm font-semibold tracking-tight text-slate-900">{t('app_title')}</div>
              <div className="text-[11px] font-medium text-slate-500">{t('app_subtitle')}</div>
            </div>
          </div>
          <button
            type="button"
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 lg:hidden"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#0B5E57] font-semibold text-white shadow-xs'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className="flex items-center gap-3">
                      <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-500'}`} />
                      <span>{t(item.labelKey)}</span>
                    </span>
                    {item.showAlertCount && activeAlertsCount > 0 && (
                      <span className="inline-flex min-w-5 items-center justify-center rounded bg-red-600 px-1.5 py-0.5 text-[11px] font-bold text-white tabular-nums">
                        {activeAlertsCount}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>

        {/* Pinned Bottom User Profile Tab & Action Menu */}
        <AccountMenuDropdown
          variant="sidebar"
          userName={user?.full_name}
          userRole={user?.role}
          username={user?.username}
          activeAlertsCount={activeAlertsCount}
          t={t}
          onNavigate={navigateFromAccountMenu}
          onLogout={handleLogout}
        />
      </aside>

      {/* Main Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Clinical Header & Transparency Strip */}
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
          <div className="flex min-h-14 flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-6 sm:py-0">
            <div className="flex items-center gap-2 sm:gap-3">
              <button
                type="button"
                className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
                onClick={() => setSidebarOpen(true)}
              >
                <Menu className="h-5 w-5" />
              </button>
              <LanguageTabs />
            </div>

            <div className="flex items-center gap-2 sm:gap-2.5">
              {activeAlertsCount > 0 && (
                <button
                  type="button"
                  onClick={() => navigate('/alerts')}
                  className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-100"
                >
                  <AlertOctagon className="h-3.5 w-3.5 text-red-600" />
                  <span className="tabular-nums">{activeAlertsCount}</span>
                  <span className="hidden sm:inline">{t('open_alerts')}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate('/register')}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#0B5E57] px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#094c46] sm:px-3"
              >
                <ClipboardPlus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t('btn_register_patient')}</span>
              </button>
              <AccountMenuDropdown
                variant="header"
                userName={user?.full_name}
                userRole={user?.role}
                username={user?.username}
                activeAlertsCount={activeAlertsCount}
                t={t}
                onNavigate={navigateFromAccountMenu}
                onLogout={handleLogout}
              />
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
