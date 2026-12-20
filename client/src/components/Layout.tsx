import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  MailWarning,
  KeyRound,
  MessageSquareWarning,
  Link2,
  Globe,
  ShieldCheck,
  Network,
  Radar,
  FileSearch,
  QrCode,
  Award,
  Lock,
  GraduationCap,
  Newspaper,
  FileText,
  History,
  Bell,
  Settings,
  ShieldAlert,
  Sun,
  Moon,
  Menu,
  X,
  LogOut,
  Download,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import { apiRequest } from '../lib/api';

interface NavGroup {
  title: string;
  items: Array<{ to: string; label: string; icon: React.ReactNode; adminOnly?: boolean }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Overview',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
      { to: '/score', label: 'Security Score', icon: <Award className="w-4 h-4" /> },
      { to: '/history', label: 'Scan History', icon: <History className="w-4 h-4" /> },
      { to: '/reports', label: 'PDF Reports', icon: <FileText className="w-4 h-4" /> },
    ],
  },
  {
    title: 'Core Security Tools',
    items: [
      { to: '/breach-checker', label: 'Breach Checker', icon: <MailWarning className="w-4 h-4" /> },
      { to: '/passwords', label: 'Password Lab', icon: <KeyRound className="w-4 h-4" /> },
      { to: '/phishing', label: 'Phishing Detector', icon: <MessageSquareWarning className="w-4 h-4" /> },
      { to: '/url-scanner', label: 'URL Scanner', icon: <Link2 className="w-4 h-4" /> },
      { to: '/qr-scanner', label: 'QR Safety', icon: <QrCode className="w-4 h-4" /> },
    ],
  },
  {
    title: 'Network & Files',
    items: [
      { to: '/website-scanner', label: 'Website Scanner', icon: <Globe className="w-4 h-4" /> },
      { to: '/ssl-checker', label: 'SSL Checker', icon: <ShieldCheck className="w-4 h-4" /> },
      { to: '/dns-checker', label: 'DNS Security', icon: <Network className="w-4 h-4" /> },
      { to: '/ip-checker', label: 'IP Reputation', icon: <Radar className="w-4 h-4" /> },
      { to: '/file-scanner', label: 'File Scanner', icon: <FileSearch className="w-4 h-4" /> },
    ],
  },
  {
    title: 'Learn & Intel',
    items: [
      { to: '/2fa-guide', label: '2FA Guide', icon: <Lock className="w-4 h-4" /> },
      { to: '/quiz', label: 'Awareness Quiz', icon: <GraduationCap className="w-4 h-4" /> },
      { to: '/news', label: 'Security News', icon: <Newspaper className="w-4 h-4" /> },
    ],
  },
  {
    title: 'Account',
    items: [
      { to: '/notifications', label: 'Notifications', icon: <Bell className="w-4 h-4" /> },
      { to: '/settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
      { to: '/admin', label: 'Admin Panel', icon: <ShieldAlert className="w-4 h-4" />, adminOnly: true },
    ],
  },
];

const MOBILE_BOTTOM_TABS = [
  { to: '/dashboard', label: 'Home', icon: <LayoutDashboard className="w-5 h-5" /> },
  { to: '/breach-checker', label: 'Breach', icon: <MailWarning className="w-5 h-5" /> },
  { to: '/passwords', label: 'Passwords', icon: <KeyRound className="w-5 h-5" /> },
  { to: '/url-scanner', label: 'URL', icon: <Link2 className="w-5 h-5" /> },
  { to: '/settings', label: 'More', icon: <Settings className="w-5 h-5" /> },
];

