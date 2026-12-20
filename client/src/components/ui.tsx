import React from 'react';
import { Loader2, ShieldAlert, CheckCircle2, AlertTriangle, Info, HelpCircle } from 'lucide-react';
import type { RiskLevel, ScanStatus } from '../types';

export function GlassCard({
  children,
  className = '',
  interactive = false,
}: {
  children: React.ReactNode;
  className?: string;
  interactive?: boolean;
}) {
  return (
    <div
      className={`glass-card rounded-2xl p-5 ${interactive ? 'glass-card-interactive' : ''} ${className}`}
    >
      {children}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  icon,
  actions,
}: {
  title: string;
  description: string;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
      <div className="flex items-start gap-3">
        {icon && (
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-cyan-500/20 via-blue-500/20 to-purple-500/20 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shrink-0">
            {icon}
          </div>
        )}
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">{title}</h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--cs-text-muted)' }}>
            {description}
          </p>
        </div>
      </div>
      {actions && <div className="flex items-center gap-2 shrink-0 flex-wrap">{actions}</div>}
    </div>
  );
}

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  className = '',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
}) {
  const sizes = {
    sm: 'px-3 py-1.5 text-xs rounded-lg',
    md: 'px-4 py-2.5 text-sm rounded-xl',
    lg: 'px-6 py-3 text-sm rounded-xl',
  };
  const variants = {
    primary:
      'bg-gradient-to-r from-cyan-500 via-blue-500 to-purple-600 text-white hover:opacity-95 shadow-lg shadow-blue-500/20',
    secondary:
      'border border-slate-500/30 bg-slate-500/10 hover:bg-slate-500/20 text-current',
    danger:
      'bg-red-500/15 border border-red-500/40 text-red-400 hover:bg-red-500/25',
    ghost: 'hover:bg-slate-500/10 text-current',
  };

  return (
    <button
      {...props}
      disabled={props.disabled || loading}
      className={`inline-flex items-center justify-center gap-2 font-semibold transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${sizes[size]} ${variants[variant]} ${className}`}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin" />}
      {children}
    </button>
  );
}

export function Input({
  className = '',
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none transition-colors bg-slate-500/5 border-slate-500/25 focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 placeholder:text-slate-500 ${className}`}
    />
  );
}

export function Textarea({
  className = '',
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={`w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none transition-colors bg-slate-500/5 border-slate-500/25 focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 placeholder:text-slate-500 ${className}`}
    />
  );
}

export function StatCard({
  label,
  value,
  sublabel,
  icon,
  accent = 'cyan',
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  icon: React.ReactNode;
  accent?: 'cyan' | 'blue' | 'purple' | 'emerald' | 'amber' | 'red';
}) {
  const accentMap = {
    cyan: 'text-cyan-400 bg-cyan-500/15 border-cyan-500/30',
    blue: 'text-blue-400 bg-blue-500/15 border-blue-500/30',
    purple: 'text-purple-400 bg-purple-500/15 border-purple-500/30',
    emerald: 'text-emerald-400 bg-emerald-500/15 border-emerald-500/30',
    amber: 'text-amber-400 bg-amber-500/15 border-amber-500/30',
    red: 'text-red-400 bg-red-500/15 border-red-500/30',
  };
  return (
    <GlassCard interactive className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="text-xs font-medium uppercase tracking-wider" style={{ color: 'var(--cs-text-subtle)' }}>
          {label}
        </div>
        <div className="text-2xl sm:text-3xl font-bold mt-1.5 tracking-tight">{value}</div>
        {sublabel && (
          <div className="text-xs mt-1 truncate" style={{ color: 'var(--cs-text-muted)' }}>
            {sublabel}
          </div>
        )}
      </div>
      <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${accentMap[accent]}`}>
        {icon}
      </div>
    </GlassCard>
  );
}

export function StatusBadge({ status }: { status: ScanStatus | string }) {
  const map: Record<string, { label: string; cls: string }> = {
    safe: { label: 'SAFE', cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' },
    warning: { label: 'WARNING', cls: 'bg-amber-500/15 text-amber-400 border-amber-500/30' },
    danger: { label: 'ALERT', cls: 'bg-red-500/15 text-red-400 border-red-500/30' },
    unavailable: { label: 'UNAVAILABLE', cls: 'bg-slate-500/20 text-slate-400 border-slate-500/30' },
    info: { label: 'INFO', cls: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30' },
  };
  const item = map[status] || map.info;
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold tracking-wide ${item.cls}`}>
      {item.label}
    </span>
  );
}

export function RiskBadge({ level }: { level: RiskLevel }) {
  const map: Record<RiskLevel, string> = {
    low: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    medium: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    high: 'bg-orange-500/15 text-orange-400 border-orange-500/30',
    critical: 'bg-red-500/15 text-red-400 border-red-500/30',
    unknown: 'bg-slate-500/20 text-slate-400 border-slate-500/30',
  };
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase ${map[level]}`}>
      {level}
    </span>
  );
}

export function Banner({
  tone = 'info',
  title,
  children,
  className = '',
}: {
  tone?: 'info' | 'warning' | 'danger' | 'success' | 'neutral';
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const tones = {
    info: { cls: 'border-cyan-500/30 bg-cyan-500/10 text-cyan-300', Icon: Info },
    warning: { cls: 'border-amber-500/35 bg-amber-500/10 text-amber-300', Icon: AlertTriangle },
    danger: { cls: 'border-red-500/35 bg-red-500/10 text-red-300', Icon: ShieldAlert },
    success: { cls: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300', Icon: CheckCircle2 },
    neutral: { cls: 'border-slate-500/30 bg-slate-500/10 text-slate-300', Icon: HelpCircle },
  };
  const { cls, Icon } = tones[tone];
  return (
    <div className={`flex items-start gap-3 rounded-xl border p-3.5 text-sm ${cls} ${className}`}>
      <Icon className="w-4 h-4 mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">
        {title && <div className="font-semibold mb-0.5">{title}</div>}
        <div className="opacity-90 leading-relaxed">{children}</div>
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-4">
      <div className="w-14 h-14 rounded-2xl bg-cyan-500/10 border border-cyan-500/25 flex items-center justify-center text-cyan-400 mb-3">
        {icon}
      </div>
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="text-sm max-w-md mt-1 mb-4" style={{ color: 'var(--cs-text-muted)' }}>
        {description}
      </p>
      {action}
    </div>
  );
}

export function LoadingScreen({ message = 'Loading CYBERSHIELD...' }: { message?: string }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-3 p-6">
      <Loader2 className="w-9 h-9 text-cyan-400 animate-spin" />
      <p className="text-sm font-medium" style={{ color: 'var(--cs-text-muted)' }}>
        {message}
      </p>
    </div>
  );
}
