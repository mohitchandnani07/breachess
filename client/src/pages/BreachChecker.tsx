import React, { useState } from 'react';
import { MailWarning, ShieldCheck, AlertOctagon, HelpCircle, Search, Calendar, Database } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { Banner, Button, GlassCard, PageHeader, Textarea } from '../components/ui';
import { useToast } from '../contexts/ToastContext';

interface BreachDetail {
  name: string;
  title: string;
  domain: string;
  breachDate: string;
  pwnCount: number;
  dataClasses: string[];
  description: string;
  isVerified: boolean;
}

interface BreachResult {
  email: string;
  verdict: 'SAFE' | 'BREACH DETECTED' | 'CHECK UNAVAILABLE';
  breachCount: number;
  breaches: BreachDetail[];
  message: string;
  recommendations: string[];
  source: string;
}

export function BreachChecker() {
  const toast = useToast();
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<BreachResult[] | null>(null);
  const [apiConfigured, setApiConfigured] = useState<boolean | null>(null);
  const [error, setError] = useState('');

  const handleCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const emails = input
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (emails.length === 0) {
      setError('Enter at least one email address.');
      return;
    }
    if (emails.length > 10) {
      setError('You can check up to 10 email addresses at once.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{
        apiConfigured: boolean;
        results: BreachResult[];
      }>('/scans/breach', {
        method: 'POST',
        body: { emails },
      });
      setApiConfigured(res.apiConfigured);
      setResults(res.results);
      if (!res.apiConfigured) {
        toast.warning('HIBP_API_KEY not configured — results show CHECK UNAVAILABLE.');
      } else {
        toast.success(`Checked ${res.results.length} email address(es).`);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Email Data Breach Checker"
        description="Check one or multiple email addresses against known breaches via Have I Been Pwned API v3."
        icon={<MailWarning className="w-5 h-5" />}
      />

      <GlassCard className="mb-6">
        <form onSubmit={handleCheck} className="space-y-4">
          <div>
            <label className="text-xs font-semibold block mb-1.5">
              Email Address(es) — separate multiple with commas or new lines (max 10)
            </label>
            <Textarea
              rows={3}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={'alice@example.com\nbob@example.com'}
            />
          </div>
          {error && <Banner tone="danger">{error}</Banner>}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs" style={{ color: 'var(--cs-text-subtle)' }}>
              Honesty guarantee: If the breach API is unconfigured or fails, CYBERSHIELD reports <strong>CHECK UNAVAILABLE</strong> — never SAFE.
            </span>
            <Button type="submit" loading={loading}>
              <Search className="w-4 h-4" /> Check for Breaches
            </Button>
          </div>
        </form>
      </GlassCard>

      {apiConfigured === false && (
        <Banner tone="warning" title="Have I Been Pwned API Key Missing" className="mb-5">
          Set <code className="px-1 py-0.5 rounded bg-slate-900/40 text-xs">HIBP_API_KEY</code> in{' '}
          <code className="px-1 py-0.5 rounded bg-slate-900/40 text-xs">server/.env</code> to enable live breach checks. Obtain a key from haveibeenpwned.com/API/Key.
        </Banner>
      )}

      {results && (
        <div className="space-y-4">
          {results.map((item) => {
            const isDanger = item.verdict === 'BREACH DETECTED';
            const isSafe = item.verdict === 'SAFE';
            const Icon = isDanger ? AlertOctagon : isSafe ? ShieldCheck : HelpCircle;
            const badgeCls = isDanger
              ? 'bg-red-500/20 text-red-400 border-red-500/40'
              : isSafe
              ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
              : 'bg-slate-500/20 text-slate-300 border-slate-500/40';

            return (
              <GlassCard key={item.email}>
                <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${badgeCls}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-sm break-all">{item.email}</div>
                      <div className="text-xs text-slate-400">Source: {item.source}</div>
                    </div>
                  </div>
                  <span className={`px-3 py-1 rounded-full border text-xs font-bold ${badgeCls}`}>
                    {item.verdict}
                  </span>
                </div>

                <p className="text-sm mb-3" style={{ color: 'var(--cs-text-muted)' }}>
                  {item.message}
                </p>

                {item.breaches.length > 0 && (
                  <div className="space-y-3 mb-4">
                    {item.breaches.map((b) => (
                      <div key={b.name} className="p-3.5 rounded-xl border border-red-500/25 bg-red-500/5">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                          <span className="font-bold text-sm text-red-300">{b.title}</span>
                          <span className="text-xs text-slate-400 inline-flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5" /> {b.breachDate}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 mb-2 flex flex-wrap gap-x-4 gap-y-1">
                          <span>Domain: {b.domain}</span>
                          <span className="inline-flex items-center gap-1">
                            <Database className="w-3 h-3" /> {b.pwnCount.toLocaleString()} accounts
                          </span>
                          <span>{b.isVerified ? 'Verified Breach' : 'Unverified'}</span>
                        </div>
                        <p className="text-xs leading-relaxed mb-2" style={{ color: 'var(--cs-text-muted)' }}>
                          {b.description}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {b.dataClasses.map((dc) => (
                            <span
                              key={dc}
                              className="px-2 py-0.5 rounded-md bg-red-500/15 text-red-300 border border-red-500/25 text-[11px] font-medium"
                            >
                              {dc}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="border-t border-slate-500/15 pt-3">
                  <div className="text-xs font-bold uppercase text-cyan-400 mb-1.5">Recommended Actions</div>
                  <ul className="space-y-1 text-xs" style={{ color: 'var(--cs-text-muted)' }}>
                    {item.recommendations.map((r) => (
                      <li key={r}>• {r}</li>
                    ))}
                  </ul>
                </div>
              </GlassCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
