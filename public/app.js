// Связывает состояние, чистую логику из lib/ и страницу.
import { html, mount } from './lib/html.js';
import * as D from './lib/dates.js';
import { dayProgress, history, streak } from './lib/habits.js';
import { TAROT, horoscope, motto, rollDice, shuffleSpread, zodiac } from './lib/fun.js';
import { PARAMS, applyFeedback, learnWeights, rankNews, rankShift } from './lib/rank.js';
import { STORAGE_KEY, emptyState, loadState, saveState } from './lib/store.js';
import { TOPICS, topicName } from './lib/topics.js';

const $ = (id) => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const HABIT_COLORS = ['#1b7a55', '#1f5fa8', '#b4530a', '#7a3e9d', '#b3243a'];
const PAGE = 13; // главная новость и 12 обычных

let { state, recovered } = loadState(localStorage);
let today = D.todayKey();
let day = today;
let month = today;
let diceCount = 1;
let shown = PAGE;
let ranked = [];
let shift = {};
let toastTimer;
const spreads = new Map(); // день → карты рубашкой вверх, пока выбор не сделан
const feed = { status: 'loading', items: [], fetchedAt: null, mode: 'live', sources: [], message: '' };

// ---------- Сохранение ----------

function save() {
  try {
    saveState(localStorage, state);
  } catch {
    toast('Браузер не дал сохранить изменения. Проверьте, есть ли место и не включён ли приватный режим.');
  }
}

function toast(text, action) {
  clearTimeout(toastTimer);
  mount($('toast'), html`<span>${text}</span>${action && html`<button class="button small" type="button" id="toast-action">${action.label}</button>`}`);
  $('toast').classList.add('visible');
  if (action) $('toast-action').onclick = () => { hideToast(); action.run(); };
  toastTimer = setTimeout(hideToast, 8000);
}
function hideToast() {
  $('toast').classList.remove('visible');
  mount($('toast'), '');
}

const signed = (n) => {
  const text = Math.abs(n).toFixed(1).replace('.', ',');
  if (text === '0,0') return '0';
  return n < 0 ? `−${text}` : `+${text}`;
};

// ---------- Профиль ----------

const profileForm = (p) => html`
  <form id="profile-form" class="profile-form" novalidate>
    <div class="field">
      <label for="birth">Дата рождения</label>
      <input id="birth" name="birth" type="date" min="1900-01-01" max="${today}" value="${p?.birth ?? ''}" aria-describedby="birth-error" required>
      <p class="field-error" id="birth-error" role="alert"></p>
    </div>
    <div class="field">
      <label for="name">Как к вам обращаться <span class="optional">необязательно</span></label>
      <input id="name" name="name" maxlength="40" autocomplete="off" value="${p?.name ?? ''}">
    </div>
    <fieldset class="field">
      <legend>Что вам интересно</legend>
      <div class="chips">
        ${Object.entries(TOPICS).map(([id, name]) => html`
          <label class="chip"><input type="checkbox" name="interests" value="${id}" ${p?.interests.includes(id) ? 'checked' : ''}><span>${name}</span></label>`)}
      </div>
    </fieldset>
    <div class="field">
      <label for="keywords">Слова через запятую <span class="optional">необязательно</span></label>
      <input id="keywords" name="keywords" maxlength="300" autocomplete="off" placeholder="ИИ, футбол, Алматы" value="${p?.keywords.join(', ') ?? ''}">
    </div>
    <label class="check"><input type="checkbox" name="useAge" ${p?.useAge ?? true ? 'checked' : ''}><span>Немного учитывать возраст при подборе новостей</span></label>
    <div class="row">
      <button class="button primary" type="submit">${p ? 'Сохранить' : 'Открыть календарь'}</button>
      ${p && html`
        <button class="button ghost" type="button" data-action="close-profile">Отмена</button>
        <button class="button ghost danger" type="button" data-action="wipe">Удалить все данные</button>`}
    </div>
    <p class="hint">Данные хранятся только в этом браузере.</p>
  </form>`;

