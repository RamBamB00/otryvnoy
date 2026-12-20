import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFeed, plainText, safeUrl } from '../server/rss.js';
import { collectNews, createNewsService, readSample } from '../server/news.js';
import { TOPICS } from '../public/lib/topics.js';
import { createApp } from '../server.js';

const feed = { id: 'x', name: 'Икс', topic: 'kz', url: 'https://x.test/rss', sections: { world_news: 'world', Футбол: 'sport' } };
const rss = (...items) => `<?xml version="1.0"?><rss><channel><title>Лента</title>${items.map((i) => `<item>${i}</item>`).join('')}</channel></rss>`;
const entry = (n, { date = 'Sun, 20 Dec 2026 10:00:00 GMT', path = 'a' } = {}) =>
  `<title>Новость ${n}</title><link>https://x.test/${path}/${n}</link><pubDate>${date}</pubDate>`;
const NOW = Date.parse('2026-12-20T12:00:00Z');

test('разбор: CDATA, сущности, метки utm, картинка, рубрика', () => {
  const [item] = parseFeed(rss(`
    <title><![CDATA[«Ёлка» & <b>огни</b>]]></title>
    <link>https://x.test/a/1?utm_source=rss&amp;id=7</link>
    <pubDate>Sun, 20 Dec 2026 19:00:00 +0500</pubDate>
    <category domain="t">Футбол</category>
    <description>&lt;p&gt;Текст &amp;laquo;в кавычках&amp;raquo;&lt;/p&gt;</description>
    <enclosure
      url="https://x.test/i.jpg?a=1&amp;b=2" length="1" type="image/jpeg"/>`), feed);
  assert.equal(item.title, '«Ёлка» & огни');
  assert.equal(item.link, 'https://x.test/a/1?id=7');
  assert.equal(item.publishedAt, '2026-12-20T14:00:00.000Z');
  assert.equal(item.summary, 'Текст «в кавычках»');
  assert.equal(item.image, 'https://x.test/i.jpg?a=1&b=2');
  assert.equal(item.topic, 'sport');
});

test('тема берётся из раздела адреса, иначе из ленты', () => {
  const items = parseFeed(rss(entry(1, { path: 'world_news' }), entry(2)), feed);
  assert.deepEqual(items.map((i) => i.topic), ['world', 'kz']);
});

test('записи без даты или с опасной ссылкой пропускаются', () => {
  const bad = '<title>Плохая</title><link>javascript:alert(1)</link><pubDate>Sun, 20 Dec 2026 10:00:00 GMT</pubDate>';
  assert.equal(parseFeed(rss(bad, '<title>Без даты</title><link>https://x.test/1</link>'), feed).length, 0);
  assert.equal(safeUrl('data:text/html,1'), null);
  assert.equal(plainText('<style>a{}</style>Привет<br>мир'), 'Привет мир');
});

const respond = (body, status = 200) => async () => new Response(body, { status });

test('сбой одной ленты виден, остальные новости остаются', async () => {
  const feeds = [feed, { ...feed, name: 'Игрек', url: 'https://y.test/rss' }, { ...feed, name: 'Зет', url: 'https://z.test/rss' }];
  const fetchImpl = async (url) => {
    if (url.includes('y.test')) return respond('нет', 503)();
    if (url.includes('z.test')) throw new TypeError('fetch failed');
    return respond(rss(entry(1), entry(1), entry(2, { date: 'Sun, 01 Nov 2026 10:00:00 GMT' })))();
  };
  const news = await collectNews({ feeds, fetchImpl, now: NOW });
  assert.equal(news.items.length, 1, 'повтор и старая новость убраны');
  assert.deepEqual(news.sources.map((s) => s.error), [null, 'ответ 503', 'нет соединения']);
});

test('кэш: повторный запрос не идёт в сеть, сбой не кэшируется', async () => {
  let calls = 0;
  let now = 1_000_000;
  let items = [];
  const getNews = createNewsService({ collect: async () => { calls += 1; return { items, sources: [] }; }, clock: () => now });
  await getNews();
  items = [{ id: 1 }];
  await getNews();
  await getNews();
  assert.equal(calls, 2);
  await getNews({ refresh: true });
  assert.equal(calls, 2, 'слишком частое ручное обновление');
  now += 21_000;
  await getNews({ refresh: true });
  assert.equal(calls, 3);
});

test('снимок в репозитории: реальные ссылки, все темы известны', async () => {
  const sample = await readSample();
  assert.equal(sample.mode, 'sample');
  assert.ok(sample.items.length >= 50);
  assert.ok(sample.items.every((i) => safeUrl(i.link) && TOPICS[i.topic] && i.source && i.title));
});

test('сервер: страница, 502 при общем сбое, снимок, выход за папку', async (t) => {
  const server = createApp({ mode: 'fail' }).listen(0);
  t.after(() => server.close());
  const base = `http://localhost:${server.address().port}`;
  const page = await fetch(base);
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type'), /html/);
  const news = await fetch(`${base}/api/news`);
  assert.equal(news.status, 502);
  assert.ok((await news.json()).sources.every((s) => !s.ok));
  assert.equal((await fetch(`${base}/api/news/sample`)).status, 200);
  assert.equal((await fetch(`${base}/..%2fpackage.json`)).status, 404);
  assert.equal((await fetch(`${base}/%E0%A4%A`)).status, 400);
});
