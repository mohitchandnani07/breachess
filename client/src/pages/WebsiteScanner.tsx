import React, { useState } from 'react';
import { Globe, CheckCircle2, XCircle, ShieldCheck, Search } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { Banner, Button, GlassCard, Input, PageHeader, RiskBadge, StatusBadge } from '../components/ui';
import type { RiskLevel, ScanStatus } from '../types';

interface WebsiteResult {
  target: string;
  finalUrl: string;
  httpStatus: number;
  serverHeader: string | null;
  poweredBy: string | null;
  usesHttps: boolean;
  securityScore: number;
  status: ScanStatus;
  riskLevel: RiskLevel;
  headers: Array<{ name: string; value: string | null; present: boolean; recommendation: string }>;
  cookies: Array<{ name: string; secure: boolean; httpOnly: boolean; sameSite: string }>;
  ssl: { valid: boolean; issuer: string; validTo: string; daysRemaining: number; protocol: string | null } | null;
  sslError: string | null;
  resolvedIps: string[];
  recommendations: string[];
}

export function WebsiteScanner() {
  const [target, setTarget] = useState('');
  const [authorized, setAuthorized] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<WebsiteResult | null>(null);

  const handleScan = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ result: WebsiteResult }>('/scans/website', {
        method: 'POST',
        body: { target, authorizedConfirmed: authorized },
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
        title="Website Security Scanner"
        description="Passive security header, HTTPS, cookie flag, and TLS inspection for websites you own or are authorized to test."
        icon={<Globe className="w-5 h-5" />}
      />

      <GlassCard className="mb-6">
        <form onSubmit={handleScan} className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <Input
              required
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder="https://yourdomain.com"
              className="flex-1"
            />
            <Button type="submit" loading={loading} disabled={!authorized}>
              <Search className="w-4 h-4" /> Inspect Website
            </Button>
          </div>
          <label className="flex items-start gap-2.5 text-xs cursor-pointer" style={{ color: 'var(--cs-text-muted)' }}>
            <input
              type="checkbox"
              checked={authorized}
              onChange={(e) => setAuthorized(e.target.checked)}
              className="mt-0.5 accent-cyan-400"
            />
            <span>
              I confirm that I own or have explicit permission to perform passive, non-destructive security checks on this website. (Protected by SSRF filtering &amp; rate limiting.)
            </span>
          </label>
          {error && <Banner tone="danger">{error}</Banner>}
        </form>
      </GlassCard>

      {result && (
        <div className="space-y-4">
          <GlassCard>
            <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
              <div>
                <div className="text-lg font-bold">{result.target}</div>
                <div className="text-xs text-slate-400 font-mono break-all">{result.finalUrl} · HTTP {result.httpStatus}</div>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xl font-extrabold text-cyan-400 mr-1">{result.securityScore}/100</span>
                <StatusBadge status={result.status} />
                <RiskBadge level={result.riskLevel} />
              </div>
            </div>
            <div className="flex flex-wrap gap-4 text-xs text-slate-400">
              <span>HTTPS: <strong className={result.usesHttps ? 'text-emerald-400' : 'text-red-400'}>{result.usesHttps ? 'Yes' : 'No'}</strong></span>
              <span>Server: <strong className="font-mono">{result.serverHeader || 'Hidden'}</strong></span>
              <span>X-Powered-By: <strong className="font-mono">{result.poweredBy || 'Hidden'}</strong></span>
              {result.resolvedIps.length > 0 && <span>IP: <strong className="font-mono">{result.resolvedIps.join(', ')}</strong></span>}
            </div>
          </GlassCard>

          <div className="grid lg:grid-cols-2 gap-4">
            <GlassCard>
              <h3 className="text-sm font-bold mb-3">HTTP Security Headers</h3>
              <div className="space-y-2.5">
                {result.headers.map((h) => (
                  <div key={h.name} className={`p-3 rounded-xl border text-xs ${h.present ? 'border-emerald-500/25 bg-emerald-500/5' : 'border-amber-500/25 bg-amber-500/5'}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold font-mono">{h.name}</span>
                      {h.present ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400 font-bold"><CheckCircle2 className="w-3.5 h-3.5" /> Set</span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-400 font-bold"><XCircle className="w-3.5 h-3.5" /> Missing</span>
                      )}
                    </div>
                    {h.value ? (
                      <div className="font-mono text-[11px] text-slate-400 mt-1 break-all">{h.value.slice(0, 140)}</div>
                    ) : (
                      <div className="text-[11px] mt-1" style={{ color: 'var(--cs-text-muted)' }}>{h.recommendation}</div>
                    )}
                  </div>
                ))}
              </div>
            </GlassCard>

            <div className="space-y-4">
              <GlassCard>
                <h3 className="text-sm font-bold mb-3 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-cyan-400" /> SSL / TLS Summary
                </h3>
                {result.ssl ? (
                  <div className="space-y-1.5 text-xs">
                    <div>Status: <strong className={result.ssl.valid ? 'text-emerald-400' : 'text-red-400'}>{result.ssl.valid ? 'Valid' : 'Issue Detected'}</strong></div>
                    <div>Issuer: <strong>{result.ssl.issuer}</strong></div>
                    <div>Protocol: <strong className="font-mono">{result.ssl.protocol || 'N/A'}</strong></div>
                    <div>Expires In: <strong>{result.ssl.daysRemaining} day(s)</strong> ({new Date(result.ssl.validTo).toLocaleDateString()})</div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">{result.sslError || 'HTTPS/TLS not available on this target.'}</p>
                )}
              </GlassCard>

              <GlassCard>
                <h3 className="text-sm font-bold mb-3">Cookie Security Attributes</h3>
                {result.cookies.length === 0 ? (
                  <p className="text-xs text-slate-400">No Set-Cookie headers were returned on this response.</p>
                ) : (
                  <div className="space-y-2">
                    {result.cookies.map((c, i) => (
                      <div key={i} className="p-2.5 rounded-xl bg-slate-500/10 text-xs flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono font-semibold">{c.name}</span>
                        <div className="flex gap-2">
                          <span className={c.secure ? 'text-emerald-400' : 'text-red-400'}>Secure: {c.secure ? 'Yes' : 'No'}</span>
                          <span className={c.httpOnly ? 'text-emerald-400' : 'text-amber-400'}>HttpOnly: {c.httpOnly ? 'Yes' : 'No'}</span>
                          <span className="text-slate-400">SameSite: {c.sameSite}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </GlassCard>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