function submitProfile(form) {
  const data = new FormData(form);
  const birth = data.get('birth');
  const error = form.birth.validity.badInput ? D.validateBirth('', today) : D.validateBirth(birth, today);
  $('birth-error').textContent = error ?? '';
  form.birth.setAttribute('aria-invalid', String(Boolean(error)));
  if (error) return form.birth.focus();

  const words = data.get('keywords').split(',').map((w) => w.trim()).filter(Boolean);
  const next = {
    birth,
    name: data.get('name').trim(),
    interests: data.getAll('interests'),
    keywords: words.filter((w, i) => words.findIndex((other) => other.toLowerCase() === w.toLowerCase()) === i).slice(0, 10),
    useAge: data.has('useAge'),
  };
  const first = !state.profile;
  const change = () => { state.profile = next; };
  if (first) {
    change();
    save();
    showBoard();
    scrollTo(0, 0);
    loadNews();
    return;
  }
  $('profile-dialog').close();
  const moved = updateRanking(change);
  render();
  toast(moved ? `Профиль сохранён, подборка пересчитана. Выше поднялось новостей: ${moved}.` : 'Профиль сохранён. Порядок новостей не изменился.');
}

function wipe() {
  if (!confirm('Удалить профиль, привычки, отметки и всё остальное из этого браузера? Вернуть данные не получится.')) return;
  $('profile-dialog').close();
  state = emptyState();
  save();
  spreads.clear();
  day = month = today;
  showWelcome();
}

// ---------- Листок дня ----------

function renderLeaf() {
  const { profile } = state;
  const date = D.parseKey(day);
  const age = D.ageOn(profile.birth, today);
  const sign = zodiac(profile.birth);
  const left = D.daysToBirthday(profile.birth, day);
  const distance = D.diffDays(today, day);
  const when = { '-1': 'вчера', 0: 'сегодня', 1: 'завтра' }[distance]
    ?? (distance < 0 ? `${-distance} ${D.plural(distance, 'день', 'дня', 'дней')} назад` : `через ${distance} ${D.plural(distance, 'день', 'дня', 'дней')}`);
  mount($('day'), html`
    <div class="stack">
      <article class="leaf ${D.isWeekend(day) ? 'weekend' : ''}" id="leaf">
        <header><span>${D.MONTHS[date.m - 1]}</span><span>${date.y}</span></header>
        <p class="number">${date.d}</p>
        <h1 class="weekday">${D.WEEKDAYS[D.weekday(day)]}</h1>
        <p class="when">${when}, ${D.dayOfYear(day)}-й день года</p>
        <div class="motto">
          <p class="label">Установка дня</p>
          <p class="motto-text">${motto(profile.birth, day)}</p>
          <p class="play">для настроения</p>
        </div>
        <footer>
          <span>${profile.name && `${profile.name}, `}${age} ${D.plural(age, 'год', 'года', 'лет')}</span>
          <span><i class="glyph" aria-hidden="true">${sign.symbol}</i> ${sign.name}</span>
          <span>${left === 0 ? 'С днём рождения!' : `${left} ${D.plural(left, 'день', 'дня', 'дней')} до дня рождения`}</span>
        </footer>
      </article>
    </div>
    <div class="leaf-nav">
      <button class="button" type="button" data-action="day" data-step="-1" data-key="prev">Назад</button>
      <button class="button" type="button" data-action="today" data-key="today" ${day === today ? 'disabled' : ''}>Сегодня</button>
      <button class="button primary" type="button" data-action="day" data-step="1" data-key="next">Оторвать листок</button>
    </div>`);
}

/** Копия прежнего листка улетает, под ней уже лежит новый день. */
function tearOff(previous) {
  if (calm.matches || !previous) return;
  const ghost = previous.cloneNode(true);
  ghost.removeAttribute('id');
  ghost.setAttribute('aria-hidden', 'true');
  ghost.classList.add('torn');
  $('day').querySelector('.stack').append(ghost);
  ghost.animate(
    [
      { transform: 'none', opacity: 1 },
      { transform: 'translate(6%, 4%) rotate(5deg)', opacity: 1, offset: 0.35 },
      { transform: 'translate(34%, 70%) rotate(24deg)', opacity: 0 },
    ],
    { duration: 650, easing: 'cubic-bezier(.45,.05,.7,.6)' },
  ).finished.catch(() => {}).finally(() => ghost.remove());
}

function selectDay(next, { tear = false } = {}) {
  if (next === day) return;
  const previous = $('leaf');
  day = next;
  month = next;
  render('leaf', 'habits', 'calendar', 'horoscope', 'tarot', 'dice');
  if (tear) tearOff(previous);
}

// ---------- Привычки и календарь ----------

