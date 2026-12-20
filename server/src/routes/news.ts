import { Router } from 'express';
import { env } from '../config/env.js';
import { asyncHandler } from '../middleware/error.js';

const router = Router();

interface NewsArticle {
  id: string;
  title: string;
  summary: string;
  url: string;
  source: string;
  category: 'advisory' | 'breach' | 'ai-security' | 'general';
  publishedAt: string | null;
}

const RSS_FEEDS: Array<{ name: string; url: string; defaultCategory: NewsArticle['category'] }> = [
  {
    name: 'CISA Cybersecurity Advisories',
    url: 'https://www.cisa.gov/cybersecurity-advisories/all.xml',
    defaultCategory: 'advisory',
  },
  {
    name: 'The Hacker News',
    url: 'https://feeds.feedburner.com/TheHackersNews',
    defaultCategory: 'general',
  },
  {
    name: 'BleepingComputer',
    url: 'https://www.bleepingcomputer.com/feed/',
    defaultCategory: 'breach',
  },
];

let cache: { fetchedAt: number; articles: NewsArticle[]; sourcesStatus: Array<{ name: string; ok: boolean; error?: string }> } | null = null;
const CACHE_TTL_MS = 15 * 60 * 1000;

function stripHtml(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function categorizeArticle(title: string, summary: string, fallback: NewsArticle['category']): NewsArticle['category'] {
  const hay = `${title} ${summary}`.toLowerCase();
  if (/\b(ai|llm|gpt|model|deepfake|generative|prompt injection|machine learning)\b/.test(hay)) {
    return 'ai-security';
  }
  if (/\b(breach|leak|exposed|stolen|ransomware|compromised|data dump)\b/.test(hay)) {
    return 'breach';
  }
  if (/\b(cve-|advisory|vulnerability|patch|zero-day|flaw|exploit|alert)\b/.test(hay)) {
    return 'advisory';
  }
  return fallback;
}

function parseRssXml(xml: string, sourceName: string, defaultCategory: NewsArticle['category']): NewsArticle[] {
  const items: NewsArticle[] = [];
  const itemMatches = xml.match(/<item[\s\S]*?<\/item>/gi) || [];
  for (const rawItem of itemMatches.slice(0, 12)) {
    const titleMatch = rawItem.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const linkMatch = rawItem.match(/<link[^>]*>([\s\S]*?)<\/link>/i);
    const descMatch = rawItem.match(/<description[^>]*>([\s\S]*?)<\/description>/i);
    const dateMatch = rawItem.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i);

    const title = titleMatch ? stripHtml(titleMatch[1]) : '';
    const link = linkMatch ? stripHtml(linkMatch[1]) : '';
    const summary = descMatch ? stripHtml(descMatch[1]).slice(0, 260) : '';
    const pubRaw = dateMatch ? stripHtml(dateMatch[1]) : '';

    if (!title || !link || !/^https?:\/\//i.test(link)) continue;
    const parsedDate = pubRaw ? new Date(pubRaw) : null;
    const publishedAt =
      parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.toISOString() : null;

    items.push({
      id: Buffer.from(link).toString('base64url').slice(0, 24),
      title,
      summary,
      url: link,
      source: sourceName,
      category: categorizeArticle(title, summary, defaultCategory),
      publishedAt,
    });
  }
  return items;
}

async function fetchFeed(feed: (typeof RSS_FEEDS)[number]) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const resp = await fetch(feed.url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'CYBERSHIELD-NewsAggregator/1.0' },
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const xml = await resp.text();
    return { ok: true as const, articles: parseRssXml(xml, feed.name, feed.defaultCategory) };
  } catch (err) {
    return { ok: false as const, error: (err as Error).message, articles: [] as NewsArticle[] };
  } finally {
    clearTimeout(timer);
  }
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const categoryFilter = typeof req.query.category === 'string' ? req.query.category : 'all';

    if (!cache || Date.now() - cache.fetchedAt > CACHE_TTL_MS) {
      const articles: NewsArticle[] = [];
      const sourcesStatus: Array<{ name: string; ok: boolean; error?: string }> = [];

      // Optional NewsAPI.org integration
      if (env.newsApiKey) {
        try {
          const url = new URL('https://newsapi.org/v2/everything');
          url.searchParams.set('q', 'cybersecurity OR "data breach" OR "zero-day" OR ransomware');
          url.searchParams.set('language', 'en');
          url.searchParams.set('sortBy', 'publishedAt');
          url.searchParams.set('pageSize', '15');
          const resp = await fetch(url.toString(), {
            headers: { 'X-Api-Key': env.newsApiKey },
          });
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          const data = (await resp.json()) as { articles?: Array<any> };
          for (const a of data.articles || []) {
            if (!a.title || !a.url) continue;
            const summary = stripHtml(a.description || '').slice(0, 260);
            articles.push({
              id: Buffer.from(a.url).toString('base64url').slice(0, 24),
              title: a.title,
              summary,
              url: a.url,
              source: a.source?.name || 'NewsAPI',
              category: categorizeArticle(a.title, summary, 'general'),
              publishedAt: a.publishedAt || null,
            });
          }
          sourcesStatus.push({ name: 'NewsAPI.org', ok: true });
        } catch (err) {
          sourcesStatus.push({ name: 'NewsAPI.org', ok: false, error: (err as Error).message });
        }
      }

      // Fetch trusted RSS feeds in parallel
      const results = await Promise.all(RSS_FEEDS.map(fetchFeed));
      results.forEach((result, i) => {
        sourcesStatus.push({
          name: RSS_FEEDS[i].name,
          ok: result.ok,
          ...(result.ok ? {} : { error: result.error }),
        });
        articles.push(...result.articles);
      });

      // Deduplicate by URL and sort by publication date
      const seen = new Set<string>();
      const deduped = articles.filter((a) => {
        if (seen.has(a.url)) return false;
        seen.add(a.url);
        return true;
      });
      deduped.sort((a, b) => {
        const ta = a.publishedAt ? new Date(a.publishedAt).getTime() : 0;
        const tb = b.publishedAt ? new Date(b.publishedAt).getTime() : 0;
        return tb - ta;
      });

      cache = { fetchedAt: Date.now(), articles: deduped, sourcesStatus };
    }

    const filtered =
      categoryFilter === 'all'
        ? cache.articles
        : cache.articles.filter((a) => a.category === categoryFilter);

    res.json({
      success: true,
      available: cache.articles.length > 0,
      fetchedAt: new Date(cache.fetchedAt).toISOString(),
      sourcesStatus: cache.sourcesStatus,
      articles: filtered,
    });
  })
);

export default router;
