import React, { useState } from 'react';
import { MessageSquareWarning, Sparkles, AlertTriangle, Link2, ShieldAlert } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { Banner, Button, GlassCard, Input, PageHeader, RiskBadge, Textarea } from '../components/ui';
import type { RiskLevel } from '../types';

interface PhishingResponse {
  riskScore: number;
  riskLevel: RiskLevel;
  indicators: Array<{ category: string; severity: 'info' | 'warning' | 'danger'; title: string; evidence: string }>;
  extractedUrls: string[];
  explanation: string;
  recommendations: string[];
  aiAnalysis: { used: boolean; provider: string | null; note: string | null };
  aiConfigured: boolean;
  disclaimer: string;
}

export function PhishingDetector() {
  const [sender, setSender] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [useAi, setUseAi] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<PhishingResponse | null>(null);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ result: PhishingResponse }>('/scans/phishing', {
        method: 'POST',
        body: { sender, subject, body, useAi },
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
        title="Phishing Email Detector"
        description="Analyze suspicious emails for urgency tactics, impersonation, fake logins, and malicious links."
        icon={<MessageSquareWarning className="w-5 h-5" />}
      />

      <Banner tone="info" className="mb-5">
        Automated rule-based detection (plus optional Gemini/OpenAI explanation when configured) helps flag suspicious patterns, but <strong>is not guaranteed to catch every phishing email</strong>. Always verify unexpected requests out-of-band.
      </Banner>

      <GlassCard className="mb-6">
        <form onSubmit={handleAnalyze} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold block mb-1.5">Sender Email / Header (optional)</label>
              <Input value={sender} onChange={(e) => setSender(e.target.value)} placeholder="support@paypa1-secure.xyz" />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1.5">Subject Line (optional)</label>
              <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="URGENT: Verify your account within 24 hours" />
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold block mb-1.5">Email Body Content</label>
            <Textarea
              rows={7}
              required
              minLength={10}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Paste the suspicious email text here..."
            />
          </div>
          {error && <Banner tone="danger">{error}</Banner>}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input type="checkbox" checked={useAi} onChange={(e) => setUseAi(e.target.checked)} className="accent-cyan-400" />
              <Sparkles className="w-3.5 h-3.5 text-purple-400" />
              Enhance with AI explanation if API key is configured
            </label>
            <Button type="submit" loading={loading}>
              <ShieldAlert className="w-4 h-4" /> Analyze Message
            </Button>
          </div>
        </form>
      </GlassCard>

      {result && (
        <div className="space-y-4">
          <GlassCard>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <div>
                <div className="text-xs uppercase text-slate-400 font-bold">Risk Assessment</div>
                <div className="text-3xl font-extrabold mt-0.5">{result.riskScore} / 100</div>
              </div>
              <RiskBadge level={result.riskLevel} />
            </div>
            <div className="w-full h-2.5 rounded-full bg-slate-500/20 overflow-hidden mb-3">
              <div
                className={`h-full rounded-full ${
                  result.riskScore >= 70 ? 'bg-red-500' : result.riskScore >= 45 ? 'bg-orange-500' : result.riskScore >= 22 ? 'bg-amber-500' : 'bg-emerald-500'
                }`}
                style={{ width: `${result.riskScore}%` }}
              />
            </div>
            <p className="text-sm" style={{ color: 'var(--cs-text-muted)' }}>{result.explanation}</p>

            {result.aiAnalysis.used && result.aiAnalysis.note && (
              <div className="mt-4 p-3.5 rounded-xl border border-purple-500/30 bg-purple-500/10">
                <div className="text-xs font-bold text-purple-300 flex items-center gap-1.5 mb-1">
                  <Sparkles className="w-3.5 h-3.5" /> AI Insight ({result.aiAnalysis.provider})
                </div>
                <p className="text-xs leading-relaxed text-purple-100">{result.aiAnalysis.note}</p>
              </div>
            )}
          </GlassCard>

          <div className="grid lg:grid-cols-2 gap-4">
            <GlassCard>
              <h3 className="text-sm font-bold mb-3 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400" /> Warning Signs ({result.indicators.length})
              </h3>
              {result.indicators.length === 0 ? (
                <p className="text-xs text-slate-400">No strong phishing signatures matched. Remain cautious.</p>
              ) : (
                <div className="space-y-2.5">
                  {result.indicators.map((ind, i) => (
                    <div
                      key={i}
                      className={`p-3 rounded-xl border ${
                        ind.severity === 'danger'
                          ? 'border-red-500/30 bg-red-500/5'
                          : ind.severity === 'warning'
                          ? 'border-amber-500/30 bg-amber-500/5'
                          : 'border-cyan-500/25 bg-cyan-500/5'
                      }`}
                    >
                      <div className="text-[11px] font-bold uppercase text-slate-400">{ind.category}</div>
                      <div className="text-sm font-semibold mt-0.5">{ind.title}</div>
                      <div className="text-xs mt-1" style={{ color: 'var(--cs-text-muted)' }}>{ind.evidence}</div>
                    </div>
                  ))}
                </div>
              )}
            </GlassCard>

            <GlassCard className="space-y-4">
              {result.extractedUrls.length > 0 && (
                <div>
                  <h3 className="text-sm font-bold mb-2 flex items-center gap-2">
                    <Link2 className="w-4 h-4 text-cyan-400" /> Embedded URLs (do NOT click blindly)
                  </h3>
                  <div className="space-y-1.5">
                    {result.extractedUrls.map((u) => (
                      <div key={u} className="font-mono text-xs p-2 rounded-lg bg-slate-500/10 break-all">{u}</div>
                    ))}
                  </div>
                </div>
              )}
              <div>
                <h3 className="text-sm font-bold mb-2">Recommended Actions</h3>
                <ul className="space-y-1.5 text-xs" style={{ color: 'var(--cs-text-muted)' }}>
                  {result.recommendations.map((r) => (
                    <li key={r}>• {r}</li>
                  ))}
                </ul>
              </div>
              <p className="text-[11px] text-slate-400 border-t border-slate-500/15 pt-3">{result.disclaimer}</p>
            </GlassCard>
          </div>
        </div>
      )}
    </div>
  );
}
