import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, CheckCircle2, Circle, ArrowRight, RefreshCw } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { SecurityScoreResult, User } from '../types';
import { Banner, Button, GlassCard, PageHeader } from '../components/ui';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';

export function SecurityScore() {
  const { setUser } = useAuth();
  const toast = useToast();
  const [score, setScore] = useState<SecurityScoreResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [toggling, setToggling] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ score: SecurityScoreResult }>('/scans/score');
      setScore(res.score);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const toggleRec = async (id: string, completed: boolean) => {
    setToggling(id);
    try {
      const res = await apiRequest<{ user: User }>('/auth/recommendations', {
        method: 'POST',
        body: { recommendationId: id, completed },
      });
      setUser(res.user);
      await load();
      toast.success(completed ? 'Recommendation marked complete.' : 'Marked incomplete.');
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setToggling(null);
    }
  };

  const ringColor = !score
    ? '#64748b'
    : score.overallScore >= 80
    ? '#10b981'
    : score.overallScore >= 55
    ? '#22d3ee'
    : score.overallScore >= 30
    ? '#f59e0b'
    : '#ef4444';

  return (
    <div>
      <PageHeader
        title="Personal Cybersecurity Score"
        description="Transparent 0–100 hygiene score computed from verified scans and security habits."
        icon={<Award className="w-5 h-5" />}
        actions={
          <Button variant="secondary" size="sm" onClick={load} loading={loading}>
            <RefreshCw className="w-3.5 h-3.5" /> Recalculate
          </Button>
        }
      />

      {score && (
        <div className="space-y-5">
          <div className="grid md:grid-cols-3 gap-4">
            <GlassCard className="flex flex-col items-center justify-center text-center py-7">
              <div className="relative w-36 h-36 flex items-center justify-center">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
                  <circle cx="60" cy="60" r="50" stroke="rgba(148,163,184,0.2)" strokeWidth="10" fill="none" />
                  <circle
                    cx="60"
                    cy="60"
                    r="50"
                    stroke={ringColor}
                    strokeWidth="10"
                    strokeLinecap="round"
                    fill="none"
                    strokeDasharray={`${(score.overallScore / 100) * 314.16} 314.16`}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-3xl font-extrabold">{score.overallScore}</span>
                  <span className="text-[10px] text-slate-400 font-semibold uppercase">out of 100</span>
                </div>
              </div>
              <div className="mt-3 text-sm font-bold" style={{ color: ringColor }}>{score.riskCategory}</div>
              <div className="text-xs text-slate-400 mt-0.5">
                Assessment coverage: {score.confirmedCategories}/{score.totalCategories} categories ({score.coveragePercent}%)
              </div>
            </GlassCard>

            <GlassCard className="md:col-span-2 flex flex-col justify-between gap-4">
              <div>
                <h2 className="text-sm font-bold mb-2">How Your Score Is Calculated</h2>
                <Banner tone="info">{score.methodology}</Banner>
              </div>
              {score.weakAreas.length > 0 && (
                <div>
                  <h3 className="text-xs font-bold uppercase text-amber-400 mb-2">Areas Needing Attention</h3>
                  <ul className="space-y-1 text-xs" style={{ color: 'var(--cs-text-muted)' }}>
                    {score.weakAreas.map((w) => (
                      <li key={w}>• {w}</li>
                    ))}
                  </ul>
                </div>
              )}
            </GlassCard>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {score.categories.map((cat) => {
              const pct = Math.round((cat.earned / cat.max) * 100);
              const barColor =
                cat.status === 'good'
                  ? 'bg-emerald-500'
                  : cat.status === 'warning'
                  ? 'bg-amber-500'
                  : cat.status === 'danger'
                  ? 'bg-red-500'
                  : 'bg-slate-500/40';
              return (
                <GlassCard key={cat.key}>
                  <div className="flex items-center justify-between mb-1">
                    <h3 className="text-sm font-semibold">{cat.label}</h3>
                    <span className="text-xs font-bold text-cyan-400">{cat.earned}/{cat.max}</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-500/20 overflow-hidden mb-2.5">
                    <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${pct}%` }} />
                  </div>
                  <p className="text-xs leading-relaxed mb-3" style={{ color: 'var(--cs-text-muted)' }}>
                    {cat.detail}
                  </p>
                  <Link to={cat.actionLink} className="text-xs font-semibold text-cyan-400 inline-flex items-center gap-1 hover:underline">
                    Open tool <ArrowRight className="w-3 h-3" />
                  </Link>
                </GlassCard>
              );
            })}
          </div>

          <GlassCard>
            <h2 className="text-sm font-bold mb-3">Security Habits Checklist</h2>
            <div className="space-y-2">
              {score.recommendations.map((rec) => (
                <div
                  key={rec.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-500/15 bg-slate-500/5"
                >
                  <button
                    type="button"
                    disabled={toggling === rec.id}
                    onClick={() => toggleRec(rec.id, !rec.completed)}
                    className="flex items-center gap-3 text-left flex-1 cursor-pointer"
                  >
                    {rec.completed ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                    ) : (
                      <Circle className="w-5 h-5 text-slate-500 shrink-0" />
                    )}
                    <span className={`text-sm ${rec.completed ? 'line-through opacity-60' : 'font-medium'}`}>
                      {rec.title}
                    </span>
                  </button>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-slate-500/15 text-slate-400">
                      {rec.priority}
                    </span>
                    <Link to={rec.link} className="text-xs text-cyan-400 hover:underline">Guide</Link>
                  </div>
                </div>
              ))}
            </div>
          </GlassCard>
        </div>
      )}
    </div>
  );
}
