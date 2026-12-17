import React, { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  GraduationCap,
  FileSpreadsheet,
  Printer,
  BookOpen,
  UserCog,
  ShieldCheck,
  LogOut,
  Menu,
  X,
  Sun,
  Moon,
  Clock,
  PanelLeftClose,
  PanelLeftOpen,
  KeyRound,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useToast } from '@/contexts/ToastContext';
import { api, ApiError } from '@/lib/api';
import { cn, formatSecondsMMSS } from '@/lib/utils';
import { UserRole } from '@/types';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Dasbor', to: '/', icon: LayoutDashboard, roles: ['operator', 'guru', 'kepsek'] },
  { label: 'Buku Induk Siswa', to: '/siswa', icon: GraduationCap, roles: ['operator', 'guru', 'kepsek'] },
  { label: 'Input Nilai', to: '/nilai', icon: BookOpen, roles: ['operator', 'guru'] },
  { label: 'Impor & Ekspor Excel', to: '/excel', icon: FileSpreadsheet, roles: ['operator'] },
  { label: 'Cetak Lembar Induk', to: '/cetak', icon: Printer, roles: ['operator', 'guru', 'kepsek'] },
  { label: 'Master Mapel', to: '/mapel', icon: Users, roles: ['operator'] },
  { label: 'Kelola Akun', to: '/users', icon: UserCog, roles: ['operator'] },
  { label: 'Audit Log', to: '/audit-logs', icon: ShieldCheck, roles: ['operator', 'kepsek'] },
];

const ROLE_LABELS: Record<UserRole, { label: string; badge: 'info' | 'success' | 'purple' }> = {
  operator: { label: 'Operator Sekolah', badge: 'info' },
  guru: { label: 'Guru Kelas / Mapel', badge: 'success' },
  kepsek: { label: 'Kepala Sekolah', badge: 'purple' },
};

