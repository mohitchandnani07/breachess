import React, { useState } from 'react';
import { Settings, Download, Trash2, Lock, Sun, Moon, MailCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { apiRequest, getApiDownloadUrl } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import { Banner, Button, GlassCard, Input, PageHeader } from '../components/ui';
import type { User } from '../types';

export function SettingsPage() {
  const { user, setUser, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const toast = useToast();
  const navigate = useNavigate();

  const [name, setName] = useState(user?.name || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPw, setChangingPw] = useState(false);

  const [resendingVerify, setResendingVerify] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (!user) return null;

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await apiRequest<{ user: User }>('/auth/profile', {
        method: 'PATCH',
        body: { name },
      });
      setUser(res.user);
      toast.success('Profile updated.');
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSavingProfile(false);
    }
  };

  const togglePref = async (key: keyof User['preferences'], value: boolean) => {
    try {
      const res = await apiRequest<{ user: User }>('/auth/profile', {
        method: 'PATCH',
        body: { preferences: { [key]: value } },
      });
      setUser(res.user);
      toast.success('Preference saved.');
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error('New passwords do not match.');
      return;
    }
    setChangingPw(true);
    try {
      await apiRequest('/auth/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword },
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Password changed successfully.');
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setChangingPw(false);
    }
  };

  const handleResendVerify = async () => {
    setResendingVerify(true);
    try {
      const res = await apiRequest<{ message: string; emailSent: boolean }>('/auth/resend-verification', {
        method: 'POST',
      });
      if (res.emailSent) toast.success(res.message);
      else toast.info(res.message);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setResendingVerify(false);
    }
  };

  const handleExport = () => {
    window.location.href = getApiDownloadUrl('/auth/export-data');
    toast.success('Exporting your personal data JSON...');
  };

  const handleDeleteAccount = async () => {
    const typed = window.prompt('Type DELETE to permanently remove your CYBERSHIELD account and all personal scan data:');
    if (typed !== 'DELETE') return;
    setDeleting(true);
    try {
      await apiRequest('/auth/account', { method: 'DELETE' });
      await logout();
      toast.success('Your account has been permanently deleted.');
      navigate('/');
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Settings & Profile"
        description="Manage account details, theme, privacy, notifications, password, and data export."
        icon={<Settings className="w-5 h-5" />}
      />

      <div className="grid lg:grid-cols-2 gap-5">
        {/* Profile Settings */}
        <GlassCard className="space-y-4">
          <h2 className="text-sm font-bold">Profile Information</h2>
          <form onSubmit={saveProfile} className="space-y-3">
            <div>
              <label className="text-xs font-semibold block mb-1">Full Name</label>
              <Input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Email Address</label>
              <Input value={user.email} disabled className="opacity-70" />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className={`text-xs font-semibold ${user.emailVerified ? 'text-emerald-400' : 'text-amber-400'}`}>
                {user.emailVerified ? '✓ Email verified' : '• Email verification pending'}
              </span>
              {!user.emailVerified && (
                <Button type="button" variant="secondary" size="sm" loading={resendingVerify} onClick={handleResendVerify}>
                  <MailCheck className="w-3.5 h-3.5" /> Resend Link
                </Button>
              )}
            </div>
            <Button type="submit" loading={savingProfile} size="sm">Save Profile</Button>
          </form>
        </GlassCard>

        {/* Theme & Preferences */}
        <GlassCard className="space-y-4">
          <h2 className="text-sm font-bold">Appearance &amp; Preferences</h2>
          <div className="flex gap-2">
            <Button
              variant={theme === 'dark' ? 'primary' : 'secondary'}
              size="sm"
              className="flex-1"
              onClick={() => setTheme('dark')}
            >
              <Moon className="w-4 h-4" /> Dark Theme
            </Button>
            <Button
              variant={theme === 'light' ? 'primary' : 'secondary'}
              size="sm"
              className="flex-1"
              onClick={() => setTheme('light')}
            >
              <Sun className="w-4 h-4" /> Light Theme
            </Button>
          </div>
          <div className="space-y-3 pt-2 border-t border-slate-500/15 text-xs">
            {(
              [
                ['emailAlerts', 'Email security alerts (when SMTP configured)'],
                ['scanCompletionAlerts', 'In-app scan alert notifications'],
                ['securityDigest', 'Security tips & digest preference'],
                ['saveScanHistory', 'Save scan results to personal history'],
              ] as Array<[keyof User['preferences'], string]>
            ).map(([key, label]) => (
              <label key={key} className="flex items-center justify-between gap-3 cursor-pointer">
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(user.preferences[key])}
                  onChange={(e) => togglePref(key, e.target.checked)}
                  className="w-4 h-4 accent-cyan-400"
                />
              </label>
            ))}
          </div>
        </GlassCard>

        {/* Change Password */}
        <GlassCard className="space-y-4">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <Lock className="w-4 h-4 text-cyan-400" /> Change Password
          </h2>
          {!user.hasPassword ? (
            <Banner tone="info">This account uses Google Sign-In and does not have a local password.</Banner>
          ) : (
            <form onSubmit={handlePasswordChange} className="space-y-3">
              <Input type="password" required placeholder="Current password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
              <Input type="password" required minLength={8} placeholder="New password (8+ chars, letter & number)" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
              <Input type="password" required placeholder="Confirm new password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
              <Button type="submit" loading={changingPw} size="sm">Update Password</Button>
            </form>
          )}
        </GlassCard>

        {/* Privacy, Export & Delete */}
        <GlassCard className="space-y-4">
          <h2 className="text-sm font-bold">Data Privacy &amp; Danger Zone</h2>
          <p className="text-xs" style={{ color: 'var(--cs-text-muted)' }}>
            Export a JSON copy of your profile, scan history, notifications, and quiz attempts at any time.
          </p>
          <Button variant="secondary" size="sm" onClick={handleExport}>
            <Download className="w-4 h-4" /> Export Personal Data (JSON)
          </Button>
          <div className="border-t border-red-500/20 pt-4 space-y-2">
            <div className="text-xs font-bold text-red-400 uppercase">Delete Account</div>
            <p className="text-xs text-slate-400">
              Permanently deletes your account, scan history, notifications, and quiz records. This action cannot be undone.
            </p>
            <Button variant="danger" size="sm" loading={deleting} onClick={handleDeleteAccount}>
              <Trash2 className="w-4 h-4" /> Permanently Delete Account
            </Button>
          </div>
        </GlassCard>
      </div>
    </div>
  );
}
