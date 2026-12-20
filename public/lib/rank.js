// Подбор новостей: сумма именованных слагаемых, без «чёрного ящика».
// Каждое слагаемое возвращается вместе с подписью, и интерфейс показывает их пользователю.
// Выученные веса не хранятся отдельно: они каждый раз выводятся из журнала действий.
// Поэтому снятая отметка точно отменяет своё влияние, а пустой журнал — это и есть сброс.
import { topicName } from './topics.js';

export const PARAMS = {
  interest: 3, // тема отмечена в интересах
  keyword: 2.5, // найдено слово из профиля
  age: 0.5, // слабая стартовая подсказка по возрасту
  freshMax: 2, // только что вышедшая новость
  freshHalfLifeHours: 18, // за столько часов свежесть падает вдвое
  learn: {
    topics: { step: 0.8, limit: 3 },
    sources: { step: 0.3, limit: 1.2 },
    words: { step: 0.4, limit: 1.6 },
  },
  wordsCap: 1.5, // предел суммарного влияния слов в одной новости
  openFactor: 0.25, // открытие ссылки — четверть силы «интересно»
  dislikedItem: -5, // сама новость с отметкой «не интересно»
  repeat: -0.7, // за каждую новость той же темы среди предыдущих repeatWindow
  repeatWindow: 4,
  exploreEvery: 5, // каждое пятое место — лучшей новости вне интересов, иначе новых тем не увидеть
  logLimit: 300,
};

export const AGE_GROUPS = [
  { max: 17, label: 'до 18 лет', topics: ['science', 'games', 'film'] },
  { max: 30, label: '18–30 лет', topics: ['tech', 'games', 'music'] },
  { max: 55, label: '31–55 лет', topics: ['business', 'travel', 'tech'] },
  { max: Infinity, label: 'старше 55 лет', topics: ['kz', 'travel', 'science'] },
];
export const ageGroup = (age) => AGE_GROUPS.find((g) => age <= g.max);

const ENDING = /(иями|ями|ами|ого|его|ому|ему|ыми|ими|иях|ах|ях|ов|ев|ей|ой|ый|ий|ая|яя|ое|ее|ые|ие|ую|юю|ом|ем|ам|ям|ия|ию|ии|а|я|о|е|ы|и|у|ю|ь)$/;