function renderHabits() {
  const { done, total } = dayProgress(state.habits, state.marks, day);
  const future = day > today;
  mount($('habits-head'), html`
    <div class="tile-head">
      <h2 id="habits-title">Привычки</h2>
      <span class="count">${D.formatDay(day)}${total > 0 && `: ${done} из ${total}`}</span>
    </div>
    ${future && html`<p class="note">Этот день ещё не наступил. Отметить привычку можно будет ${D.formatDay(day)}.</p>`}`);

  if (!state.habits.length) {
    mount($('habits-list'), html`
      <div class="empty">
        <p>Пока нет ни одной привычки. Начните с простой:</p>
        <div class="chips">${['Стакан воды', 'Прогулка', 'Чтение 20 минут'].map((name) => html`<button class="chip-button" type="button" data-action="suggest" data-name="${name}">${name}</button>`)}</div>
      </div>`);
    return;
  }
  mount($('habits-list'), html`<ul class="habit-list">${state.habits.map((habit) => {
    const days = history(state.marks, habit.id, day);
    const run = streak(state.marks, habit.id, day);
    const doneCount = days.filter((d) => d.done).length;
    return html`
      <li class="habit" style="--c:${habit.color}">
        <label>
          <input type="checkbox" data-action="mark" data-id="${habit.id}" data-key="mark-${habit.id}" ${state.marks[day]?.[habit.id] ? 'checked' : ''} ${future ? 'disabled' : ''}>
          <span class="habit-name">${habit.name}</span>
        </label>
        <button class="icon-button" type="button" data-action="delete-habit" data-id="${habit.id}" aria-label="Удалить привычку «${habit.name}»" title="Удалить">×</button>
        <div class="history" role="img" aria-label="За 14 дней выполнено ${doneCount}">
          ${days.map((d) => html`<i class="${d.done ? 'on' : ''}" title="${D.formatDay(d.key)}: ${d.done ? 'выполнено' : 'нет отметки'}"></i>`)}
        </div>
        <span class="streak">${run > 1 ? `${run} ${D.plural(run, 'день', 'дня', 'дней')} подряд` : `${doneCount} из 14 дней`}</span>
      </li>`;
  })}</ul>`);
}

function addHabit(name) {
  const clean = name.trim().replace(/\s+/g, ' ');
  const duplicate = state.habits.some((h) => h.name.toLowerCase() === clean.toLowerCase());
  $('habit-error').textContent = !clean ? 'Напишите название привычки.' : duplicate ? 'Такая привычка уже есть.' : '';
  if (!clean || duplicate) return false;
  state.habits.push({ id: crypto.randomUUID(), name: clean, color: HABIT_COLORS[state.habits.length % HABIT_COLORS.length], createdAt: today });
  save();
  render('habits', 'calendar');
  return true;
}

function deleteHabit(id) {
  const index = state.habits.findIndex((h) => h.id === id);
  const [habit] = state.habits.splice(index, 1);
  const markedDays = Object.keys(state.marks).filter((key) => state.marks[key][id]);
  for (const key of markedDays) delete state.marks[key][id];
  save();
  render('habits', 'calendar');
  toast(`Привычка «${habit.name}» удалена вместе с отметками.`, {
    label: 'Вернуть',
    run() {
      state.habits.splice(index, 0, habit);
      for (const key of markedDays) (state.marks[key] ??= {})[id] = true;
      save();
      render('habits', 'calendar');
    },
  });
}

function renderCalendar() {
  const { y, m } = D.parseKey(month);
  mount($('calendar'), html`
    <div class="tile-head">
      <h2>${D.MONTHS[m - 1]} ${y}</h2>
      <div class="pager">
        <button class="icon-button" type="button" data-action="month" data-step="-1" data-key="month-prev" aria-label="Предыдущий месяц">‹</button>
        <button class="icon-button" type="button" data-action="month" data-step="1" data-key="month-next" aria-label="Следующий месяц">›</button>
      </div>
    </div>
    <div class="grid-head" aria-hidden="true">${['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'].map((d) => html`<span>${d}</span>`)}</div>
    <div class="grid">${D.monthGrid(month).map((key) => {
      const { done, total } = dayProgress(state.habits, state.marks, key);
      const past = key <= today;
      const classes = [key.slice(0, 7) !== month.slice(0, 7) && 'other', D.isWeekend(key) && 'weekend', key === today && 'today', key === day && 'selected', done > 0 && done === total && 'full'];
      const progress = total && past ? `, привычки: ${done} из ${total}` : '';
      return html`<button type="button" class="${classes.filter(Boolean).join(' ')}" data-action="pick-day" data-day="${key}" data-key="d-${key}"
        aria-label="${D.formatDay(key)}${progress}" ${key === day ? html`aria-current="date"` : ''}>
        ${D.parseKey(key).d}<i style="--p:${total ? done / total : 0}"></i></button>`;
    })}</div>
    <p class="hint">Полоска под числом показывает долю выполненных привычек. Дни назад можно отметить, вперёд нельзя.</p>`);
}