export function AppLayout() {
  const { user, logout, idleSecondsLeft } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { toast } = useToast();
  const location = useLocation();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [pwdModalOpen, setPwdModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwdLoading, setPwdLoading] = useState(false);

  if (!user) return null;

  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(user.role));
  const currentNav = visibleNav.find((n) =>
    n.to === '/' ? location.pathname === '/' : location.pathname.startsWith(n.to)
  );

  const isIdleWarning = idleSecondsLeft <= 120;
  const isIdleDanger = idleSecondsLeft <= 60;

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdLoading(true);
    try {
      await api.post('/auth/change-password', {
        current_password: currentPassword,
        new_password: newPassword,
      });
      toast.success('Password Anda berhasil diperbarui.');
      setPwdModalOpen(false);
      setCurrentPassword('');
      setNewPassword('');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Gagal mengubah password.');
    } finally {
      setPwdLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950">
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="no-print fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar Fixed */}
      <aside
        className={cn(
          'no-print fixed inset-y-0 left-0 z-50 flex flex-col border-r border-slate-200/90 bg-white/95 backdrop-blur-md transition-all duration-200 ease-out dark:border-slate-800 dark:bg-slate-900/95',
          collapsed ? 'lg:w-20' : 'lg:w-64',
          mobileOpen ? 'w-64 translate-x-0 shadow-2xl' : '-translate-x-full lg:translate-x-0'
        )}
      >
        {/* Brand + Top Collapse Icon Button */}
        <div className="flex h-16 items-center justify-between border-b border-slate-100 px-3.5 dark:border-slate-800">
          <div className={cn('flex items-center gap-3 overflow-hidden', collapsed && 'lg:hidden')}>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-600 to-brand-700 text-white shadow-sm shadow-brand-600/25">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900 dark:text-white">E-Buku Induk</p>
              <p className="truncate text-[11px] font-medium text-brand-600 dark:text-brand-400">
                SDN Cijantung 01
              </p>
            </div>
          </div>

          {/* Desktop Top Collapse Button (Icon Only) */}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            title={collapsed ? 'Perluas Sidebar' : 'Kecilkan Sidebar'}
            className={cn(
              'hidden rounded-lg p-2 text-slate-500 transition-colors hover:bg-brand-50 hover:text-brand-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-brand-400 lg:inline-flex',
              collapsed && 'mx-auto'
            )}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-5 w-5" />
            ) : (
              <PanelLeftClose className="h-5 w-5" />
            )}
          </button>

          {/* Mobile Close Button */}
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 lg:hidden dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Nav Links */}
        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileOpen(false)}
                title={collapsed ? item.label : undefined}
                className={({ isActive }) =>
                  cn(
                    'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150',
                    collapsed && 'lg:justify-center lg:px-2',
                    isActive
                      ? 'bg-brand-50 text-brand-700 shadow-sm ring-1 ring-brand-200/80 dark:bg-brand-950/60 dark:text-brand-300 dark:ring-brand-800/60'
                      : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
                  )
                }
              >
                <Icon className="h-4.5 w-4.5 shrink-0 transition-transform duration-150 group-hover:scale-105" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>

        {/* User Footer */}
        <div className="border-t border-slate-100 p-3 dark:border-slate-800">
          <div
            className={cn(
              'flex items-center gap-2.5 rounded-xl border border-slate-200/70 bg-slate-50/80 p-2.5 dark:border-slate-800 dark:bg-slate-800/60',
              collapsed && 'lg:justify-center lg:p-2'
            )}
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white shadow-sm">
              {user.nama_lengkap.charAt(0).toUpperCase()}
            </div>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                  {user.nama_lengkap}
                </p>
                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {ROLE_LABELS[user.role].label}
                </p>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content (offset by fixed sidebar width on desktop) */}
      <div
        className={cn(
          'flex min-w-0 flex-1 flex-col transition-[padding] duration-200 ease-out print:pl-0',
          collapsed ? 'lg:pl-20' : 'lg:pl-64'
        )}
      >
        {/* Topbar */}
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200/80 bg-white/85 px-4 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/85 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-base font-bold text-slate-900 dark:text-white sm:text-lg">
                {currentNav?.label || 'E-Buku Induk Siswa'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Idle Timeout Countdown */}
            <div
              title="Sisa waktu sesi otomatis sebelum logout karena tidak ada aktivitas"
              className={cn(
                'hidden items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold sm:inline-flex',
                isIdleDanger
                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300'
                  : isIdleWarning
                    ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
              )}
            >
              <Clock className="h-3.5 w-3.5" />
              <span>{formatSecondsMMSS(idleSecondsLeft)}</span>
            </div>

            <Badge variant={ROLE_LABELS[user.role].badge} className="hidden md:inline-flex">
              {ROLE_LABELS[user.role].label}
            </Badge>

            <button
              type="button"
              onClick={toggleTheme}
              title={theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            >
              {theme === 'dark' ? <Sun className="h-4.5 w-4.5" /> : <Moon className="h-4.5 w-4.5" />}
            </button>

            <button
              type="button"
              onClick={() => setPwdModalOpen(true)}
              title="Ubah Password"
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            >
              <KeyRound className="h-4.5 w-4.5" />
            </button>

            <Button variant="outline" size="sm" onClick={() => logout(false)}>
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Keluar</span>
            </Button>
          </div>
        </header>

        {/* Page Body */}
        <main key={location.pathname} className="animate-fade-up flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>

      {/* Modal Ubah Password */}
      <Modal
        open={pwdModalOpen}
        onClose={() => setPwdModalOpen(false)}
        title="Ubah Password Akun"
        description={`Akun: ${user.username} (${user.nama_lengkap})`}
        size="sm"
      >
        <form onSubmit={handleChangePassword} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Password Saat Ini
            </label>
            <Input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Masukkan password saat ini"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Password Baru (minimal 6 karakter)
            </label>
            <Input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Masukkan password baru"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setPwdModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" loading={pwdLoading}>
              Simpan Password
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
