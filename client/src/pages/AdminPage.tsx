import { useEffect, useState } from 'react';
import { ShieldAlert, Users, Activity, Database, MailWarning, RefreshCw, Trash2 } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip } from 'recharts';
import { apiRequest } from '../lib/api';
import { Button, GlassCard, PageHeader, RiskBadge, StatCard, StatusBadge } from '../components/ui';
import { useToast } from '../contexts/ToastContext';
import type { User } from '../types';

interface AdminOverview {
  stats: {
    totalUsers: number;
    activeUsers: number;
    disabledUsers: number;
    adminUsers: number;
    totalScans: number;
    breachChecks: number;
    breachesFound: number;
    highRiskFindings: number;
  };
  scanBreakdown: Array<{ type: string; count: number }>;
  databaseDriver: string;
  apiHealth: Record<string, { configured: boolean; name: string; purpose: string; mode?: string; provider?: string | null }>;
  recentReports: Array<{ id: string; userId: string; type: string; target: string; status: string; riskLevel: any; createdAt: string }>;
  auditLogs: Array<{ id: string; action: string; targetType: string; createdAt: string }>;
}

export function AdminPage() {
  const toast = useToast();
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const [ov, us] = await Promise.all([
        apiRequest<AdminOverview>('/admin/overview'),
        apiRequest<{ users: User[] }>('/admin/users'),
      ]);
      setOverview(ov);
      setUsers(us.users || []);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const updateUser = async (id: string, patch: { role?: 'user' | 'admin'; isActive?: boolean }) => {
    try {
      const res = await apiRequest<{ user: User }>(`/admin/users/${id}`, {
        method: 'PATCH',
        body: patch,
      });
      setUsers((prev) => prev.map((u) => (u.id === id ? res.user : u)));
      toast.success('User updated.');
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  const deleteUser = async (id: string) => {
    if (!window.confirm('Delete this user and all their scan records?')) return;
    try {
      await apiRequest(`/admin/users/${id}`, { method: 'DELETE' });
      setUsers((prev) => prev.filter((u) => u.id !== id));
      toast.success('User deleted.');
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  return (
    <div>
      <PageHeader
        title="Admin Control Center"
        description="RBAC-protected platform analytics, API health status, user management, and scan reports."
        icon={<ShieldAlert className="w-5 h-5" />}
        actions={
          <Button variant="secondary" size="sm" onClick={load} loading={loading}>
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </Button>
        }
      />

      {overview && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard label="Registered Users" value={overview.stats.totalUsers} sublabel={`${overview.stats.activeUsers} active (7d)`} icon={<Users className="w-5 h-5" />} accent="cyan" />
            <StatCard label="Total Scans" value={overview.stats.totalScans} sublabel={`${overview.stats.highRiskFindings} high-risk`} icon={<Activity className="w-5 h-5" />} accent="blue" />
            <StatCard label="Breach Checks" value={overview.stats.breachChecks} sublabel={`${overview.stats.breachesFound} breach alerts`} icon={<MailWarning className="w-5 h-5" />} accent="red" />
            <StatCard label="Database Driver" value={overview.databaseDriver === 'mongodb' ? 'MongoDB' : 'Local JSON'} sublabel={overview.databaseDriver} icon={<Database className="w-5 h-5" />} accent="purple" />
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <GlassCard>
              <h2 className="text-sm font-bold mb-3">External API Integration Health</h2>
              <div className="space-y-2 text-xs">
                {Object.entries(overview.apiHealth).map(([key, info]) => (
                  <div key={key} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-500/5 border border-slate-500/15">
                    <div>
                      <div className="font-semibold">{info.name}</div>
                      <div className="text-[11px] text-slate-400">{info.purpose}</div>
                    </div>
                    <span className={`px-2.5 py-0.5 rounded-full font-bold text-[10px] border ${info.configured ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400' : 'border-slate-500/40 bg-slate-500/15 text-slate-400'}`}>
                      {info.configured ? 'CONFIGURED' : 'NOT SET'}
                    </span>
                  </div>
                ))}
              </div>
            </GlassCard>

            <GlassCard>
              <h2 className="text-sm font-bold mb-3">Platform Scan Distribution</h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={overview.scanBreakdown}>
                    <XAxis dataKey="type" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ backgroundColor: '#0f172a', border: '1px solid rgba(56,189,248,0.3)', borderRadius: '10px', color: '#e2e8f0', fontSize: '12px' }} />
                    <Bar dataKey="count" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </GlassCard>
          </div>

          <GlassCard>
            <h2 className="text-sm font-bold mb-3">User Management ({users.length})</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-500/20 text-slate-400 uppercase text-[10px]">
                    <th className="py-2 pr-3">Name</th>
                    <th className="py-2 pr-3">Email</th>
                    <th className="py-2 pr-3">Role</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-500/10">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-500/5">
                      <td className="py-2.5 pr-3 font-medium">{u.name}</td>
                      <td className="py-2.5 pr-3 text-slate-400">{u.email}</td>
                      <td className="py-2.5 pr-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${u.role === 'admin' ? 'bg-purple-500/20 text-purple-300' : 'bg-slate-500/20 text-slate-300'}`}>
                          {u.role}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className={u.isActive ? 'text-emerald-400 font-semibold' : 'text-red-400 font-semibold'}>
                          {u.isActive ? 'Active' : 'Disabled'}
                        </span>
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap space-x-1">
                        <Button variant="ghost" size="sm" onClick={() => updateUser(u.id, { isActive: !u.isActive })}>
                          {u.isActive ? 'Disable' : 'Enable'}
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => updateUser(u.id, { role: u.role === 'admin' ? 'user' : 'admin' })}>
                          {u.role === 'admin' ? 'Demote' : 'Make Admin'}
                        </Button>
                        <button type="button" onClick={() => deleteUser(u.id)} className="p-1.5 rounded-lg text-red-400 hover:bg-red-500/15 cursor-pointer" aria-label="Delete user">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </GlassCard>

          <GlassCard>
            <h2 className="text-sm font-bold mb-3">Recent Platform Scan Reports</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-500/20 text-slate-400 uppercase text-[10px]">
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2 pr-3">Target</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3">Risk</th>
                    <th className="py-2">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-500/10">
                  {overview.recentReports.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2 pr-3 font-bold uppercase text-cyan-400">{r.type}</td>
                      <td className="py-2 pr-3 max-w-[220px] truncate">{r.target}</td>
                      <td className="py-2 pr-3"><StatusBadge status={r.status} /></td>
                      <td className="py-2 pr-3"><RiskBadge level={r.riskLevel} /></td>
                      <td className="py-2 text-slate-400 whitespace-nowrap">{new Date(r.createdAt).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </GlassCard>
        </div>
      )}
    </div>
  );
}