// ---------- Развлечения ----------

function renderHoroscope() {
  const sign = zodiac(state.profile.birth);
  const h = horoscope(sign, day);
  mount($('horoscope'), html`
    <div class="tile-head"><h2 id="horoscope-title">Гороскоп</h2><span class="count">${D.formatDay(day)}</span></div>
    <p class="sign"><span class="glyph" aria-hidden="true">${sign.symbol}</span>${sign.name}</p>
    <p>${h.text}</p>
    <dl class="scores">${h.scores.map((s) => html`<div><dt>${s.name}</dt><dd aria-label="${s.value} из 5">${'●'.repeat(s.value)}<span>${'●'.repeat(5 - s.value)}</span></dd></div>`)}</dl>
    <p class="lucky">Число дня ${h.number}, цвет ${h.color}</p>
    <p class="play">Развлечение: текст собран из заготовок по дате и знаку.</p>`);
}

function renderTarot() {
  const drawn = TAROT[state.tarot[day]];
  mount($('tarot'), html`
    <div class="tile-head"><h2 id="tarot-title">Карта дня</h2><span class="count">${D.formatDay(day)}</span></div>
    ${drawn
      ? html`<div class="drawn">
          <div class="card face" id="drawn-card"><b>${drawn.numeral}</b><span class="glyph" aria-hidden="true">${drawn.symbol}</span><em>${drawn.name}</em></div>
          <div><h3>${drawn.name}</h3><p>${drawn.text}</p></div>
        </div>`
      : html`<p>Колода перетасована. Выберите одну из пяти карт.</p>
        <div class="spread">${[1, 2, 3, 4, 5].map((n) => html`<button type="button" class="card back" data-action="draw" data-index="${n - 1}" aria-label="Карта ${n}"></button>`)}</div>`}
    <p class="play">Развлечение. На каждый день одна карта: она сохраняется, вытянуть другую нельзя.</p>`);
}

function drawCard(index) {
  if (!spreads.has(day)) spreads.set(day, shuffleSpread(5));
  state.tarot[day] = spreads.get(day)[index];
  save();
  renderTarot();
  if (!calm.matches) {
    $('drawn-card').animate([{ transform: 'rotateY(90deg)' }, { transform: 'none' }], { duration: 420, easing: 'ease-out' });
  }
}

const PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
const die = (n) => html`<span class="die">${PIPS[n].map((p) => html`<i style="grid-area:${Math.ceil(p / 3)}/${((p - 1) % 3) + 1}"></i>`)}</span>`;
const sum = (list) => list.reduce((a, b) => a + b, 0);

function renderDice() {
  const rolls = state.dice[day] ?? [];
  const last = rolls.at(-1);
  mount($('dice'), html`
    <div class="tile-head"><h2 id="dice-title">Кубик</h2><span class="count">${D.formatDay(day)}</span></div>
    <div class="dice-tray" role="img" aria-label="${last ? `Выпало ${last.join(' и ')}` : 'Бросков ещё не было'}">
      ${last ? last.map(die) : html`<p>Бросков за этот день ещё не было.</p>`}
      ${last?.length > 1 && html`<b class="total">= ${sum(last)}</b>`}
    </div>
    <div class="row">
      <button class="button gold" type="button" data-action="roll" data-key="roll">${last ? 'Бросить ещё раз' : 'Бросить'}</button>
      <label class="check"><input type="checkbox" data-action="two-dice" data-key="two" ${diceCount === 2 ? 'checked' : ''}><span>Два кубика</span></label>
    </div>
    ${rolls.length > 1 && html`<p class="rolls">Броски за день: ${rolls.slice(-10).map((r) => r.join('+')).join(', ')}</p>`}
    <p class="play">Развлечение. Бросать можно сколько угодно, хранятся последние 10 бросков каждого дня.</p>`);
}