const tokenize = (text) => (text ?? '').toLowerCase().replaceAll('ё', 'е').match(/[\p{L}\d]+[+#]*/gu) ?? [];

/** Грубая основа слова: отрезаем частое русское окончание, если остаётся хотя бы 3 буквы. */
export function stem(word) {
  const cut = word.replace(ENDING, '');
  return cut.length >= 3 ? cut : word;
}

// Служебные и газетные слова, по которым нельзя судить об интересе. Сравниваются основы, поэтому формы перечислять не нужно.
const STOP = new Set(`это этот эта эти того тому чтобы какой какие когда если после через перед между около против вместо
будет будут была были было быть есть только также тоже всех всем весь него ними свой свои своих который которые которых
куда почему сколько более менее очень может могут можно нужно стал стала стали стало назвал назвала назвали рассказал
рассказала рассказали заявил заявила заявили сообщил сообщила сообщили решил решила решили похоже новый новые новых
новое год года году годы годов лет день дней дня неделя недели месяц месяца месяцев время первый вторая второй третий
третья третью самый сегодня вчера завтра впервые снова теперь пока лишь одну один одна люди людей человек тысяч
миллион миллионов млн млрд процент процентов`.split(/\s+/).map(stem));

/** Значимые слова заголовка, по одному на основу: [{ stem, word }]. */
export function titleWords(title) {
  const seen = new Map();
  for (const word of tokenize(title)) {
    const key = stem(word);
    if (word.length < 4 || /^\d+$/.test(word) || STOP.has(key)) continue;
    if (!seen.has(key)) seen.set(key, word);
  }
  return [...seen].map(([key, word]) => ({ stem: key, word }));
}

const stemsOf = (text) => new Set(tokenize(text).map(stem));
const hasKeyword = (keyword, stems) => {
  const parts = tokenize(keyword);
  return parts.length > 0 && parts.every((part) => stems.has(stem(part)));
};
/** Слово или фраза из профиля совпала, если каждая её часть есть в тексте с учётом окончаний. */
export const matchesKeyword = (keyword, text) => hasKeyword(keyword, stemsOf(text));

/** Шаг к пределу: чем ближе вес к границе, тем меньше шаг, поэтому одна тема не заглушит всё. */
const nudge = (weight, direction, strength, { step, limit }) =>
  weight + direction * strength * step * (1 - (direction * weight) / limit);

/** Одна оценка на новость: повтор снимает, противоположная заменяет. Открытие считается один раз. */
export function applyFeedback(log, item, kind, at) {
  let rest = log;
  if (kind === 'open') {
    if (log.some((e) => e.id === item.id && e.kind === 'open')) return log;
  } else {
    const previous = log.find((e) => e.id === item.id && e.kind !== 'open');
    rest = log.filter((e) => e !== previous);
    if (previous?.kind === kind) return rest;
  }
  // Запись хранит всё нужное для пересчёта, даже когда новость уйдёт из ленты.
  const entry = { id: item.id, kind, at, title: item.title, topic: item.topic, source: item.source, words: titleWords(item.title) };
  return [...rest, entry].slice(-PARAMS.logLimit);
}

/** Проигрывает журнал и возвращает веса: { topics, sources, words, labels }. */
export function learnWeights(log) {
  const weights = { topics: {}, sources: {}, words: {}, labels: {} };
  for (const entry of log) {
    const direction = entry.kind === 'dislike' ? -1 : 1;
    const strength = entry.kind === 'open' ? PARAMS.openFactor : 1;
    const bump = (group, key) => {
      weights[group][key] = nudge(weights[group][key] ?? 0, direction, strength, PARAMS.learn[group]);
    };
    bump('topics', entry.topic);
    bump('sources', entry.source);
    for (const { stem: key, word } of entry.words) {
      bump('words', key);
      weights.labels[key] = word;
    }
  }
  return weights;
}

const clamp = (value, limit) => Math.max(-limit, Math.min(limit, value));

function scoreItem(item, { profile, age, weights, votes, now }) {
  const factors = [];
  const add = (key, label, value) => {
    if (value) factors.push({ key, label, value });
  };

  if (profile.interests.includes(item.topic)) add('interest', `Интерес «${topicName(item.topic)}»`, PARAMS.interest);
  const stems = stemsOf([item.title, item.summary, ...(item.tags ?? [])].join(' '));
  const found = profile.keywords.filter((word) => hasKeyword(word, stems));
  if (found.length) add('keyword', `Ваши слова: ${found.join(', ')}`, PARAMS.keyword);
  if (profile.useAge) {
    const group = ageGroup(age);
    if (group.topics.includes(item.topic)) add('age', `Возраст ${group.label}`, PARAMS.age);
  }
  add('topic', `Отметки по теме «${topicName(item.topic)}»`, weights.topics[item.topic]);
  add('source', `Отметки по источнику «${item.source}»`, weights.sources[item.source]);
  // Слова ведут к похожим новостям. Саму оценённую новость её же слова не двигают.
  const words = votes.has(item.id) ? [] : titleWords(item.title).filter((w) => weights.words[w.stem]);
  const wordSum = words.reduce((sum, w) => sum + weights.words[w.stem], 0);
  add('words', `Слова из отметок: ${words.map((w) => w.word).join(', ')}`, clamp(wordSum, PARAMS.wordsCap));
  const hours = Math.max(0, (now - Date.parse(item.publishedAt)) / 3_600_000);
  add('fresh', 'Свежесть', PARAMS.freshMax * 0.5 ** (hours / PARAMS.freshHalfLifeHours));
  if (votes.get(item.id) === 'dislike') add('disliked', 'Вы отметили «не интересно»', PARAMS.dislikedItem);

  return { item, factors, base: factors.reduce((sum, f) => sum + f.value, 0) };
}

/**
 * Порядок ленты. Новости берутся по одной с учётом штрафа за повтор темы,
 * чтобы сильный интерес не вытеснил остальное. Место «для нового» помечается explore.
 * @returns {{item: object, score: number, explore: boolean, factors: {key: string, label: string, value: number}[]}[]}
 */
export function rankNews(items, { profile, age, log, now }) {
  const weights = learnWeights(log);
  const votes = new Map(log.filter((e) => e.kind !== 'open').map((e) => [e.id, e.kind]));
  const pool = items.map((item) => scoreItem(item, { profile, age, weights, votes, now }));
  // Тему, которую человек уже оценил отрицательно, под видом новой не предлагаем.
  const isNovel = (item) => !profile.interests.includes(item.topic) && (weights.topics[item.topic] ?? 0) >= 0;
  const result = [];
  while (pool.length) {
    const slot = profile.interests.length > 0 && (result.length + 1) % PARAMS.exploreEvery === 0;
    const novel = slot ? pool.filter(({ item }) => isNovel(item)) : [];
    const recent = result.slice(-PARAMS.repeatWindow).map((r) => r.item.topic);
    let best = null;
    for (const candidate of novel.length ? novel : pool) {
      const penalty = PARAMS.repeat * recent.filter((topic) => topic === candidate.item.topic).length;
      const score = candidate.base + penalty;
      if (!best || score > best.score) best = { candidate, score, penalty };
    }
    pool.splice(pool.indexOf(best.candidate), 1);
    const { item, factors } = best.candidate;
    if (best.penalty) factors.push({ key: 'repeat', label: 'Тема уже была рядом', value: best.penalty });
    result.push({ item, score: best.score, factors, explore: novel.length > 0 });
  }
  return result;
}

/** На сколько мест сдвинулась каждая новость: { id: 2 } — поднялась на два. */
export function rankShift(before, after) {
  const old = new Map(before.map((r, i) => [r.item.id, i]));
  const shift = {};
  after.forEach((r, i) => {
    const was = old.get(r.item.id);
    if (was !== undefined && was !== i) shift[r.item.id] = was - i;
  });
  return shift;
}
