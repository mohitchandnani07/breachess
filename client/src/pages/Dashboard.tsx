import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  MailWarning,
  AlertTriangle,
  Link2,
  Activity,
  KeyRound,
  ArrowRight,
  RefreshCw,
  FileText,
  CheckCircle2,
  Circle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { apiRequest } from '../lib/api';
import type { DashboardResponse } from '../types';
import {
  Banner,
  Button,
  EmptyState,
  GlassCard,
  PageHeader,
  RiskBadge,
  StatCard,
  StatusBadge,
} from '../components/ui';
import { useAuth } from '../contexts/AuthContext';

export function Dashboard() {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<DashboardResponse>('/dashboard');
      setData(res);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="h-14 rounded-2xl bg-slate-500/10 animate-pulse" />
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-slate-500/10 animate-pulse" />
          ))}
        </div>
        <div className="h-72 rounded-2xl bg-slate-500/10 animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
      <Banner tone="danger" title="Could not load dashboard">
        {error}
        <div className="mt-3">
          <Button size="sm" variant="secondary" onClick={load}>Retry</Button>
        </div>
      </Banner>
    );
  }

  if (!data) return null;

  const { stats, scoreBreakdown, charts, recentScans, alerts, integrations } = data;
  const pwdLabel = stats.passwordAudit?.strengthCategory
    ? `${stats.passwordAudit.strengthCategory.toUpperCase()} (${stats.passwordAudit.score ?? 0})`
    : 'Not audited';

  return (
    <div>
      <PageHeader
        title={`Welcome, ${user?.name?.split(' ')[0] || 'Defender'}`}
        description="Live overview computed from your real scans, audits, and security practices."
        icon={<ShieldCheck className="w-5 h-5" />}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={load} loading={loading}>
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </Button>
            <Link to="/reports">
              <Button size="sm">
                <FileText className="w-3.5 h-3.5" /> PDF Report
              </Button>
            </Link>
          </>
        }
      />

      {(!integrations.hibp || !integrations.virustotal) && (
        <Banner tone="warning" title="Optional Threat-Intel API Keys Not Set" className="mb-5">
          {!integrations.hibp && 'HIBP_API_KEY missing (breach checks report UNAVAILABLE instead of SAFE). '}
          {!integrations.virustotal && 'VIRUSTOTAL_API_KEY missing (URL/file scans use local heuristics & SHA-256). '}
          Configure keys in <code className="text-xs px-1 py-0.5 rounded bg-slate-900/40">server/.env</code> to enable full lookups.
        </Banner>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <StatCard
          label="Security Score"
          value={`${stats.overallScore}/100`}
          sublabel={`${stats.riskCategory} · ${stats.coveragePercent}% coverage`}
          icon={<ShieldCheck className="w-5 h-5" />}
          accent={stats.overallScore >= 75 ? 'emerald' : stats.overallScore >= 40 ? 'amber' : 'cyan'}
        />
        <StatCard
          label="Emails Checked"
          value={stats.emailsChecked}
          sublabel={`${stats.breachesDetected} breach alert(s)`}
          icon={<MailWarning className="w-5 h-5" />}
          accent={stats.breachesDetected > 0 ? 'red' : 'blue'}
        />
        <StatCard
          label="URLs Scanned"
          value={stats.urlsScanned}
          sublabel={`${stats.totalChecks} total security check(s)`}
          icon={<Link2 className="w-5 h-5" />}
          accent="purple"
        />
        <StatCard
          label="Password Hygiene"
          value={stats.passwordAudit?.score !== null ? `${stats.passwordAudit.score}%` : '—'}
          sublabel={pwdLabel}
          icon={<KeyRound className="w-5 h-5" />}
          accent="cyan"
        />
      </div>

      {/* Charts Row */}
      <div className="grid lg:grid-cols-3 gap-4 mb-6">
        <GlassCard className="lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold">14-Day Scan Activity</h2>
              <p className="text-xs" style={{ color: 'var(--cs-text-subtle)' }}>Real scans and alerts recorded on your account</p>
            </div>
            <Activity className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.activityTrend}>
                <defs>
                  <linearGradient id="csTotal" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#22d3ee" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="csAlerts" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#ef4444" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="date" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: '1px solid rgba(56,189,248,0.3)',
                    borderRadius: '10px',
                    color: '#e2e8f0',
                    fontSize: '12px',
                  }}
                />
                <Area type="monotone" dataKey="total" name="Total Scans" stroke="#22d3ee" strokeWidth={2} fill="url(#csTotal)" />
                <Area type="monotone" dataKey="alerts" name="Warnings/Alerts" stroke="#ef4444" strokeWidth={2} fill="url(#csAlerts)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>

        <GlassCard>
          <h2 className="text-sm font-bold mb-1">Result Distribution</h2>
          <p className="text-xs mb-3" style={{ color: 'var(--cs-text-subtle)' }}>Breakdown by scan verdict</p>
          {charts.statusDistribution.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-xs text-slate-400 text-center px-4">
              Run your first scan to populate verdict analytics.
            </div>
          ) : (
            <>
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={charts.statusDistribution} dataKey="value" nameKey="name" innerRadius={42} outerRadius={68} paddingAngle={3}>
                      {charts.statusDistribution.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ backgroundColor: '#0f172a', border: '1px solid rgba(148,163,184,0.3)', borderRadius: '10px', color: '#e2e8f0', fontSize: '12px' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex flex-wrap justify-center gap-3 mt-1">
                {charts.statusDistribution.map((item) => (
                  <span key={item.name} className="inline-flex items-center gap-1.5 text-xs">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                    {item.name} ({item.value})
                  </span>
                ))}
              </div>
            </>
          )}
        </GlassCard>
      </div>

      {/* Scans by Type & Recommendations */}
      <div className="grid lg:grid-cols-2 gap-4 mb-6">
        <GlassCard>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold">Checks by Module</h2>
            <Link to="/score" className="text-xs text-cyan-400 hover:underline flex items-center gap-1">
              Score details <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
          {charts.scansByType.length === 0 ? (
            <div className="h-48 flex items-center justify-center text-xs text-slate-400">No scans recorded yet.</div>
          ) : (
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.scansByType}>
                  <XAxis dataKey="type" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ backgroundColor: '#0f172a', border: '1px solid rgba(139,92,246,0.3)', borderRadius: '10px', color: '#e2e8f0', fontSize: '12px' }} />
                  <Bar dataKey="count" name="Scans" fill="#3b82f6" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </GlassCard>

        <GlassCard>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold">Personalized Recommendations</h2>
            <Link to="/score" className="text-xs text-cyan-400 hover:underline">Manage</Link>
          </div>
          <div className="space-y-2">
            {scoreBreakdown.recommendations.map((rec) => (
              <Link
                key={rec.id}
                to={rec.link}
                className="flex items-center gap-3 p-2.5 rounded-xl border border-slate-500/15 hover:border-cyan-500/30 bg-slate-500/5 transition-colors"
              >
                {rec.completed ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <Circle className="w-4 h-4 text-slate-500 shrink-0" />
                )}
                <span className={`text-xs flex-1 ${rec.completed ? 'line-through opacity-60' : 'font-medium'}`}>
                  {rec.title}
                </span>
                <span className="text-[10px] uppercase font-bold text-slate-400">{rec.priority}</span>
              </Link>
            ))}
          </div>
        </GlassCard>
      </div>

      {/* Alerts & Recent Scans */}
      <div className="grid lg:grid-cols-3 gap-4">
        <GlassCard>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400" /> Active Alerts
            </h2>
          </div>
          {alerts.length === 0 ? (
            <p className="text-xs py-6 text-center text-slate-400">
              No warning or high-risk alerts recorded yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {alerts.map((a) => (
                <div key={a.id} className="p-3 rounded-xl border border-amber-500/25 bg-amber-500/5">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-[11px] font-bold uppercase text-amber-400">{a.type}</span>
                    <RiskBadge level={a.riskLevel} />
                  </div>
                  <div className="text-xs font-medium truncate">{a.target}</div>
                  <div className="text-[11px] mt-0.5 line-clamp-2" style={{ color: 'var(--cs-text-muted)' }}>
                    {a.summary}
                  </div>
                </div>
              ))}
            </div>
          )}
        </GlassCard>

        <GlassCard className="lg:col-span-2">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold">Recent Scan History</h2>
            <Link to="/history" className="text-xs text-cyan-400 hover:underline">View all</Link>
          </div>
          {recentScans.length === 0 ? (
            <EmptyState
              icon={<ShieldCheck className="w-6 h-6" />}
              title="No scans recorded yet"
              description="Start by checking an email address, auditing a password locally, or scanning a URL."
              action={
                <Link to="/url-scanner">
                  <Button size="sm">Run First URL Scan</Button>
                </Link>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-500/20 text-slate-400 uppercase text-[10px]">
                    <th className="py-2 pr-3">Module</th>
                    <th className="py-2 pr-3">Target</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-500/10">
                  {recentScans.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-500/5">
                      <td className="py-2.5 pr-3 font-semibold uppercase text-cyan-400 whitespace-nowrap">{s.type}</td>
                      <td className="py-2.5 pr-3 max-w-[200px] truncate">{s.target}</td>
                      <td className="py-2.5 pr-3"><StatusBadge status={s.status} /></td>
                      <td className="py-2.5 text-slate-400 whitespace-nowrap">{new Date(s.createdAt).toLocaleDateString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </GlassCard>
      </div>
    </div>
  );
}
