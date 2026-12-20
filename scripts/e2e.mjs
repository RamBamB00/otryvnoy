// Проходит сценарий «Как проверить» из задания в настоящем браузере и снимает скриншоты в docs/screenshots.
// Нужен установленный Chrome или Edge; другой путь можно передать через CHROME_PATH. Зависимостей нет.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { createApp } from '../server.js';

const BROWSERS = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
];
const executable = BROWSERS.find((path) => path && existsSync(path));
if (!executable) throw new Error('Не найден Chrome или Edge. Укажите путь в CHROME_PATH.');

const listen = (mode) => new Promise((resolve) => {
  const server = createApp({ mode }).listen(0, () => resolve({ server, url: `http://localhost:${server.address().port}/` }));
});
const until = async (check, what, timeout = 20_000) => {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const value = await check();
    if (value) return value;
    await new Promise((r) => setTimeout(r, 60));
  }
  throw new Error(`Не дождались: ${what}`);
};

const userData = await mkdtemp(join(tmpdir(), 'otryvnoy-'));
const chrome = spawn(executable, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${userData}`, '--no-first-run', '--hide-scrollbars', '--force-prefers-reduced-motion', 'about:blank'], { stdio: 'ignore' });
const main = await listen(process.env.NEWS_MODE ?? 'live');
const broken = await listen('fail');

try {
  const portFile = join(userData, 'DevToolsActivePort');
  const port = await until(async () => (await readFile(portFile, 'utf8').catch(() => '')).split('\n')[0], 'запуск браузера');
  const target = await until(async () => (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'), 'вкладка');
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });

  let nextId = 0;
  const waiting = new Map();
  const problems = [];
  socket.onmessage = ({ data }) => {
    const { id, method, params, result, error } = JSON.parse(data);
    if (id) return error ? waiting.get(id).reject(new Error(error.message)) : waiting.get(id).resolve(result);
    if (method === 'Runtime.exceptionThrown') problems.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
    if (method === 'Log.entryAdded' && params.entry.source === 'security') problems.push(params.entry.text);
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    nextId += 1;
    waiting.set(nextId, { resolve, reject });
    socket.send(JSON.stringify({ id: nextId, method, params }));
  });
  const run = async (expression) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(`${exceptionDetails.exception?.description}\n  в: ${expression}`);
    return result.value;
  };
  const size = (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 });
  const click = async (selector) => {
    await until(() => run(`!!document.querySelector(${JSON.stringify(selector)})`), selector);
    await run(`document.querySelector(${JSON.stringify(selector)}).click()`);
  };
  const type = async (selector, text) => {
    await run(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); el.focus(); el.select?.(); })()`);
    await send('Input.insertText', { text });
  };
  const setDate = (value) => run(`document.querySelector('#birth').value = ${JSON.stringify(value)}`);
  const text = (selector) => run(`document.querySelector(${JSON.stringify(selector)})?.innerText ?? ''`);
  const stories = () => run(`[...document.querySelectorAll('.story[data-id]')].map((el) => el.dataset.id)`);
  const newsReady = () => until(async () => (await stories()).length, 'новости');
  const open = async (url) => {
    await send('Page.navigate', { url });
    await until(() => run(`document.readyState === 'complete' && (!document.querySelector('#welcome').hidden || !document.querySelector('#board').hidden)`), 'страница');
  };
  const shot = async (name, { selector, height, viewport } = {}) => {
    await run(`document.querySelector('#toast').classList.remove('visible')`);
    // Ленивые картинки загружаются только рядом с экраном, поэтому перед снимком просим их все.
    await run(`Promise.race([Promise.all([...document.images].map((i) => { i.loading = 'eager'; return i.complete || new Promise((r) => { i.onload = i.onerror = r; }); })), new Promise((r) => setTimeout(r, 6000))]).then(() => true)`);
    const box = viewport ? await run(`({ x: scrollX, y: scrollY, width: innerWidth, height: innerHeight })`) : await run(`(() => { const r = (${selector ? `document.querySelector(${JSON.stringify(selector)})` : 'document.documentElement'}).getBoundingClientRect(); return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height }; })()`);
    const clip = { ...box, height: Math.min(box.height, height ?? Infinity), scale: 1 };
    const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip });
    await writeFile(new URL(`../docs/screenshots/${name}.png`, import.meta.url), Buffer.from(data, 'base64'));
  };
  const step = async (name, action) => {
    await action();
    assert.deepEqual(problems, [], 'ошибки в консоли');
    console.log(`  ✓ ${name}`);
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  await size(1360, 900);

  await step('первый запуск: неверная дата отклоняется, верная открывает календарь', async () => {
    await open(main.url);
    await click('#profile-form [type=submit]');
    assert.match(await text('#birth-error'), /полностью/);
    await setDate('2999-01-01');
    await click('#profile-form [type=submit]');
    assert.match(await text('#birth-error'), /не наступила/);
    await setDate('2003-04-12');
    await type('#name', 'Алия');
    await type('#keywords', 'ИИ, ии');
    for (const topic of ['science', 'film']) await click(`input[value=${topic}]`);
    await run(`document.querySelector('#birth-error').textContent = ''; document.querySelector('#birth').removeAttribute('aria-invalid')`);
    await shot('01-profile');
    await click('#profile-form [type=submit]');
    const leaf = await text('#leaf');
    assert.match(leaf, /Алия, \d+ (год|года|лет)/);
    assert.match(leaf, /Овен/);
    await newsReady();
  });

  await step('привычка: добавление, отметка, привязка к дню, перезагрузка', async () => {
    for (const habit of ['Чтение 20 минут', 'Прогулка', 'Стакан воды']) {
      await type('#habit-name', habit);
      await click('#add-habit button');
    }
    await type('#habit-name', 'прогулка');
    await click('#add-habit button');
    assert.match(await text('#habit-error'), /уже есть/);
    await run(`document.querySelector('#add-habit').reset(); document.querySelector('#habit-error').textContent = ''`);
    const box = (n) => `.habit:nth-child(${n}) input`;
    const checked = (n) => run(`document.querySelector('${box(n)}').checked`);
    await click(box(1));
    await click(box(2));
    await click('[data-key=prev]');
    assert.equal(await checked(1), false, 'вчера отметки нет');
    await click(box(1));
    for (let i = 0; i < 3; i += 1) {
      await click('[data-key=prev]');
      await click(box(1));
      await click(box(i % 2 ? 2 : 3));
    }
    await open(main.url);
    assert.deepEqual([await checked(1), await checked(2), await checked(3)], [true, true, false]);
    assert.match(await text('.habit'), /5 дней подряд/);
    await click('[data-key=next]');
    assert.equal(await run(`document.querySelector('${box(1)}').disabled`), true, 'будущий день нельзя отметить');
    await click('[data-key=today]');
  });

  await step('удаление привычки можно отменить', async () => {
    await click('.habit:nth-child(1) [data-action=delete-habit]');
    assert.equal(await run(`document.querySelectorAll('.habit').length`), 2);
    await click('#toast-action');
    assert.match(await text('.habit'), /5 дней подряд/);
  });

  await step('карта и кубик появляются после действия и сохраняются за днём', async () => {
    assert.equal(await run(`document.querySelectorAll('.card.face, .die').length`), 0);
    await click('#tarot [data-index="2"]');
    const card = await text('#drawn-card');
    await click('[data-action=two-dice]');
    await click('[data-action=roll]');
    await click('[data-action=roll]');
    assert.match(await text('.rolls'), /\d\+\d, \d\+\d/);
    await click('[data-key=next]');
    assert.equal(await run(`document.querySelectorAll('.card.face, .die').length`), 0, 'у другого дня своя карта');
    await open(main.url);
    assert.equal(await text('#drawn-card'), card);
    assert.equal(await run(`document.querySelectorAll('.card.back').length`), 0, 'второй раз тянуть нельзя');
  });

  let original;
  let adapted;
  await step('«интересно» меняет веса и порядок, причина видна', async () => {
    await newsReady();
    original = await stories();
    const reasons = await text('#news-list');
    for (const reason of ['Интерес «Наука»', 'Интерес «Кино»', 'Ваши слова: ИИ', 'Для разнообразия']) assert.ok(reasons.includes(reason), reason);
    const { id, topic } = await run(`(() => { const s = [...document.querySelectorAll('.story[data-id]')].find((el) => !['Наука', 'Кино'].includes(el.querySelector('.meta b').innerText)); return { id: s.dataset.id, topic: s.querySelector('.meta b').innerText }; })()`);
    await click(`[data-key="like-${id}"]`);
    assert.match(await text('#toast'), new RegExp(`«${topic}»: 0 → \\+0,8`));
    await run(`[...document.querySelectorAll('.story[data-id] [data-action=dislike]')].find((el) => el.dataset.id !== ${JSON.stringify(id)}).click()`);
    adapted = await stories();
    assert.notDeepEqual(adapted, original);
    assert.match(await text('#tuning'), /учтено действий: 2/);
    await shot('02-desktop', { height: 2300 });
    await size(1360, 1100);
    await run(`(() => { document.documentElement.style.scrollBehavior = 'auto'; document.querySelector('.story:nth-child(5)').scrollIntoView(); scrollBy(0, -90); document.querySelector('.story:nth-child(5) .why').open = true; })()`);
    await shot('03-adaptation', { viewport: true });
    await size(1360, 900);
  });

  await step('адаптация переживает перезагрузку', async () => {
    await open(main.url);
    await newsReady();
    assert.deepEqual(await stories(), adapted);
  });

  await step('смена интересов пересчитывает подборку', async () => {
    await click('#edit-profile');
    assert.equal(await run(`document.querySelector('#keywords').value`), 'ИИ', 'повтор слова убран');
    for (const topic of ['science', 'film', 'sport']) await click(`#profile-dialog input[value=${topic}]`);
    await click('#profile-form [type=submit]');
    assert.match(await text('#toast'), /подборка пересчитана/);
    const reasons = await text('#news-list');
    assert.ok(reasons.includes('Интерес «Спорт»') && !reasons.includes('Интерес «Кино»'));
    await click('#edit-profile');
    for (const topic of ['science', 'film', 'sport']) await click(`#profile-dialog input[value=${topic}]`);
    await click('#profile-form [type=submit]');
    assert.deepEqual(await stories(), adapted);
  });

  await step('сброс обучения возвращает исходный порядок', async () => {
    await click('[data-action=reset-tuning]');
    assert.deepEqual(await stories(), original);
    assert.match(await text('#tuning'), /пока без ваших отметок/);
  });

  await step('анимации: листок улетает и исчезает, карточки переезжают', async () => {
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    await click('[data-key=next]');
    assert.equal(await run(`document.querySelectorAll('.torn').length`), 1);
    await until(() => run(`document.querySelectorAll('.torn').length === 0`), 'листок исчез');
    await click('[data-key=today]');
    await click('[data-action=roll]');
    await click('.story:nth-child(4) [data-action=dislike]');
    assert.ok(await run(`document.querySelector('#news-list').getAnimations({ subtree: true }).length`) > 0);
    await click('#toast-action');
    await send('Emulation.setEmulatedMedia', { features: [] });
  });

  await step('источники недоступны: сообщение, повтор и подписанный пример', async () => {
    await open(broken.url);
    await setDate('1990-11-05');
    await click('input[value=tech]');
    await click('#profile-form [type=submit]');
    await until(async () => /Ни один источник/.test(await text('#news-head')), 'сообщение об ошибке');
    await run(`document.querySelector('.failed').open = true`);
    await shot('04-sources-down', { selector: '#news' });
    await click('[data-key=refresh]');
    await until(async () => /Ни один источник/.test(await text('#news-head')), 'ошибка после повтора');
    await click('[data-action=sample]');
    await newsReady();
    assert.match(await text('#news-head'), /Это пример/);
  });

  await step('нет горизонтальной прокрутки от 320 до 1920 пикселей', async () => {
    await open(main.url);
    await newsReady();
    for (const width of [320, 375, 560, 768, 820, 1024, 1120, 1360, 1920]) {
      await size(width, 800);
      const extra = await run(`document.documentElement.scrollWidth - document.documentElement.clientWidth`);
      assert.ok(extra <= 0, `при ширине ${width} лишние ${extra} пикселей`);
    }
    await size(390, 844);
    await shot('05-mobile', { height: 3400 });
    await size(820, 1100);
    await shot('06-tablet', { height: 2000 });
  });

  socket.close();
  console.log('Сценарий пройден, скриншоты в docs/screenshots.');
} finally {
  main.server.close();
  broken.server.close();
  const closed = new Promise((resolve) => chrome.once('exit', resolve));
  chrome.kill();
  await closed;
  await rm(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }).catch(() => {});
}
