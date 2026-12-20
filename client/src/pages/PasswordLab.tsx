import { useMemo, useState } from 'react';
import {
  KeyRound,
  Eye,
  EyeOff,
  Copy,
  RefreshCw,
  ShieldCheck,
  Plus,
  Trash2,
  CheckCircle2,
  XCircle,
  Lock,
} from 'lucide-react';
import {
  analyzePasswordLocal,
  generateMemorablePassphrase,
  generateSecurePassword,
  runLocalPasswordAudit,
} from '../lib/password';
import { Banner, Button, GlassCard, Input, PageHeader } from '../components/ui';
import { useToast } from '../contexts/ToastContext';
import { apiRequest } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import type { User } from '../types';

type Tab = 'analyzer' | 'generator' | 'audit';

const CATEGORY_META = {
  weak: { label: 'WEAK', color: 'text-red-400', bar: 'bg-red-500' },
  medium: { label: 'MEDIUM', color: 'text-amber-400', bar: 'bg-amber-500' },
  strong: { label: 'STRONG', color: 'text-cyan-400', bar: 'bg-cyan-500' },
  'very-strong': { label: 'VERY STRONG', color: 'text-emerald-400', bar: 'bg-emerald-500' },
};

export function PasswordLab() {
  const toast = useToast();
  const { setUser } = useAuth();
  const [tab, setTab] = useState<Tab>('analyzer');

  // Analyzer state (strictly local memory)
  const [pw, setPw] = useState('');
  const [showPw, setShowPw] = useState(false);
  const analysis = useMemo(() => analyzePasswordLocal(pw), [pw]);

  // Generator state
  const [genMode, setGenMode] = useState<'random' | 'passphrase'>('random');
  const [length, setLength] = useState(18);
  const [upper, setUpper] = useState(true);
  const [lower, setLower] = useState(true);
  const [numbers, setNumbers] = useState(true);
  const [symbols, setSymbols] = useState(true);
  const [excludeSimilar, setExcludeSimilar] = useState(true);
  const [wordCount, setWordCount] = useState(5);
  const [separator, setSeparator] = useState('-');
  const [batchCount, setBatchCount] = useState(3);
  const [generated, setGenerated] = useState<string[]>(() => [
    generateSecurePassword({ length: 18, upper: true, lower: true, numbers: true, symbols: true, excludeSimilar: true }),
  ]);

  // Local Audit state (never persisted anywhere)
  const [auditEntries, setAuditEntries] = useState<Array<{ id: string; label: string; value: string }>>([
    { id: '1', label: 'Primary Email', value: '' },
    { id: '2', label: 'Banking Account', value: '' },
    { id: '3', label: 'Social Media', value: '' },
  ]);
  const [savingMeta, setSavingMeta] = useState(false);
  const auditResult = useMemo(() => runLocalPasswordAudit(auditEntries), [auditEntries]);

  const handleGenerate = () => {
    const list: string[] = [];
    for (let i = 0; i < batchCount; i++) {
      if (genMode === 'random') {
        const res = generateSecurePassword({ length, upper, lower, numbers, symbols, excludeSimilar });
        if (!res) {
          toast.error('Select at least one character type.');
          return;
        }
        list.push(res);
      } else {
        list.push(generateMemorablePassphrase(wordCount, separator, true, true));
      }
    }
    setGenerated(list);
  };

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Copied to clipboard.');
    } catch {
      toast.error('Clipboard copy blocked by browser.');
    }
  };

  const saveAuditMetadataOnly = async () => {
    if (auditResult.items.length === 0) {
      toast.warning('Enter at least one password to audit before saving the score summary.');
      return;
    }
    setSavingMeta(true);
    try {
      // ONLY metadata (score/category/counts/boolean) is sent — NEVER passwords!
      const res = await apiRequest<{ user: User }>('/auth/password-audit-summary', {
        method: 'POST',
        body: {
          strengthCategory: auditResult.worstCategory,
          score: auditResult.averageScore,
          issuesCount: auditResult.totalIssues,
          reusedDetected: auditResult.reusedCount > 0,
        },
      });
      setUser(res.user);
      toast.success('Audit summary score saved to dashboard (no passwords were sent or stored).');
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSavingMeta(false);
    }
  };

  const catMeta = CATEGORY_META[analysis.category];

  return (
    <div>
      <PageHeader
        title="Password Security Lab"
        description="Advanced analyzer, CSPRNG password/passphrase generator, and local-only reuse audit."
        icon={<KeyRound className="w-5 h-5" />}
      />

      <Banner tone="success" title="100% Local Browser Processing" className="mb-5">
        <span className="inline-flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5" />
          Passwords entered here stay strictly in browser memory. They are never transmitted to the server or saved in localStorage.
        </span>
      </Banner>

      {/* Tabs */}
      <div className="flex gap-2 mb-5 overflow-x-auto pb-1">
        {(
          [
            ['analyzer', 'Strength Analyzer'],
            ['generator', 'Smart Generator'],
            ['audit', 'Password Audit & Reuse'],
          ] as Array<[Tab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-4 py-2 rounded-xl text-sm font-semibold whitespace-nowrap transition-all cursor-pointer ${
              tab === key
                ? 'bg-gradient-to-r from-cyan-500/20 to-blue-500/20 border border-cyan-500/40 text-cyan-400'
                : 'border border-slate-500/20 hover:bg-slate-500/10'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: ANALYZER */}
      {tab === 'analyzer' && (
        <div className="grid lg:grid-cols-3 gap-5">
          <GlassCard className="lg:col-span-2 space-y-5">
            <div>
              <label className="text-xs font-semibold block mb-1.5">Test Password (analyzed locally in real time)</label>
              <div className="relative">
                <Input
                  type={showPw ? 'text' : 'password'}
                  value={pw}
                  onChange={(e) => setPw(e.target.value)}
                  placeholder="Type or paste a password to analyze..."
                  autoComplete="off"
                  className="pr-11 font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((s) => !s)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-cyan-400 cursor-pointer"
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                >
                  {showPw ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-semibold">
                  Strength: <span className={catMeta.color}>{pw ? catMeta.label : '—'}</span>
                </span>
                <span className="font-mono font-bold">{analysis.score}/100 · {analysis.estimatedEntropyBits} bits</span>
              </div>
              <div className="w-full h-3 rounded-full bg-slate-500/20 overflow-hidden">
                <div className={`h-full rounded-full transition-all duration-300 ${catMeta.bar}`} style={{ width: `${analysis.score}%` }} />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              {[
                { ok: analysis.length >= 12, label: `Length (${analysis.length})` },
                { ok: analysis.hasUpper, label: 'Uppercase A-Z' },
                { ok: analysis.hasLower, label: 'Lowercase a-z' },
                { ok: analysis.hasNumber, label: 'Numbers 0-9' },
                { ok: analysis.hasSymbol, label: 'Symbols !@#' },
                { ok: !analysis.isCommon, label: 'Not Common' },
                { ok: !analysis.hasSequentialPattern && !analysis.hasKeyboardWalk, label: 'No Sequences' },
                { ok: !analysis.hasRepeatedChars, label: 'No Repeats' },
              ].map((check) => (
                <div
                  key={check.label}
                  className={`flex items-center gap-2 p-2.5 rounded-xl border ${
                    pw
                      ? check.ok
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                        : 'border-red-500/30 bg-red-500/10 text-red-300'
                      : 'border-slate-500/20 text-slate-400'
                  }`}
                >
                  {check.ok && pw ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> : <XCircle className="w-3.5 h-3.5 shrink-0 opacity-60" />}
                  <span className="truncate font-medium">{check.label}</span>
                </div>
              ))}
            </div>

            {analysis.issues.length > 0 && (
              <div className="p-3.5 rounded-xl border border-red-500/30 bg-red-500/5">
                <div className="text-xs font-bold uppercase text-red-400 mb-1.5">Detected Weaknesses</div>
                <ul className="space-y-1 text-xs" style={{ color: 'var(--cs-text-muted)' }}>
                  {analysis.issues.map((i) => (
                    <li key={i}>• {i}</li>
                  ))}
                </ul>
              </div>
            )}
          </GlassCard>

          <GlassCard className="space-y-4">
            <div>
              <div className="text-xs uppercase font-bold text-slate-400">Estimated Offline Crack Time</div>
              <div className={`text-2xl font-extrabold mt-1 ${catMeta.color}`}>{analysis.crackTimeDisplay}</div>
              <p className="text-[11px] leading-relaxed mt-2" style={{ color: 'var(--cs-text-subtle)' }}>
                {analysis.crackTimeAssumptions}
              </p>
            </div>
            <div className="border-t border-slate-500/15 pt-4">
              <div className="text-xs font-bold uppercase text-cyan-400 mb-2">Improvement Suggestions</div>
              {analysis.suggestions.length === 0 ? (
                <p className="text-xs text-emerald-400">Excellent structure! Store it uniquely in a password manager.</p>
              ) : (
                <ul className="space-y-1.5 text-xs" style={{ color: 'var(--cs-text-muted)' }}>
                  {analysis.suggestions.map((s) => (
                    <li key={s}>• {s}</li>
                  ))}
                </ul>
              )}
            </div>
          </GlassCard>
        </div>
      )}

      {/* TAB 2: GENERATOR */}
      {tab === 'generator' && (
        <div className="grid lg:grid-cols-3 gap-5">
          <GlassCard className="space-y-4">
            <div className="flex gap-2">
              <Button variant={genMode === 'random' ? 'primary' : 'secondary'} size="sm" className="flex-1" onClick={() => setGenMode('random')}>
                Random Password
              </Button>
              <Button variant={genMode === 'passphrase' ? 'primary' : 'secondary'} size="sm" className="flex-1" onClick={() => setGenMode('passphrase')}>
                Passphrase
              </Button>
            </div>

            {genMode === 'random' ? (
              <>
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-semibold">Length</span>
                    <span className="font-mono text-cyan-400 font-bold">{length}</span>
                  </div>
                  <input type="range" min={8} max={64} value={length} onChange={(e) => setLength(Number(e.target.value))} className="w-full accent-cyan-400" />
                </div>
                <div className="space-y-2 text-sm">
                  {[
                    ['Uppercase (A–Z)', upper, setUpper],
                    ['Lowercase (a–z)', lower, setLower],
                    ['Numbers (0–9)', numbers, setNumbers],
                    ['Symbols (!@#$)', symbols, setSymbols],
                    ['Exclude similar (I, l, 1, O, 0)', excludeSimilar, setExcludeSimilar],
                  ].map(([label, val, setter]) => (
                    <label key={label as string} className="flex items-center justify-between gap-2 cursor-pointer text-xs">
                      <span>{label as string}</span>
                      <input type="checkbox" checked={val as boolean} onChange={(e) => (setter as any)(e.target.checked)} className="w-4 h-4 accent-cyan-400" />
                    </label>
                  ))}
                </div>
              </>
            ) : (
              <>
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-semibold">Words</span>
                    <span className="font-mono text-cyan-400 font-bold">{wordCount}</span>
                  </div>
                  <input type="range" min={3} max={8} value={wordCount} onChange={(e) => setWordCount(Number(e.target.value))} className="w-full accent-cyan-400" />
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Separator</label>
                  <Input value={separator} maxLength={3} onChange={(e) => setSeparator(e.target.value || '-')} />
                </div>
              </>
            )}

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-semibold">Generate Count</span>
                <span className="font-mono text-cyan-400 font-bold">{batchCount}</span>
              </div>
              <input type="range" min={1} max={10} value={batchCount} onChange={(e) => setBatchCount(Number(e.target.value))} className="w-full accent-cyan-400" />
            </div>

            <Button onClick={handleGenerate} className="w-full">
              <RefreshCw className="w-4 h-4" /> Generate Secure Output
            </Button>
          </GlassCard>

          <GlassCard className="lg:col-span-2 space-y-3">
            <h2 className="text-sm font-bold">Generated Output (Web Crypto CSPRNG)</h2>
            <p className="text-xs" style={{ color: 'var(--cs-text-subtle)' }}>
              Uses <code className="px-1 rounded bg-slate-500/15">crypto.getRandomValues()</code> with rejection sampling for unbiased randomness.
            </p>
            <div className="space-y-2.5 mt-3">
              {generated.map((item, idx) => {
                const a = analyzePasswordLocal(item);
                const m = CATEGORY_META[a.category];
                return (
                  <div key={`${item}-${idx}`} className="p-3.5 rounded-xl border border-slate-500/20 bg-slate-500/5 flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="font-mono text-sm break-all select-all">{item}</div>
                      <div className="text-[11px] mt-1 flex items-center gap-3">
                        <span className={`font-bold ${m.color}`}>{m.label}</span>
                        <span className="text-slate-400">{a.estimatedEntropyBits} bits · {a.crackTimeDisplay}</span>
                      </div>
                    </div>
                    <Button variant="secondary" size="sm" onClick={() => copyText(item)}>
                      <Copy className="w-3.5 h-3.5" /> Copy
                    </Button>
                  </div>
                );
              })}
            </div>
          </GlassCard>
        </div>
      )}

      {/* TAB 3: LOCAL AUDIT */}
      {tab === 'audit' && (
        <div className="space-y-4">
          <GlassCard>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-sm font-bold">Local Multi-Password Reuse &amp; Pattern Audit</h2>
                <p className="text-xs" style={{ color: 'var(--cs-text-muted)' }}>
                  Compare passwords you use across accounts to spot reuse and weak patterns entirely in browser memory.
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  setAuditEntries((prev) => [...prev, { id: String(Date.now()), label: `Account ${prev.length + 1}`, value: '' }])
                }
              >
                <Plus className="w-3.5 h-3.5" /> Add Slot
              </Button>
            </div>

            <div className="space-y-2.5">
              {auditEntries.map((entry) => (
                <div key={entry.id} className="grid sm:grid-cols-12 gap-2 items-center">
                  <Input
                    className="sm:col-span-4"
                    placeholder="Account label (e.g. Email)"
                    value={entry.label}
                    onChange={(e) =>
                      setAuditEntries((prev) => prev.map((x) => (x.id === entry.id ? { ...x, label: e.target.value } : x)))
                    }
                  />
                  <Input
                    type="password"
                    className="sm:col-span-7 font-mono"
                    placeholder="Password (local memory only)"
                    value={entry.value}
                    onChange={(e) =>
                      setAuditEntries((prev) => prev.map((x) => (x.id === entry.id ? { ...x, value: e.target.value } : x)))
                    }
                  />
                  <button
                    type="button"
                    className="sm:col-span-1 p-2 rounded-xl hover:bg-red-500/15 text-red-400 flex justify-center cursor-pointer"
                    onClick={() => setAuditEntries((prev) => prev.filter((x) => x.id !== entry.id))}
                    aria-label="Remove entry"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </GlassCard>

          {auditResult.items.length > 0 && (
            <GlassCard>
              <div className="grid sm:grid-cols-4 gap-3 mb-4">
                <div className="p-3 rounded-xl bg-slate-500/10">
                  <div className="text-[11px] uppercase text-slate-400">Avg Score</div>
                  <div className="text-xl font-bold text-cyan-400">{auditResult.averageScore}/100</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-500/10">
                  <div className="text-[11px] uppercase text-slate-400">Weak Count</div>
                  <div className={`text-xl font-bold ${auditResult.weakCount > 0 ? 'text-red-400' : 'text-emerald-400'}`}>{auditResult.weakCount}</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-500/10">
                  <div className="text-[11px] uppercase text-slate-400">Reused Passwords</div>
                  <div className={`text-xl font-bold ${auditResult.reusedCount > 0 ? 'text-red-400' : 'text-emerald-400'}`}>{auditResult.reusedCount}</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-500/10 flex items-center justify-center">
                  <Button size="sm" loading={savingMeta} onClick={saveAuditMetadataOnly}>
                    <ShieldCheck className="w-3.5 h-3.5" /> Save Score Only
                  </Button>
                </div>
              </div>

              <div className="space-y-2.5">
                {auditResult.items.map((item) => {
                  const m = CATEGORY_META[item.analysis.category];
                  return (
                    <div key={item.label} className="p-3 rounded-xl border border-slate-500/20 bg-slate-500/5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-sm">{item.label}</span>
                        <span className={`text-xs font-bold ${m.color}`}>{m.label} ({item.analysis.score}/100)</span>
                      </div>
                      {item.reusedWith.length > 0 && (
                        <div className="text-xs text-red-400 mt-1 font-medium">
                          Reuse detected: matches {item.reusedWith.join(', ')}. Use unique passwords for every account.
                        </div>
                      )}
                      {item.analysis.issues.length > 0 && (
                        <div className="text-xs mt-1 text-slate-400">{item.analysis.issues.join(' • ')}</div>
                      )}
                    </div>
                  );
                })}
              </div>
            </GlassCard>
          )}
        </div>
      )}
    </div>
  );
}
