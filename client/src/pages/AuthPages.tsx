import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Mail, Lock, User as UserIcon, ArrowRight, CheckCircle2, AlertCircle } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { Banner, Button, GlassCard, Input } from '../components/ui';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { apiRequest, API_BASE } from '../lib/api';

function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md">
        <div className="flex justify-center mb-6">
          <Link to="/">
            <BrandLogo size="lg" subtitle="Defense Platform" />
          </Link>
        </div>
        <GlassCard className="p-6 sm:p-8">
          <h1 className="text-xl font-bold tracking-tight">{title}</h1>
          <p className="text-sm mt-1 mb-6" style={{ color: 'var(--cs-text-muted)' }}>{subtitle}</p>
          {children}
        </GlassCard>
      </div>
    </div>
  );
}

export function LoginPage() {
  const { login, googleOAuthEnabled } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const oauthError = params.get('error');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(email, password);
      toast.success('Welcome back to CYBERSHIELD.');
      navigate('/dashboard');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Sign in to your account" subtitle="Access your live security dashboard and threat scanners.">
      {oauthError && (
        <Banner tone="danger" className="mb-4">
          Google Sign-In could not be completed ({oauthError.replace(/_/g, ' ')}).
        </Banner>
      )}
      {error && <Banner tone="danger" className="mb-4">{error}</Banner>}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="text-xs font-medium block mb-1.5">Email Address</label>
          <div className="relative">
            <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
            <Input
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="pl-10"
            />
          </div>
        </div>
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-medium">Password</label>
            <Link to="/forgot-password" className="text-xs text-cyan-400 hover:underline">Forgot password?</Link>
          </div>
          <div className="relative">
            <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
            <Input
              type="password"
              required
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="pl-10"
            />
          </div>
        </div>
        <Button type="submit" loading={busy} className="w-full">
          Sign In <ArrowRight className="w-4 h-4" />
        </Button>
      </form>

      <div className="my-5 flex items-center gap-3 text-xs text-slate-500">
        <div className="flex-1 h-px bg-slate-500/20" />
        <span>OR</span>
        <div className="flex-1 h-px bg-slate-500/20" />
      </div>

      {googleOAuthEnabled ? (
        <a href={`${API_BASE}/auth/google`} className="block">
          <Button type="button" variant="secondary" className="w-full">
            Continue with Google
          </Button>
        </a>
      ) : (
        <Button
          type="button"
          variant="secondary"
          className="w-full opacity-60"
          onClick={() => toast.info('Google OAuth is not configured on this server (set GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET).')}
        >
          Google Sign-In (Not Configured)
        </Button>
      )}

      <p className="text-xs text-center mt-5" style={{ color: 'var(--cs-text-muted)' }}>
        Don&apos;t have an account?{' '}
        <Link to="/register" className="text-cyan-400 font-semibold hover:underline">Create account</Link>
      </p>
    </AuthShell>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await register(name, email, password);
      toast.success('Account created! Welcome to CYBERSHIELD.');
      if (res.devNote) toast.info(res.devNote);
      navigate('/dashboard');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Create your CYBERSHIELD account" subtitle="Passwords are hashed securely with bcrypt; never stored in plaintext.">
      {error && <Banner tone="danger" className="mb-4">{error}</Banner>}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="text-xs font-medium block mb-1.5">Full Name</label>
          <div className="relative">
            <UserIcon className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
            <Input
              required
              minLength={2}
              placeholder="Alex Mercer"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="pl-10"
            />
          </div>
        </div>
        <div>
          <label className="text-xs font-medium block mb-1.5">Email Address</label>
          <div className="relative">
            <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
            <Input
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="pl-10"
            />
          </div>
        </div>
        <div>
          <label className="text-xs font-medium block mb-1.5">Password (8+ chars, letter &amp; number)</label>
          <div className="relative">
            <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
            <Input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              placeholder="Create a strong password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="pl-10"
            />
          </div>
        </div>
        <div>
          <label className="text-xs font-medium block mb-1.5">Confirm Password</label>
          <div className="relative">
            <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
            <Input
              type="password"
              required
              autoComplete="new-password"
              placeholder="Repeat password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className="pl-10"
            />
          </div>
        </div>
        <Button type="submit" loading={busy} className="w-full">
          Create Account <ArrowRight className="w-4 h-4" />
        </Button>
      </form>
      <p className="text-xs text-center mt-5" style={{ color: 'var(--cs-text-muted)' }}>
        Already have an account?{' '}
        <Link to="/login" className="text-cyan-400 font-semibold hover:underline">Sign in</Link>
      </p>
    </AuthShell>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ message: string; smtpConfigured: boolean } | null>(null);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await apiRequest<{ message: string; smtpConfigured: boolean }>('/auth/forgot-password', {
        method: 'POST',
        body: { email },
      });
      setResult(res);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Reset your password" subtitle="Enter your email address to request a secure one-hour reset link.">
      {error && <Banner tone="danger" className="mb-4">{error}</Banner>}
      {result && (
        <Banner tone={result.smtpConfigured ? 'success' : 'warning'} className="mb-4">
          {result.message}
        </Banner>
      )}
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input type="email" required placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Button type="submit" loading={busy} className="w-full">Request Reset Link</Button>
      </form>
      <p className="text-xs text-center mt-5">
        <Link to="/login" className="text-cyan-400 hover:underline">Back to Sign In</Link>
      </p>
    </AuthShell>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const token = params.get('token') || '';
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      await apiRequest('/auth/reset-password', { method: 'POST', body: { token, newPassword } });
      toast.success('Password updated! Please sign in.');
      navigate('/login');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Choose a new password" subtitle="Use at least 8 characters with letters and numbers.">
      {!token && <Banner tone="danger" className="mb-4">Missing reset token in URL.</Banner>}
      {error && <Banner tone="danger" className="mb-4">{error}</Banner>}
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input type="password" required minLength={8} placeholder="New password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
        <Input type="password" required placeholder="Confirm new password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        <Button type="submit" loading={busy} disabled={!token} className="w-full">Update Password</Button>
      </form>
    </AuthShell>
  );
}

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const { refreshUser } = useAuth();
  const token = params.get('token') || '';
  const [state, setState] = useState<'loading' | 'ok' | 'err'>('loading');
  const [message, setMessage] = useState('Verifying your email address...');

  useEffect(() => {
    if (!token) {
      setState('err');
      setMessage('Verification token is missing.');
      return;
    }
    apiRequest<{ message: string }>('/auth/verify-email', { method: 'POST', body: { token } })
      .then((res) => {
        setState('ok');
        setMessage(res.message);
        refreshUser();
      })
      .catch((err) => {
        setState('err');
        setMessage((err as Error).message);
      });
  }, [token, refreshUser]);

  return (
    <AuthShell title="Email Verification" subtitle="Confirming ownership of your email address.">
      <div className="flex flex-col items-center text-center py-4 gap-3">
        {state === 'ok' ? (
          <CheckCircle2 className="w-12 h-12 text-emerald-400" />
        ) : state === 'err' ? (
          <AlertCircle className="w-12 h-12 text-red-400" />
        ) : null}
        <p className="text-sm">{message}</p>
        <Link to="/dashboard">
          <Button variant="secondary" size="sm">Go to Dashboard</Button>
        </Link>
      </div>
    </AuthShell>
  );
}