function roll() {
  state.dice[day] = [...(state.dice[day] ?? []), rollDice(diceCount)].slice(-10);
  save();
  renderDice();
  if (calm.matches) return;
  for (const element of $('dice').querySelectorAll('.die')) {
    element.animate([{ transform: 'translateY(-26px) rotate(-200deg)' }, { transform: 'translateY(0) rotate(14deg)', offset: 0.7 }, { transform: 'none' }], { duration: 480, easing: 'ease-out' });
  }
}

// ---------- Новости ----------

const rankNow = () => (feed.items.length
  ? rankNews(feed.items, {
    profile: state.profile,
    age: D.ageOn(state.profile.birth, today),
    log: state.feedback,
    // Время подборки, а не текущее: порядок меняется только от действий и обновления.
    now: Date.parse(feed.fetchedAt),
  })
  : []);

/** Применяет изменение, пересчитывает порядок и возвращает, сколько новостей поднялось среди первых двадцати. */
function updateRanking(change) {
  const before = ranked;
  change();
  save();
  ranked = rankNow();
  shift = rankShift(before, ranked);
  return ranked.slice(0, 20).filter((r) => shift[r.item.id] > 0).length;
}

async function loadNews({ refresh = false, sample = false } = {}) {
  if (!feed.items.length && state.news) Object.assign(feed, state.news, { mode: 'stale' });
  feed.status = 'loading';
  ranked = rankNow();
  render('news');
  try {
    const response = await fetch(sample ? '/api/news/sample' : `/api/news${refresh ? '?refresh=1' : ''}`);
    const news = await response.json();
    feed.sources = news.sources ?? [];
    if (!response.ok) throw new Error('Ни один источник новостей не ответил.');
    Object.assign(feed, { status: 'ready', message: '', items: news.items, fetchedAt: news.fetchedAt, mode: news.mode });
    if (news.mode === 'live') {
      state.news = { items: news.items, fetchedAt: news.fetchedAt };
      save();
    }
  } catch (error) {
    const offline = error instanceof TypeError || error instanceof SyntaxError;
    feed.status = 'error';
    feed.message = offline ? 'Нет связи с сервером страницы. Проверьте, что он запущен.' : error.message;
    if (feed.items.length && feed.mode === 'live') feed.mode = 'stale';
  }
  ranked = rankNow();
  shift = {};
  render('news');
}

function ago(iso) {
  const minutes = Math.max(0, Math.round((Date.parse(feed.fetchedAt) - Date.parse(iso)) / 60_000));
  if (minutes < 60) return minutes < 2 ? 'только что' : `${minutes} мин назад`;
  if (minutes < 24 * 60) return `${Math.round(minutes / 60)} ч назад`;
  return D.formatDay(D.todayKey(new Date(iso)));
}
const stamp = (iso) => {
  const date = new Date(iso);
  return `${D.formatDay(D.todayKey(date))}, ${date.toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' })}`;
};

function newsStatus() {
  const failed = feed.sources.filter((s) => !s.ok);
  const failedList = failed.length > 0 && html`
    <details class="failed"><summary>Не ответили источники: ${failed.length} из ${feed.sources.length}</summary>
      <ul>${failed.map((s) => html`<li>${s.name}: ${s.error}</li>`)}</ul></details>`;
  if (feed.status === 'error') {
    return html`<div class="notice error" role="alert">
      <p><b>${feed.message}</b> ${feed.items.length
        ? `Показываем последнюю ${feed.mode === 'sample' ? 'подборку-пример' : 'сохранённую подборку'} от ${stamp(feed.fetchedAt)}.`
        : 'Попробуйте ещё раз или откройте пример: настоящие новости, сохранённые в проекте заранее.'}</p>
      <div class="row">
        <button class="button" type="button" data-action="refresh" data-key="refresh">Повторить</button>
        ${!feed.items.length && html`<button class="button ghost" type="button" data-action="sample">Показать пример</button>`}
      </div>${failedList}</div>`;
  }
  if (feed.mode === 'sample') {
    return html`<div class="notice"><p><b>Это пример.</b> Новости настоящие, но сохранены ${stamp(feed.fetchedAt)} и сейчас не обновляются.</p>
      <button class="button" type="button" data-action="refresh" data-key="refresh">Запросить свежие</button></div>`;
  }
  return failedList;
}

