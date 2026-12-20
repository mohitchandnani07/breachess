import React, { useState } from 'react';
import { ShieldCheck, Search, CheckCircle2, XCircle } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { Banner, Button, GlassCard, Input, PageHeader, StatusBadge } from '../components/ui';
import type { ScanStatus } from '../types';

interface SslResult {
  domain: string;
  status: ScanStatus;
  valid: boolean;
  authorized: boolean;
  authorizationError: string | null;
  subject: string;
  issuer: string;
  validFrom: string;
  validTo: string;
  daysRemaining: number;
  serialNumber: string;
  fingerprint256: string;
  subjectAltNames: string[];
  protocol: string | null;
  domainMatched: boolean;
  recommendations: string[];
}

export function SslChecker() {
  const [domain, setDomain] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<SslResult | null>(null);

  const handleCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ result: SslResult }>('/scans/ssl', {
        method: 'POST',
        body: { domain },
      });
      setResult(res.result);
    } catch (err) {
      setError((err as Error).message);
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="SSL Certificate Checker"
        description="Inspect TLS certificate validity, issuer, expiry countdown, protocol, and SAN domain matching."
        icon={<ShieldCheck className="w-5 h-5" />}
      />

      <GlassCard className="mb-6">
        <form onSubmit={handleCheck} className="flex flex-col sm:flex-row gap-3">
          <Input required value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="example.com" className="flex-1" />
          <Button type="submit" loading={loading}>
            <Search className="w-4 h-4" /> Check Certificate
          </Button>
        </form>
        {error && <Banner tone="danger" className="mt-4">{error}</Banner>}
      </GlassCard>

      {result && (
        <div className="space-y-4">
          <GlassCard>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-lg font-bold">{result.domain}</h2>
                <p className="text-xs text-slate-400">Issued by {result.issuer}</p>
              </div>
              <StatusBadge status={result.status} />
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-500/10">
                <div className="text-slate-400">Certificate Trust</div>
                <div className={`font-bold mt-1 flex items-center gap-1 ${result.valid ? 'text-emerald-400' : 'text-red-400'}`}>
                  {result.valid ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                  {result.valid ? 'Valid & Trusted' : 'Invalid'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-500/10">
                <div className="text-slate-400">Days Remaining</div>
                <div className={`font-bold text-lg mt-0.5 ${result.daysRemaining < 21 ? 'text-amber-400' : 'text-emerald-400'}`}>
                  {result.daysRemaining}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-500/10">
                <div className="text-slate-400">Domain Match</div>
                <div className={`font-bold mt-1 ${result.domainMatched ? 'text-emerald-400' : 'text-red-400'}`}>
                  {result.domainMatched ? 'Matched' : 'Mismatch'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-500/10">
                <div className="text-slate-400">TLS Protocol</div>
                <div className="font-mono font-bold mt-1 text-cyan-400">{result.protocol || 'N/A'}</div>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 text-xs mt-4">
              <div className="p-3 rounded-xl border border-slate-500/15 space-y-1">
                <div><span className="text-slate-400">Common Name (CN):</span> <span className="font-mono">{result.subject}</span></div>
                <div><span className="text-slate-400">Valid From:</span> {new Date(result.validFrom).toUTCString()}</div>
                <div><span className="text-slate-400">Valid Until:</span> {new Date(result.validTo).toUTCString()}</div>
              </div>
              <div className="p-3 rounded-xl border border-slate-500/15 space-y-1">
                <div className="break-all"><span className="text-slate-400">Serial:</span> <span className="font-mono">{result.serialNumber}</span></div>
                <div className="break-all"><span className="text-slate-400">SHA-256 FP:</span> <span className="font-mono text-[11px]">{result.fingerprint256}</span></div>
              </div>
            </div>

            {result.subjectAltNames.length > 0 && (
              <div className="mt-4">
                <div className="text-xs font-bold text-slate-400 uppercase mb-1.5">Subject Alternative Names (SANs)</div>
                <div className="flex flex-wrap gap-1.5">
                  {result.subjectAltNames.map((san) => (
                    <span key={san} className="font-mono text-[11px] px-2 py-0.5 rounded-md bg-slate-500/15 border border-slate-500/20">
                      {san}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </GlassCard>

          <GlassCard>
            <h3 className="text-sm font-bold mb-2">Recommendations</h3>
            <ul className="space-y-1.5 text-xs" style={{ color: 'var(--cs-text-muted)' }}>
              {result.recommendations.map((r) => <li key={r}>• {r}</li>)}
            </ul>
          </GlassCard>
        </div>
      )}
    </div>
  );
}
