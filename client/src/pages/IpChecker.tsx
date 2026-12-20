import React, { useState } from 'react';
import { Radar, Search } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { Banner, Button, GlassCard, Input, PageHeader, RiskBadge, StatusBadge } from '../components/ui';
import type { RiskLevel, ScanStatus } from '../types';

interface IpResult {
  ip: string;
  version: string;
  rangeClass: string;
  isPrivate: boolean;
  reverseHostnames: string[];
  status: ScanStatus;
  riskLevel: RiskLevel;
  checkedAt: string;
  reputation: {
    source: string;
    checked: boolean;
    abuseConfidenceScore: number | null;
    totalReports: number | null;
    countryCode: string | null;
    isp: string | null;
    usageType: string | null;
    lastReportedAt: string | null;
    maliciousEngines: number | null;
    message: string;
  };
}

export function IpChecker() {
  const [ip, setIp] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<IpResult | null>(null);

  const handleCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ result: IpResult }>('/scans/ip', {
        method: 'POST',
        body: { ip },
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
        title="IP Reputation Checker"
        description="Validate IPv4/IPv6 addresses and query AbuseIPDB or VirusTotal threat intelligence."
        icon={<Radar className="w-5 h-5" />}
      />

      <GlassCard className="mb-6">
        <form onSubmit={handleCheck} className="flex flex-col sm:flex-row gap-3">
          <Input required value={ip} onChange={(e) => setIp(e.target.value)} placeholder="8.8.8.8 or 2001:4860:4860::8888" className="flex-1 font-mono" />
          <Button type="submit" loading={loading}>
            <Search className="w-4 h-4" /> Check IP
          </Button>
        </form>
        {error && <Banner tone="danger" className="mt-4">{error}</Banner>}
      </GlassCard>

      {result && (
        <GlassCard className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-mono text-xl font-bold">{result.ip}</div>
              <div className="text-xs text-slate-400">{result.version} · {result.rangeClass}</div>
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge status={result.status} />
              <RiskBadge level={result.riskLevel} />
            </div>
          </div>

          <Banner tone={result.reputation.checked ? (result.status === 'danger' ? 'danger' : result.status === 'warning' ? 'warning' : 'success') : 'neutral'}>
            {result.reputation.message}
          </Banner>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-500/10">
              <div className="text-slate-400">Source</div>
              <div className="font-semibold mt-1">{result.reputation.source}</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-500/10">
              <div className="text-slate-400">ISP / Owner</div>
              <div className="font-semibold mt-1">{result.reputation.isp || 'Unavailable'}</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-500/10">
              <div className="text-slate-400">Country</div>
              <div className="font-semibold mt-1">{result.reputation.countryCode || 'Unavailable'}</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-500/10">
              <div className="text-slate-400">Abuse Score / Reports</div>
              <div className="font-semibold mt-1">
                {result.reputation.abuseConfidenceScore !== null
                  ? `${result.reputation.abuseConfidenceScore}% (${result.reputation.totalReports} reports)`
                  : result.reputation.maliciousEngines !== null
                  ? `${result.reputation.maliciousEngines} vendor flag(s)`
                  : 'N/A'}
              </div>
            </div>
          </div>

          <div className="text-xs text-slate-400 flex flex-wrap gap-4 border-t border-slate-500/15 pt-3">
            <span>Last Checked: {new Date(result.checkedAt).toUTCString()}</span>
            {result.reverseHostnames.length > 0 && (
              <span>Reverse DNS: <span className="font-mono">{result.reverseHostnames.join(', ')}</span></span>
            )}
          </div>
        </GlassCard>
      )}
    </div>
  );
}