function renderNews() {
  const loading = feed.status === 'loading';
  const missing = state.profile.interests.filter((t) => !feed.items.some((i) => i.topic === t));
  mount($('news-head'), html`
    <div class="masthead">
      <h2 id="news-title">Новости для вас</h2>
      <p>${loading ? 'Собираем ленты…' : feed.items.length > 0 && `${feed.items.length} ${D.plural(feed.items.length, 'новость', 'новости', 'новостей')}, ${stamp(feed.fetchedAt)}`}</p>
      <button class="button ghost" type="button" data-action="refresh" data-key="refresh-top" ${loading ? 'disabled' : ''}>Обновить</button>
    </div>
    ${!loading && newsStatus()}
    ${!state.profile.interests.length && !state.profile.keywords.length && html`
      <p class="note">Интересы не выбраны, поэтому выше стоят самые свежие новости. <button class="link" type="button" data-action="edit-profile">Выбрать интересы</button></p>`}
    ${!loading && feed.items.length > 0 && missing.length > 0 && html`<p class="note">Сейчас нет новостей по темам: ${missing.map(topicName).join(', ')}.</p>`}`);
  renderTuning();
  if (loading && !ranked.length) {
    mount($('news-list'), html`<div class="cards" aria-busy="true">${Array.from({ length: 7 }, () => html`<div class="story skeleton"><i></i><i></i><i></i></div>`)}</div>`);
    return;
  }
  moveCards(() => mount($('news-list'), html`
    <div class="cards">${ranked.slice(0, shown).map(storyCard)}</div>
    ${ranked.length > shown && html`<button class="button more" type="button" data-action="more" data-key="more">Показать ещё</button>`}`));
}

const voteOf = (id) => state.feedback.find((e) => e.id === id && e.kind !== 'open')?.kind;

function storyCard({ item, score, factors, explore }) {
  const vote = voteOf(item.id);
  const moved = shift[item.id] ?? 0;
  const reasons = factors.filter((f) => f.value > 0 && f.key !== 'fresh').sort((a, b) => b.value - a.value).slice(0, 2);
  const why = vote === 'dislike'
    ? 'Опущена: вы отметили «не интересно»'
    : explore ? `Для разнообразия: каждая ${PARAMS.exploreEvery}-я новость не из ваших интересов`
      : reasons.map((f) => f.label).join('. ') || 'Свежая новость вне ваших интересов';
  return html`
    <article class="story ${vote === 'dislike' ? 'muted' : ''}" data-id="${item.id}">
      ${item.image && html`<img src="${item.image}" alt="" loading="lazy" referrerpolicy="no-referrer">`}
      <p class="meta"><b>${topicName(item.topic)}</b><span>${item.source}</span><time datetime="${item.publishedAt}">${ago(item.publishedAt)}</time>
        ${moved !== 0 && html`<span class="moved ${moved > 0 ? 'up' : 'down'}" title="Изменение места после последнего действия">${moved > 0 ? `▲ ${moved}` : `▼ ${-moved}`}</span>`}</p>
      <h3><a href="${item.link}" target="_blank" rel="noopener noreferrer" data-action="open" data-id="${item.id}">${item.title}</a></h3>
      ${item.summary && item.summary !== item.title && html`<p class="summary">${item.summary}</p>`}
      <details class="why"><summary>${why} <span class="score">${signed(score)}</span></summary>
        <table>${factors.map((f) => html`<tr><td>${f.label}</td><td>${signed(f.value)}</td></tr>`)}
          <tr class="sum"><td>Итого</td><td>${signed(score)}</td></tr></table></details>
      <div class="votes">
        <button class="vote" type="button" data-action="like" data-id="${item.id}" data-key="like-${item.id}" aria-pressed="${vote === 'like'}">Интересно</button>
        <button class="vote" type="button" data-action="dislike" data-id="${item.id}" data-key="dislike-${item.id}" aria-pressed="${vote === 'dislike'}">Не интересно</button>
      </div>
    </article>`;
}

