import { useEffect, useState } from 'react';
import { History, Trash2, Filter, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { ScanRecord } from '../types';
import { Button, EmptyState, GlassCard, Input, PageHeader, RiskBadge, StatusBadge } from '../components/ui';
import { useToast } from '../contexts/ToastContext';

const TYPES = ['all', 'breach', 'url', 'website', 'ssl', 'dns', 'ip', 'file', 'phishing', 'qr'];

export function HistoryPage() {
  const toast = useToast();
  const [scans, setScans] = useState<ScanRecord[]>([]);
  const [typeFilter, setTypeFilter] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<ScanRecord | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (typeFilter !== 'all') qs.set('type', typeFilter);
      if (fromDate) qs.set('from', fromDate);
      if (toDate) qs.set('to', toDate);
      const res = await apiRequest<{ scans: ScanRecord[] }>(`/scans/history?${qs.toString()}`);
      setScans(res.scans || []);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [typeFilter, fromDate, toDate]);

  const deleteOne = async (id: string) => {
    try {
      await apiRequest(`/scans/history/${id}`, { method: 'DELETE' });
      setScans((prev) => prev.filter((s) => s.id !== id));
      if (selected?.id === id) setSelected(null);
      toast.success('Scan entry deleted.');
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  const clearAll = async () => {
    if (!window.confirm('Clear all scan history? This cannot be undone.')) return;
    try {
      await apiRequest('/scans/history', { method: 'DELETE' });
      setScans([]);
      setSelected(null);
      toast.success('All scan history cleared.');
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  return (
    <div>
      <PageHeader
        title="Scan History"
        description="Review, filter, inspect details, or delete your recorded security scans."
        icon={<History className="w-5 h-5" />}
        actions={
          scans.length > 0 && (
            <Button variant="danger" size="sm" onClick={clearAll}>
              <Trash2 className="w-3.5 h-3.5" /> Clear All
            </Button>
          )
        }
      />

      <GlassCard className="mb-5">
        <div className="grid sm:grid-cols-3 gap-3 items-end">
          <div>
            <label className="text-xs font-semibold block mb-1 flex items-center gap-1">
              <Filter className="w-3 h-3" /> Scan Type
            </label>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-500/25 bg-slate-500/5 px-3 py-2.5 text-sm outline-none focus:border-cyan-400"
            >
              {TYPES.map((t) => (
                <option key={t} value={t} className="bg-slate-900">
                  {t === 'all' ? 'All Types' : t.toUpperCase()}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold block mb-1">From Date</label>
            <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          </div>
          <div>
            <label className="text-xs font-semibold block mb-1">To Date</label>
            <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </div>
        </div>
      </GlassCard>

      <GlassCard>
        {loading ? (
          <div className="h-40 flex items-center justify-center text-sm text-slate-400">Loading history...</div>
        ) : scans.length === 0 ? (
          <EmptyState
            icon={<History className="w-6 h-6" />}
            title="No matching scan records"
            description="Run any scanner or adjust your filters to see historical results."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-500/20 text-slate-400 uppercase text-[10px]">
                  <th className="py-2.5 pr-3">Type</th>
                  <th className="py-2.5 pr-3">Target</th>
                  <th className="py-2.5 pr-3">Result</th>
                  <th className="py-2.5 pr-3">Risk</th>
                  <th className="py-2.5 pr-3">Date</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-500/10">
                {scans.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-500/5">
                    <td className="py-3 pr-3 font-bold uppercase text-cyan-400 whitespace-nowrap">{s.type}</td>
                    <td className="py-3 pr-3 max-w-[240px] truncate font-medium">{s.target}</td>
                    <td className="py-3 pr-3"><StatusBadge status={s.status} /></td>
                    <td className="py-3 pr-3"><RiskBadge level={s.riskLevel} /></td>
                    <td className="py-3 pr-3 text-slate-400 whitespace-nowrap">{new Date(s.createdAt).toLocaleString()}</td>
                    <td className="py-3 text-right whitespace-nowrap space-x-1">
                      <Button variant="ghost" size="sm" onClick={() => setSelected(s)}>Details</Button>
                      <button
                        type="button"
                        onClick={() => deleteOne(s.id)}
                        className="p-1.5 rounded-lg text-red-400 hover:bg-red-500/15 cursor-pointer"
                        aria-label="Delete scan"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </GlassCard>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm">
          <GlassCard className="w-full max-w-xl max-h-[85vh] overflow-y-auto space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold uppercase text-cyan-400">{selected.type}</div>
                <h3 className="text-base font-bold break-all">{selected.target}</h3>
                <div className="text-xs text-slate-400 mt-0.5">{new Date(selected.createdAt).toUTCString()}</div>
              </div>
              <button type="button" onClick={() => setSelected(null)} className="p-1.5 rounded-lg hover:bg-slate-500/15 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex gap-2">
              <StatusBadge status={selected.status} />
              <RiskBadge level={selected.riskLevel} />
              <span className="text-xs text-slate-400 self-center">Source: {selected.source}</span>
            </div>
            <p className="text-sm" style={{ color: 'var(--cs-text-muted)' }}>{selected.summary}</p>
            {selected.recommendations.length > 0 && (
              <div>
                <h4 className="text-xs font-bold uppercase text-cyan-400 mb-1.5">Recommendations</h4>
                <ul className="space-y-1 text-xs" style={{ color: 'var(--cs-text-muted)' }}>
                  {selected.recommendations.map((r) => <li key={r}>• {r}</li>)}
                </ul>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-500/15">
              <Button variant="danger" size="sm" onClick={() => deleteOne(selected.id)}>Delete Entry</Button>
              <Button variant="secondary" size="sm" onClick={() => setSelected(null)}>Close</Button>
            </div>
          </GlassCard>
        </div>
      )}
    </div>
  );
}
