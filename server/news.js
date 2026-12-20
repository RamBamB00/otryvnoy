// Сбор новостей. Ленты независимы: сбой одной не мешает остальным и виден в ответе.
import { readFile } from 'node:fs/promises';
import { FEEDS } from './feeds.js';
import { parseFeed } from './rss.js';

const TIMEOUT_MS = 8_000;
const CACHE_MS = 10 * 60_000;
const MIN_REFRESH_MS = 20_000; // ручное обновление не чаще, чтобы не нагружать чужие сайты
const PER_FEED = 15;
const MAX_AGE_MS = 14 * 24 * 3_600_000;
const SAMPLE_FILE = new URL('../data/news-sample.json', import.meta.url);

async function fetchFeed(feed, fetchImpl) {
  const response = await fetchImpl(feed.url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { 'user-agent': 'OtryvnoyRSS/1.0' },
  });
  if (!response.ok) throw new Error(`ответ ${response.status}`);
  const items = parseFeed(await response.text(), feed);
  if (!items.length) throw new Error('в ленте нет новостей');
  return items;
}

const reason = (error) => {
  if (error.name === 'TimeoutError') return `нет ответа за ${TIMEOUT_MS / 1000} с`;
  return error.message === 'fetch failed' ? 'нет соединения' : error.message;
};

/** Одна новость может прийти дважды под разными адресами, поэтому сверяем и заголовок. */
function dedupe(items) {
  const seen = new Set();
  return items.filter((item) => {
    const title = item.title.toLowerCase();
    if (seen.has(item.id) || seen.has(title)) return false;
    seen.add(item.id).add(title);
    return true;
  });
}

export async function collectNews({ feeds = FEEDS, fetchImpl = fetch, now = Date.now() } = {}) {
  const results = await Promise.allSettled(feeds.map((feed) => fetchFeed(feed, fetchImpl)));
  const sources = results.map((r, i) => ({
    name: feeds[i].name,
    ok: r.status === 'fulfilled',
    error: r.status === 'rejected' ? reason(r.reason) : null,
  }));
  const items = results.flatMap((r) => {
    if (r.status === 'rejected') return [];
    return r.value
      .filter((item) => now - Date.parse(item.publishedAt) < MAX_AGE_MS)
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
      .slice(0, PER_FEED);
  });
  return { mode: 'live', fetchedAt: new Date(now).toISOString(), items: dedupe(items), sources };
}

export const readSample = async () => ({ ...JSON.parse(await readFile(SAMPLE_FILE, 'utf8')), mode: 'sample' });

/** Служба с кэшем в памяти. mode: live — настоящие ленты, sample — снимок из репозитория, fail — имитация сбоя. */
export function createNewsService({ mode = 'live', collect = collectNews, clock = Date.now } = {}) {
  let cached = null;
  let cachedAt = 0;
  let pending = null;

  return async function getNews({ refresh = false } = {}) {
    if (mode === 'sample') return readSample();
    if (mode === 'fail') {
      const sources = FEEDS.map(({ name }) => ({ name, ok: false, error: 'имитация сбоя (NEWS_MODE=fail)' }));
      return { mode: 'live', fetchedAt: new Date(clock()).toISOString(), items: [], sources };
    }
    const age = clock() - cachedAt;
    if (cached && age < (refresh ? MIN_REFRESH_MS : CACHE_MS)) return cached;
    pending ??= collect().finally(() => { pending = null; });
    const news = await pending;
    if (news.items.length) {
      cached = news;
      cachedAt = clock();
    }
    return news;
  };
}
