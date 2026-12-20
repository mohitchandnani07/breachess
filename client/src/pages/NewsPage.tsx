import { useEffect, useState } from 'react';
import { Newspaper, ExternalLink, RefreshCw, Calendar } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { Banner, Button, EmptyState, GlassCard, PageHeader } from '../components/ui';

interface Article {
  id: string;
  title: string;
  summary: string;
  url: string;
  source: string;
  category: 'advisory' | 'breach' | 'ai-security' | 'general';
  publishedAt: string | null;
}

const CATEGORIES = [
  ['all', 'All Updates'],
  ['advisory', 'Advisories'],
  ['breach', 'Data Breaches'],
  ['ai-security', 'AI Security'],
  ['general', 'General'],
];

export function NewsPage() {
  const [category, setCategory] = useState('all');
  const [articles, setArticles] = useState<Article[]>([]);
  const [sources, setSources] = useState<Array<{ name: string; ok: boolean; error?: string }>>([]);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async (cat: string) => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<{
        articles: Article[];
        sourcesStatus: Array<{ name: string; ok: boolean; error?: string }>;
        fetchedAt: string;
      }>(`/news?category=${encodeURIComponent(cat)}`);
      setArticles(res.articles || []);
      setSources(res.sourcesStatus || []);
      setFetchedAt(res.fetchedAt);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(category);
  }, [category]);

  return (
    <div>
      <PageHeader
        title="Cybersecurity News & Advisories"
        description="Live articles from trusted RSS advisories (CISA, The Hacker News, BleepingComputer) and optional NewsAPI."
        icon={<Newspaper className="w-5 h-5" />}
        actions={
          <Button variant="secondary" size="sm" onClick={() => load(category)} loading={loading}>
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </Button>
        }
      />

      <div className="flex gap-2 mb-5 overflow-x-auto pb-1">
        {CATEGORIES.map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setCategory(key)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer border transition-colors ${
              category === key
                ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-400'
                : 'border-slate-500/20 hover:bg-slate-500/10'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && <Banner tone="danger" className="mb-4">{error}</Banner>}

      {sources.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 mb-4 text-[11px]">
          {sources.map((s) => (
            <span
              key={s.name}
              className={`px-2 py-0.5 rounded-full border ${
                s.ok
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                  : 'border-slate-500/30 bg-slate-500/10 text-slate-400'
              }`}
            >
              {s.name}: {s.ok ? 'Live' : 'Unavailable'}
            </span>
          ))}
          {fetchedAt && <span className="text-slate-500 ml-1">Updated {new Date(fetchedAt).toLocaleTimeString()}</span>}
        </div>
      )}

      {loading ? (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-44 rounded-2xl bg-slate-500/10 animate-pulse" />
          ))}
        </div>
      ) : articles.length === 0 ? (
        <GlassCard>
          <EmptyState
            icon={<Newspaper className="w-6 h-6" />}
            title="No live articles available"
            description="No articles matched this category or external RSS feeds are currently unreachable from this network. CYBERSHIELD never displays fabricated news."
          />
        </GlassCard>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {articles.map((a) => (
            <GlassCard key={a.id} interactive className="flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase mb-2">
                  <span className="text-cyan-400">{a.source}</span>
                  <span className="px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-300 border border-purple-500/25">
                    {a.category}
                  </span>
                </div>
                <h3 className="text-sm font-bold leading-snug line-clamp-3">{a.title}</h3>
                {a.summary && (
                  <p className="text-xs mt-2 line-clamp-3 leading-relaxed" style={{ color: 'var(--cs-text-muted)' }}>
                    {a.summary}
                  </p>
                )}
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-500/15 text-xs">
                <span className="text-slate-400 inline-flex items-center gap-1">
                  <Calendar className="w-3 h-3" />
                  {a.publishedAt ? new Date(a.publishedAt).toLocaleDateString() : 'Date unavailable'}
                </span>
                <a
                  href={a.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-cyan-400 font-semibold inline-flex items-center gap-1 hover:underline"
                >
                  Read <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </GlassCard>
          ))}
        </div>
      )}
    </div>
  );
}
