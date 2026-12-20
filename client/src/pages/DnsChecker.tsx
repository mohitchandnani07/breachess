import React, { useState } from 'react';
import { Network, Search, CheckCircle2, XCircle, AlertTriangle } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { Banner, Button, GlassCard, Input, PageHeader, StatusBadge } from '../components/ui';
import type { ScanStatus } from '../types';

interface DnsResult {
  domain: string;
  status: ScanStatus;
  records: {
    A: string[];
    AAAA: string[];
    MX: Array<{ exchange: string; priority: number }>;
    NS: string[];
    TXT: string[];
  };
  emailAuth: {
    spf: { found: boolean; record: string | null };
    dmarc: { found: boolean; record: string | null };
    dkim: { checked: boolean; selector: string | null; found: boolean; record: string | null };
  };
  warnings: string[];
  recommendations: string[];
}

export function DnsChecker() {
  const [domain, setDomain] = useState('');
  const [dkimSelector, setDkimSelector] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<DnsResult | null>(null);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ result: DnsResult }>('/scans/dns', {
        method: 'POST',
        body: { domain, dkimSelector: dkimSelector || undefined },
      });
      setResult(res.result);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="DNS Security Checker"
        description="Inspect A, AAAA, MX, NS, TXT records plus SPF, DMARC, and optional DKIM email authentication."
        icon={<Network className="w-5 h-5" />}
      />

      <GlassCard className="mb-6">
        <form onSubmit={handleLookup} className="grid sm:grid-cols-12 gap-3">
          <Input required value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="example.com" className="sm:col-span-6" />
          <Input value={dkimSelector} onChange={(e) => setDkimSelector(e.target.value)} placeholder="DKIM selector (optional, e.g. google)" className="sm:col-span-4" />
          <Button type="submit" loading={loading} className="sm:col-span-2">
            <Search className="w-4 h-4" /> Lookup
          </Button>
        </form>
        {error && <Banner tone="danger" className="mt-4">{error}</Banner>}
      </GlassCard>

      {result && (
        <div className="space-y-4">
          <GlassCard>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h2 className="text-lg font-bold">{result.domain}</h2>
              <StatusBadge status={result.status} />
            </div>

            <div className="grid md:grid-cols-3 gap-3 mb-4">
              {[
                { label: 'SPF Record', ok: result.emailAuth.spf.found, val: result.emailAuth.spf.record },
                { label: 'DMARC Policy', ok: result.emailAuth.dmarc.found, val: result.emailAuth.dmarc.record },
                {
                  label: result.emailAuth.dkim.checked ? `DKIM (${result.emailAuth.dkim.selector})` : 'DKIM (Not Checked)',
                  ok: result.emailAuth.dkim.found,
                  val: result.emailAuth.dkim.checked
                    ? result.emailAuth.dkim.record
                    : 'Supply a selector above to inspect DKIM.',
                },
              ].map((item) => (
                <div key={item.label} className={`p-3 rounded-xl border text-xs ${item.ok ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-slate-500/20 bg-slate-500/5'}`}>
                  <div className="flex items-center justify-between font-bold mb-1">
                    <span>{item.label}</span>
                    {item.ok ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <XCircle className="w-4 h-4 text-slate-400" />}
                  </div>
                  <div className="font-mono text-[11px] break-all text-slate-400">{item.val || 'Missing'}</div>
                </div>
              ))}
            </div>

            {result.warnings.length > 0 && (
              <div className="space-y-1.5 mb-3">
                {result.warnings.map((w) => (
                  <div key={w} className="flex items-start gap-2 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{w}</span>
                  </div>
                ))}
              </div>
            )}
          </GlassCard>

          <div className="grid md:grid-cols-2 gap-4">
            <GlassCard className="space-y-3 text-xs">
              <div>
                <h3 className="font-bold text-cyan-400 uppercase mb-1">A Records (IPv4)</h3>
                <div className="font-mono space-y-1">{result.records.A.length ? result.records.A.map((r) => <div key={r}>{r}</div>) : <span className="text-slate-400">None</span>}</div>
              </div>
              <div>
                <h3 className="font-bold text-cyan-400 uppercase mb-1">AAAA Records (IPv6)</h3>
                <div className="font-mono space-y-1">{result.records.AAAA.length ? result.records.AAAA.map((r) => <div key={r}>{r}</div>) : <span className="text-slate-400">None</span>}</div>
              </div>
              <div>
                <h3 className="font-bold text-cyan-400 uppercase mb-1">NS Records (Nameservers)</h3>
                <div className="font-mono space-y-1">{result.records.NS.length ? result.records.NS.map((r) => <div key={r}>{r}</div>) : <span className="text-slate-400">None</span>}</div>
              </div>
            </GlassCard>

            <GlassCard className="space-y-3 text-xs">
              <div>
                <h3 className="font-bold text-purple-400 uppercase mb-1">MX Records (Mail Exchangers)</h3>
                <div className="font-mono space-y-1">
                  {result.records.MX.length
                    ? result.records.MX.map((m, i) => <div key={i}>[{m.priority}] {m.exchange}</div>)
                    : <span className="text-slate-400">None</span>}
                </div>
              </div>
              <div>
                <h3 className="font-bold text-purple-400 uppercase mb-1">TXT Records</h3>
                <div className="font-mono space-y-1.5 max-h-48 overflow-y-auto">
                  {result.records.TXT.length
                    ? result.records.TXT.map((t, i) => <div key={i} className="p-2 rounded-lg bg-slate-500/10 break-all text-[11px]">{t}</div>)
                    : <span className="text-slate-400">None</span>}
                </div>
              </div>
            </GlassCard>
          </div>
        </div>
      )}
    </div>
  );
}
