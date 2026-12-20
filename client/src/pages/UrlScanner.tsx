import React, { useState } from 'react';
import { Link2, Search, ShieldCheck, ArrowRight, Lock, Unlock } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { Banner, Button, GlassCard, Input, PageHeader, RiskBadge, StatusBadge } from '../components/ui';
import type { RiskLevel, ScanStatus } from '../types';

interface UrlScanResult {
  url: string;
  hostname: string;
  usesHttps: boolean;
  riskScore: number;
  riskLevel: RiskLevel;
  status: ScanStatus;
  summary: string;
  findings: Array<{ severity: 'info' | 'warning' | 'danger'; title: string; description: string }>;
  connectivity: {
    checked: boolean;
    blockedReason?: string;
    finalUrl?: string;
    status?: number;
    redirectChain: Array<{ url: string; status: number }>;
    resolvedIps: string[];
  };
  virusTotal: {
    configured: boolean;
    checked: boolean;
    malicious?: number;
    suspicious?: number;
    harmless?: number;
    undetected?: number;
    message?: string;
  };
  recommendations: string[];
}

export function UrlScanner() {
  const [url, setUrl] = useState('');
  const [followRedirects, setFollowRedirects] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<UrlScanResult | null>(null);

  const handleScan = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ result: UrlScanResult }>('/scans/url', {
        method: 'POST',
        body: { url, followRedirects },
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
        title="Malicious URL Scanner"
        description="Inspect URL patterns, HTTPS, SSRF-safe redirect chains, and VirusTotal reputation."
        icon={<Link2 className="w-5 h-5" />}
      />

      <GlassCard className="mb-6">
        <form onSubmit={handleScan} className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <Input
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com/path"
              className="flex-1"
            />
            <Button type="submit" loading={loading}>
              <Search className="w-4 h-4" /> Scan URL
            </Button>
          </div>
          <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--cs-text-muted)' }}>
            <input
              type="checkbox"
              checked={followRedirects}
              onChange={(e) => setFollowRedirects(e.target.checked)}
              className="accent-cyan-400"
            />
            Trace redirects safely (SSRF-protected HEAD requests, max 3 hops, never executes remote content)
          </label>
          {error && <Banner tone="danger">{error}</Banner>}
        </form>
      </GlassCard>

      {result && (
        <div className="space-y-4">
          <GlassCard>
            <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
              <div className="min-w-0">
                <div className="font-mono text-sm font-semibold break-all">{result.url}</div>
                <div className="text-xs mt-1 flex flex-wrap items-center gap-3 text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    {result.usesHttps ? <Lock className="w-3.5 h-3.5 text-emerald-400" /> : <Unlock className="w-3.5 h-3.5 text-amber-400" />}
                    {result.usesHttps ? 'HTTPS' : 'HTTP (Unencrypted)'}
                  </span>
                  <span>Risk Score: {result.riskScore}/100</span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={result.status} />
                <RiskBadge level={result.riskLevel} />
              </div>
            </div>
            <p className="text-sm" style={{ color: 'var(--cs-text-muted)' }}>{result.summary}</p>
          </GlassCard>

          <div className="grid lg:grid-cols-2 gap-4">
            <GlassCard>
              <h3 className="text-sm font-bold mb-3">VirusTotal Reputation</h3>
              {result.virusTotal.checked ? (
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/25">
                    <div className="text-slate-400">Malicious</div>
                    <div className="text-xl font-bold text-red-400">{result.virusTotal.malicious}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25">
                    <div className="text-slate-400">Suspicious</div>
                    <div className="text-xl font-bold text-amber-400">{result.virusTotal.suspicious}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
                    <div className="text-slate-400">Harmless</div>
                    <div className="text-xl font-bold text-emerald-400">{result.virusTotal.harmless}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-500/10 border border-slate-500/25">
                    <div className="text-slate-400">Undetected</div>
                    <div className="text-xl font-bold">{result.virusTotal.undetected}</div>
                  </div>
                </div>
              ) : (
                <Banner tone="neutral">{result.virusTotal.message}</Banner>
              )}
            </GlassCard>

            <GlassCard>
              <h3 className="text-sm font-bold mb-3">Safe Connectivity &amp; Redirects</h3>
              {result.connectivity.blockedReason ? (
                <Banner tone="warning">{result.connectivity.blockedReason}</Banner>
              ) : result.connectivity.checked ? (
                <div className="space-y-2 text-xs">
                  <div>HTTP Status: <span className="font-mono font-bold">{result.connectivity.status}</span></div>
                  <div className="break-all">Final URL: <span className="font-mono text-cyan-400">{result.connectivity.finalUrl}</span></div>
                  {result.connectivity.resolvedIps.length > 0 && (
                    <div>Resolved Public IP(s): <span className="font-mono">{result.connectivity.resolvedIps.join(', ')}</span></div>
                  )}
                  {result.connectivity.redirectChain.length > 0 && (
                    <div className="pt-2 space-y-1">
                      <div className="font-semibold text-slate-400">Redirect Chain:</div>
                      {result.connectivity.redirectChain.map((hop, i) => (
                        <div key={i} className="flex items-center gap-1.5 font-mono text-[11px] break-all">
                          <ArrowRight className="w-3 h-3 shrink-0 text-cyan-400" /> [{hop.status}] {hop.url}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-400">Redirect inspection disabled for this scan.</p>
              )}
            </GlassCard>
          </div>

          <GlassCard>
            <h3 className="text-sm font-bold mb-3">Heuristic Findings ({result.findings.length})</h3>
            {result.findings.length === 0 ? (
              <div className="flex items-center gap-2 text-sm text-emerald-400">
                <ShieldCheck className="w-4 h-4" /> No suspicious lexical or structural patterns detected.
              </div>
            ) : (
              <div className="space-y-2">
                {result.findings.map((f, i) => (
                  <div key={i} className={`p-3 rounded-xl border text-xs ${f.severity === 'danger' ? 'border-red-500/30 bg-red-500/5' : 'border-amber-500/30 bg-amber-500/5'}`}>
                    <div className="font-bold text-sm">{f.title}</div>
                    <p className="mt-0.5" style={{ color: 'var(--cs-text-muted)' }}>{f.description}</p>
                  </div>
                ))}
              </div>
            )}
          </GlassCard>
        </div>
      )}
    </div>
  );
}
