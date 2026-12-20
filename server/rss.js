// Небольшой разбор RSS 2.0. Полноценный XML-парсер не нужен: берём только известные поля новости.
const NAMED = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  laquo: '«', raquo: '»', mdash: '—', ndash: '–', hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', bdquo: '„', shy: '', deg: '°', euro: '€',
};

const codePoint = (code, fallback) => (code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : fallback);

export const decodeEntities = (text) =>
  text.replace(/&(?:#x([\da-f]+)|#(\d+)|([a-z]+));/gi, (all, hex, dec, name) => {
    if (hex) return codePoint(parseInt(hex, 16), all);
    if (dec) return codePoint(Number(dec), all);
    return NAMED[name.toLowerCase()] ?? all;
  });

/** Содержимое тега: CDATA берётся как есть, в обычном тексте раскрываются сущности. */
const content = (raw) =>
  raw.split(/(<!\[CDATA\[[\s\S]*?\]\]>)/).map((part) => (part.startsWith('<![CDATA[') ? part.slice(9, -3) : decodeEntities(part))).join('').trim();

const tags = (xml, name) => [...xml.matchAll(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'gi'))].map((m) => content(m[1]));
const tag = (xml, name) => tags(xml, name)[0] ?? '';

/** Разметка → обычный текст одной строкой. */
export const plainText = (html) =>
  decodeEntities(html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

const shorten = (text, max) => (text.length <= max ? text : `${text.slice(0, max).replace(/\s+\S*$/, '')}…`);

/** Пропускаем только http(s): адрес из ленты попадает в ссылку на странице. */
export function safeUrl(value, { dropUtm = false } = {}) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (dropUtm) for (const key of [...url.searchParams.keys()]) if (key.startsWith('utm_')) url.searchParams.delete(key);
    return url.href;
  } catch {
    return null;
  }
}

function image(xml) {
  for (const [element] of xml.matchAll(/<(?:enclosure|media:content|media:thumbnail)\s[^>]*>/gi)) {
    const type = /\stype\s*=\s*["']([^"']+)/i.exec(element)?.[1] ?? 'image/';
    const url = /\surl\s*=\s*["']([^"']+)/i.exec(element)?.[1];
    if (url && type.startsWith('image/')) return safeUrl(decodeEntities(url));
  }
  return null;
}

function topicOf(feed, link, categories) {
  const section = new URL(link).pathname.split('/')[1];
  const key = [section, ...categories].find((name) => Object.hasOwn(feed.sections ?? {}, name));
  return key ? feed.sections[key] : feed.topic;
}

/** Новости одной ленты. Записи без заголовка, ссылки или даты пропускаются. */
export function parseFeed(xml, feed) {
  const items = [];
  for (const [, body] of xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)) {
    const title = plainText(tag(body, 'title'));
    const link = safeUrl(tag(body, 'link'), { dropUtm: true });
    const published = Date.parse(tag(body, 'pubDate'));
    if (!title || !link || Number.isNaN(published)) continue;
    const categories = tags(body, 'category').map(plainText);
    items.push({
      id: link,
      title,
      link,
      source: feed.name,
      topic: topicOf(feed, link, categories),
      summary: shorten(plainText(tag(body, 'description')), 220),
      tags: categories.slice(0, 8),
      image: image(body),
      publishedAt: new Date(published).toISOString(),
    });
  }
  return items;
}
