// Сервер нужен ради двух вещей: отдать страницу и прочитать RSS, который браузеру закрыт правилами CORS.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createNewsService, readSample } from './server/news.js';

const PUBLIC = fileURLToPath(new URL('./public', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
};
const HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  // Картинки приходят с сайтов изданий, всё остальное — только своё.
  'content-security-policy': "default-src 'self'; img-src 'self' https: http: data:; style-src 'self' 'unsafe-inline'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
};

function sendJson(res, status, body) {
  res.writeHead(status, { ...HEADERS, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function sendFile(res, pathname) {
  const file = normalize(join(PUBLIC, pathname === '/' ? 'index.html' : pathname));
  if (!file.startsWith(PUBLIC + sep)) return sendJson(res, 404, { error: 'Не найдено' });
  try {
    const body = await readFile(file);
    res.writeHead(200, { ...HEADERS, 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(body);
  } catch {
    sendJson(res, 404, { error: 'Не найдено' });
  }
}

export function createApp({ mode = 'live', getNews = createNewsService({ mode }) } = {}) {
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (req.method !== 'GET') return sendJson(res, 405, { error: 'Только чтение' });
      if (url.pathname === '/api/news') {
        const news = await getNews({ refresh: url.searchParams.has('refresh') });
        return sendJson(res, news.items.length ? 200 : 502, news);
      }
      if (url.pathname === '/api/news/sample') return sendJson(res, 200, await readSample());
      await sendFile(res, decodeURIComponent(url.pathname));
    } catch (error) {
      console.error(error);
      if (!res.headersSent) sendJson(res, error instanceof URIError ? 400 : 500, { error: 'Не удалось обработать запрос' });
    }
  });
}

if (process.argv[1] && (import.meta.url === pathToFileURL(process.argv[1]).href || process.argv[1].endsWith('run-with-mode.mjs'))) {
  const mode = process.env.NEWS_MODE ?? 'live';
  const port = Number(process.env.PORT ?? 3210);
  createApp({ mode }).listen(port, () => console.log(`Отрывной: http://localhost:${port}  (новости: ${mode})`));
}
