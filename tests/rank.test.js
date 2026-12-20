import test from 'node:test';
import assert from 'node:assert/strict';
import { PARAMS, applyFeedback, learnWeights, matchesKeyword, rankNews, rankShift, titleWords } from '../public/lib/rank.js';

const NOW = Date.parse('2026-12-20T12:00:00Z');
const at = '2026-12-20T12:00:00Z';
const item = (id, topic, title = `Заголовок ${id}`, extra = {}) => ({
  id, topic, title, source: `src-${topic}`, summary: '', tags: [], publishedAt: '2026-12-20T10:00:00Z', ...extra,
});
const rank = (items, profile = {}, log = []) =>
  rankNews(items, { profile: { interests: [], keywords: [], useAge: false, ...profile }, age: 25, log, now: NOW });
const ids = (ranked) => ranked.map((r) => r.item.id);

test('интерес поднимает свою тему, смена интереса меняет порядок', () => {
  const items = [item('a', 'sport'), item('b', 'science')];
  assert.deepEqual(ids(rank(items, { interests: ['science'] })), ['b', 'a']);
  assert.deepEqual(ids(rank(items, { interests: ['sport'] })), ['a', 'b']);
});

test('счёт новости равен сумме показанных слагаемых', () => {
  const items = [item('a', 'tech', 'Нейросети пишут музыку'), item('b', 'tech'), item('c', 'sport')];
  const log = applyFeedback([], items[0], 'like', at);
  for (const r of rank(items, { interests: ['tech'], keywords: ['нейросеть'], useAge: true }, log)) {
    assert.ok(Math.abs(r.score - r.factors.reduce((s, f) => s + f.value, 0)) < 1e-9);
  }
});

test('«интересно» поднимает тему, «не интересно» опускает новость', () => {
  const items = [item('a', 'sport'), item('b', 'sport'), item('c', 'film'), item('d', 'film')];
  const liked = rank(items, {}, applyFeedback([], items[2], 'like', at));
  assert.equal(liked[0].item.topic, 'film');
  const disliked = rank(items, {}, applyFeedback([], items[0], 'dislike', at));
  assert.equal(ids(disliked).at(-1), 'a');
  assert.equal(disliked[0].item.topic, 'film');
});

test('слова отметки ведут к похожим новостям, но не двигают саму оценённую', () => {
  const items = [item('a', 'sport', 'Финал Роналду'), item('b', 'film', 'Фильм про Роналду')];
  const [a, b] = ['a', 'b'].map((id) => rank(items, {}, applyFeedback([], items[0], 'like', at)).find((r) => r.item.id === id));
  assert.ok(b.factors.some((f) => f.key === 'words' && f.value === PARAMS.learn.words.step));
  assert.ok(!a.factors.some((f) => f.key === 'words'));
});

test('отметку можно снять и заменить, влияние исчезает полностью', () => {
  const a = item('a', 'sport');
  const liked = applyFeedback([], a, 'like', at);
  assert.deepEqual(applyFeedback(liked, a, 'like', at), []);
  const replaced = applyFeedback(liked, a, 'dislike', at);
  assert.equal(replaced.length, 1);
  assert.equal(learnWeights(replaced).topics.sport, -PARAMS.learn.topics.step);
});

test('открытие ссылки учитывается один раз и слабее отметки', () => {
  const a = item('a', 'sport');
  const log = applyFeedback(applyFeedback([], a, 'open', at), a, 'open', at);
  assert.equal(log.length, 1);
  assert.equal(learnWeights(log).topics.sport, PARAMS.learn.topics.step * PARAMS.openFactor);
});

test('веса не выходят за пределы при любом числе отметок', () => {
  let log = [];
  for (let i = 0; i < 200; i += 1) log = applyFeedback(log, item(`n${i}`, 'sport', 'Футбол сегодня'), 'like', at);
  const w = learnWeights(log);
  assert.ok(w.topics.sport <= PARAMS.learn.topics.limit);
  assert.ok(w.sources['src-sport'] <= PARAMS.learn.sources.limit);
  assert.ok(Object.values(w.words).every((v) => v <= PARAMS.learn.words.limit));
});

test('сброс журнала возвращает исходный порядок', () => {
  const items = [item('a', 'sport'), item('b', 'film'), item('c', 'tech')];
  const before = ids(rank(items));
  const adapted = ids(rank(items, {}, applyFeedback([], items[2], 'like', at)));
  assert.notDeepEqual(adapted, before);
  assert.deepEqual(ids(rank(items, {}, [])), before);
});

test('одна тема не занимает всю верхушку', () => {
  const items = [...Array.from({ length: 8 }, (_, i) => item(`s${i}`, 'sport')), item('f', 'film'), item('t', 'tech')];
  const top = rank(items).slice(0, 4).map((r) => r.item.topic);
  assert.equal(new Set(top).size, 3);
});

test('каждое пятое место — новости вне интересов, но не из отвергнутой темы', () => {
  const items = [
    ...Array.from({ length: 10 }, (_, i) => item(`s${i}`, 'sport')),
    ...Array.from({ length: 10 }, (_, i) => item(`k${i}`, 'film')),
    item('t', 'tech'), item('g', 'games'),
  ];
  const interests = ['sport', 'film'];
  const ranked = rank(items, { interests });
  assert.ok(ranked[4].explore && !interests.includes(ranked[4].item.topic));
  assert.ok(ranked.slice(0, 4).every((r) => !r.explore));
  const log = applyFeedback([], items.at(-2), 'dislike', at);
  assert.equal(rank(items, { interests }, log)[4].item.topic, 'games');
});

test('свежесть падает вдвое за период полураспада', () => {
  const publishedAt = new Date(NOW - PARAMS.freshHalfLifeHours * 3_600_000).toISOString();
  const [old] = rank([item('a', 'sport', 'x', { publishedAt })]);
  assert.equal(old.factors.find((f) => f.key === 'fresh').value, PARAMS.freshMax / 2);
});

test('возраст влияет только при включённой настройке', () => {
  const has = (useAge) => rank([item('a', 'games')], { useAge })[0].factors.some((f) => f.key === 'age');
  assert.equal(has(true), true);
  assert.equal(has(false), false);
});

test('ключевые слова: окончания, короткие слова и фразы', () => {
  assert.ok(matchesKeyword('футбол', 'Итоги футбола за неделю'));
  assert.ok(matchesKeyword('ИИ', 'Как ИИ меняет школы'));
  assert.ok(!matchesKeyword('ИИ', 'Жители Алматы'));
  assert.ok(matchesKeyword('C++', 'Вышел новый стандарт C++'));
  assert.ok(!matchesKeyword('сборная Казахстана', 'Сборная Италии победила'));
  assert.ok(!matchesKeyword('  ', 'что угодно'));
});

test('слова заголовка без стоп-слов и чисел', () => {
  assert.deepEqual(titleWords('Почему новая ракета Starship взлетела в 2026 году').map((w) => w.word), ['ракета', 'starship', 'взлетела']);
});

test('сдвиг позиций', () => {
  const r = (...list) => list.map((id) => ({ item: { id } }));
  assert.deepEqual(rankShift(r('a', 'b', 'c'), r('c', 'a', 'b')), { c: 2, a: -1, b: -1 });
});