export function Layout() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [installPrompt, setInstallPrompt] = useState<any>(null);

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  useEffect(() => {
    if (!user) return;
    apiRequest<{ unreadCount: number }>('/notifications')
      .then((res) => setUnreadCount(res.unreadCount || 0))
      .catch(() => {});
  }, [user, location.pathname]);

  const handleInstall = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  const handleLogout = async () => {
    await logout();
    toast.success('Signed out of CYBERSHIELD.');
    navigate('/login');
  };

  const renderNavLinks = () => (
    <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-5">
      {NAV_GROUPS.map((group) => {
        const visibleItems = group.items.filter((i) => !i.adminOnly || user?.role === 'admin');
        if (!visibleItems.length) return null;
        return (
          <div key={group.title}>
            <div className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-500">
              {group.title}
            </div>
            <div className="space-y-0.5">
              {visibleItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition-all ${
                      isActive
                        ? 'bg-gradient-to-r from-cyan-500/20 to-blue-500/15 text-cyan-400 border border-cyan-500/30 shadow-sm'
                        : 'hover:bg-slate-500/10 border border-transparent opacity-80 hover:opacity-100'
                    }`
                  }
                >
                  <span className="flex items-center gap-2.5 truncate">
                    {item.icon}
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.to === '/notifications' && unreadCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500 text-slate-950">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 border-r z-30 no-print" style={{ background: 'var(--cs-surface)', borderColor: 'var(--cs-border)', backdropFilter: 'blur(16px)' }}>
        <div className="h-16 px-4 flex items-center border-b" style={{ borderColor: 'var(--cs-border)' }}>
          <NavLink to="/dashboard">
            <BrandLogo size="sm" subtitle="Defense Suite" />
          </NavLink>
        </div>
        {renderNavLinks()}
        <div className="p-3 border-t space-y-2" style={{ borderColor: 'var(--cs-border)' }}>
          <div className="flex items-center gap-2.5 px-2 py-1.5">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-cyan-500 to-purple-600 flex items-center justify-center text-white text-xs font-bold shrink-0">
              {user?.name?.charAt(0).toUpperCase() || 'U'}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold truncate">{user?.name}</div>
              <div className="text-[11px] text-slate-500 truncate">{user?.email}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-red-400 hover:bg-red-500/10 border border-transparent hover:border-red-500/25 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden no-print">
          <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm" onClick={() => setDrawerOpen(false)} />
          <aside
            className="fixed inset-y-0 left-0 w-72 max-w-[85vw] flex flex-col border-r shadow-2xl"
            style={{ background: 'var(--cs-bg-elevated)', borderColor: 'var(--cs-border)' }}
          >
            <div className="h-16 px-4 flex items-center justify-between border-b" style={{ borderColor: 'var(--cs-border)' }}>
              <BrandLogo size="sm" subtitle="Defense Suite" />
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-2 rounded-lg hover:bg-slate-500/15"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderNavLinks()}
            <div className="p-3 border-t" style={{ borderColor: 'var(--cs-border)' }}>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold text-red-400 bg-red-500/10 border border-red-500/25"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen min-w-0">
        {/* Top Bar */}
        <header
          className="sticky top-0 z-20 h-16 px-4 sm:px-6 flex items-center justify-between gap-3 border-b no-print"
          style={{ background: 'var(--cs-surface)', borderColor: 'var(--cs-border)', backdropFilter: 'blur(14px)' }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-xl hover:bg-slate-500/15 cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="lg:hidden">
              <BrandLogo size="sm" />
            </div>
            <div className="hidden lg:flex items-center gap-2 text-xs text-slate-400">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Protected Workspace</span>
              {user?.role === 'admin' && (
                <span className="ml-2 px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30 font-semibold text-[10px] uppercase">
                  Admin
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {installPrompt && (
              <button
                type="button"
                onClick={handleInstall}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 hover:bg-cyan-500/25 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Install App
              </button>
            )}
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-xl hover:bg-slate-500/15 transition-colors cursor-pointer"
              aria-label="Toggle theme"
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4 text-slate-600" />}
            </button>
            <NavLink
              to="/notifications"
              className="relative p-2 rounded-xl hover:bg-slate-500/15 transition-colors"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-cyan-400" />
              )}
            </NavLink>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 pb-24 lg:pb-8 max-w-7xl w-full mx-auto animate-fade-in">
          <Outlet />
        </main>

        {/* Mobile Bottom Navigation */}
        <nav
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t px-1 pt-1.5 pb-safe flex items-center justify-around no-print"
          style={{ background: 'var(--cs-bg-elevated)', borderColor: 'var(--cs-border)', backdropFilter: 'blur(16px)' }}
        >
          {MOBILE_BOTTOM_TABS.map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              className={({ isActive }) =>
                `flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-xl text-[10px] font-semibold transition-colors ${
                  isActive ? 'text-cyan-400' : 'text-slate-400'
                }`
              }
            >
              {tab.icon}
              <span>{tab.label}</span>
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  );
}