/** Карточки плавно переезжают на новые места, чтобы было видно, что изменилось. */
function moveCards(update) {
  const list = $('news-list');
  const places = new Map([...list.querySelectorAll('.story[data-id]')].map((el) => [el.dataset.id, el.getBoundingClientRect()]));
  update();
  if (calm.matches || !places.size) return;
  for (const element of list.querySelectorAll('.story[data-id]')) {
    const from = places.get(element.dataset.id);
    const to = element.getBoundingClientRect();
    if (!from) element.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 350 });
    else if (from.left !== to.left || from.top !== to.top) {
      element.animate([{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)` }, { transform: 'none' }], { duration: 450, easing: 'cubic-bezier(.2,.7,.2,1)' });
    }
  }
}

function sendFeedback(id, kind) {
  const item = feed.items.find((i) => i.id === id);
  const previousLog = state.feedback;
  const nextLog = applyFeedback(previousLog, item, kind, new Date().toISOString());
  if (nextLog === previousLog) return;
  const weight = (log) => signed(learnWeights(log).topics[item.topic] ?? 0);
  const moved = updateRanking(() => { state.feedback = nextLog; });
  render('news');
  const prefix = { like: '«Интересно».', dislike: '«Не интересно».', open: 'Вы открыли новость.' }[kind];
  const removed = nextLog.length < previousLog.length;
  toast(`${removed ? 'Отметка снята.' : prefix} Тема «${topicName(item.topic)}»: ${weight(previousLog)} → ${weight(nextLog)}. Выше поднялось новостей: ${moved}.`, {
    label: 'Отменить',
    run() { updateRanking(() => { state.feedback = previousLog; }); render('news'); },
  });
}

// ---------- Обучение подборки ----------

const KIND = { like: 'Интересно', dislike: 'Не интересно', open: 'Открыли' };

function renderTuning() {
  const open = $('tuning').querySelector('details')?.open ?? matchMedia('(min-width: 1121px)').matches;
  const weights = learnWeights(state.feedback);
  const group = (title, values, limit, label) => {
    const rows = Object.entries(values).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 6);
    return rows.length > 0 && html`<div><h3>${title}</h3><table class="bars">${rows.map(([key, value]) => html`
      <tr><th scope="row">${label(key)}</th><td class="bar"><i class="${value < 0 ? 'neg' : ''}" style="--w:${(Math.abs(value) / limit) * 50}%"></i></td><td>${signed(value)}</td></tr>`)}</table></div>`;
  };
  const { learn } = PARAMS;
  const count = state.feedback.length;
  mount($('tuning'), html`
    <details class="tuning" ${open ? 'open' : ''}>
      <summary data-key="tuning"><h2>Почему такой порядок</h2> <span class="count">${count ? `учтено действий: ${count}` : 'пока без ваших отметок'}</span></summary>
      <div class="tuning-body">
        ${count === 0
          ? html`<p>Отмечайте новости кнопками «Интересно» и «Не интересно», и здесь появятся выученные веса. Открытие ссылки тоже считается, но слабее.</p>`
          : html`
            <div class="tuning-groups">
              ${group('Темы', weights.topics, learn.topics.limit, topicName)}
              ${group('Источники', weights.sources, learn.sources.limit, String)}
              ${group('Слова', weights.words, learn.words.limit, (key) => weights.labels[key])}
            </div>
            <h3>Последние действия</h3>
            <ul class="journal">${state.feedback.slice(-5).reverse().map((e) => html`<li><b>${KIND[e.kind]}</b> ${e.title} <span>${topicName(e.topic)}, ${e.source}</span></li>`)}</ul>
            <button class="button" type="button" data-action="reset-tuning">Сбросить обучение</button>`}
        <h3>Стартовые параметры</h3>
        <p class="params">Тема из интересов ${signed(PARAMS.interest)}. Слово из профиля ${signed(PARAMS.keyword)}. Подсказка по возрасту ${signed(PARAMS.age)}.
          Свежесть до ${signed(PARAMS.freshMax)}, вдвое меньше каждые ${PARAMS.freshHalfLifeHours} ч. Повтор темы рядом ${signed(PARAMS.repeat)}.
          Каждое ${PARAMS.exploreEvery}-е место отдаётся лучшей новости вне интересов.
          Первая отметка меняет тему на ${signed(learn.topics.step)}, источник на ${signed(learn.sources.step)}, слово на ${signed(learn.words.step)}; дальше шаг уменьшается.
          Знак зодиака на новости не влияет.</p>
      </div>
    </details>`);
}

function resetTuning() {
  const previous = state.feedback;
  updateRanking(() => { state.feedback = []; });
  render('news');
  toast('Обучение сброшено. Порядок снова зависит только от профиля и свежести.', {
    label: 'Вернуть',
    run() { updateRanking(() => { state.feedback = previous; }); render('news'); },
  });
}

// ---------- Сборка страницы ----------

const PARTS = {
  leaf: renderLeaf, habits: renderHabits, calendar: renderCalendar,
  horoscope: renderHoroscope, tarot: renderTarot, dice: renderDice, news: renderNews,
};
const render = (...names) => (names.length ? names : Object.keys(PARTS)).forEach((name) => PARTS[name]());

function toggleScreens(hasProfile) {
  $('welcome').hidden = hasProfile;
  for (const id of ['board', 'nav', 'edit-profile']) $(id).hidden = !hasProfile;
}

function showWelcome() {
  mount($('profile-dialog'), '');
  mount($('welcome'), html`
    <div class="welcome-text">
      <h1 id="welcome-title">Календарь, который пишут под вас</h1>
      <p>Каждый день новый листок: привычки, установка, гороскоп, карта, кубик и настоящие новости по вашим интересам. Отмечайте, что читать интересно, и порядок новостей подстроится.</p>
    </div>
    ${profileForm(null)}`);
  toggleScreens(false);
}

function showBoard() {
  mount($('welcome'), '');
  toggleScreens(true);
  render();
}

const actions = {
  'edit-profile': () => {
    mount($('profile-dialog'), html`<h2 id="profile-title">Профиль</h2>${profileForm(state.profile)}`);
    $('profile-dialog').showModal();
  },
  'close-profile': () => $('profile-dialog').close(),
  wipe,
  day: ({ step }) => selectDay(D.addDays(day, Number(step)), { tear: step === '1' }),
  today: () => selectDay(today),
  'pick-day': (data) => selectDay(data.day),
  month: ({ step }) => { month = D.addMonths(month, Number(step)); renderCalendar(); },
  suggest: ({ name }) => addHabit(name),
  'delete-habit': ({ id }) => deleteHabit(id),
  draw: ({ index }) => drawCard(Number(index)),
  roll,
  refresh: () => loadNews({ refresh: true }),
  sample: () => loadNews({ sample: true }),
  more: () => { shown += 12; renderNews(); },
  open: ({ id }) => sendFeedback(id, 'open'),
  like: ({ id }) => sendFeedback(id, 'like'),
  dislike: ({ id }) => sendFeedback(id, 'dislike'),
  'reset-tuning': resetTuning,
};

document.addEventListener('click', (event) => {
  const target = event.target.closest('[data-action]');
  if (target && target.type !== 'checkbox') actions[target.dataset.action]?.(target.dataset);
});
// Средняя кнопка мыши открывает ссылку в новой вкладке и приходит другим событием.
document.addEventListener('auxclick', (event) => {
  const link = event.target.closest('[data-action="open"]');
  if (link && event.button === 1) sendFeedback(link.dataset.id, 'open');
});
document.addEventListener('change', ({ target }) => {
  if (target.dataset.action === 'mark') {
    const marks = (state.marks[day] ??= {});
    if (target.checked) marks[target.dataset.id] = true;
    else delete marks[target.dataset.id];
    save();
    render('habits', 'calendar');
  }
  if (target.dataset.action === 'two-dice') diceCount = target.checked ? 2 : 1;
});
document.addEventListener('submit', (event) => {
  event.preventDefault();
  if (event.target.id === 'profile-form') submitProfile(event.target);
  if (event.target.id === 'add-habit' && addHabit(event.target.name.value)) event.target.reset();
});
// Картинка с чужого сайта может не загрузиться: тогда карточка остаётся без неё.
document.addEventListener('error', ({ target }) => target.matches?.('.story img') && target.remove(), true);
// Вкладку могли оставить открытой на ночь.
document.addEventListener('visibilitychange', () => {
  if (document.hidden || today === D.todayKey()) return;
  const follow = day === today;
  today = D.todayKey();
  if (follow) day = month = today;
  if (state.profile) render();
});
// Изменения в соседней вкладке подхватываются сразу, чтобы вкладки не затирали друг друга.
addEventListener('storage', (event) => {
  if (event.key !== STORAGE_KEY) return;
  ({ state } = loadState(localStorage));
  if (!state.profile) return showWelcome();
  ranked = rankNow();
  showBoard();
});

if (state.profile) {
  showBoard();
  loadNews();
} else {
  showWelcome();
}
if (recovered) toast('Сохранённые данные повреждены, поэтому начинаем заново. Копия старой записи осталась в браузере.');
