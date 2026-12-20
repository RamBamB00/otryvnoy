// Дни хранятся строкой ГГГГ-ММ-ДД в местном времени пользователя.
// Арифметика идёт через UTC, чтобы перевод часов не сдвигал дату.
export const MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
export const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
export const WEEKDAYS = ['понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота', 'воскресенье'];
const DAY = 86_400_000;

const pad = (n, len = 2) => String(n).padStart(len, '0');
const toUtc = (key) => Date.parse(`${key}T00:00:00Z`);
const fromUtc = (ms) => new Date(ms).toISOString().slice(0, 10);

export const todayKey = (now = new Date()) =>
  `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

/** Разбирает ГГГГ-ММ-ДД. Несуществующие даты вроде 31 февраля дают null. */
export function parseKey(key) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key ?? '');
  if (!match) return null;
  const [y, m, d] = match.slice(1).map(Number);
  const ms = toUtc(key);
  return Number.isNaN(ms) || fromUtc(ms) !== key ? null : { y, m, d };
}

export const addDays = (key, n) => fromUtc(toUtc(key) + n * DAY);
export const diffDays = (from, to) => Math.round((toUtc(to) - toUtc(from)) / DAY);
/** 0 — понедельник, 6 — воскресенье. */
export const weekday = (key) => (new Date(toUtc(key)).getUTCDay() + 6) % 7;
export const isWeekend = (key) => weekday(key) >= 5;
export const dayOfYear = (key) => diffDays(`${key.slice(0, 4)}-01-01`, key) + 1;

/** Полных лет на указанный день. Родившиеся 29 февраля в обычный год становятся старше 1 марта. */
export function ageOn(birth, key) {
  const b = parseKey(birth);
  const t = parseKey(key);
  const hadBirthday = t.m > b.m || (t.m === b.m && t.d >= b.d);
  return t.y - b.y - (hadBirthday ? 0 : 1);
}

export function daysToBirthday(birth, key) {
  const b = parseKey(birth);
  const { y } = parseKey(key);
  const inYear = (year) => {
    const date = `${pad(year, 4)}-${pad(b.m)}-${pad(b.d)}`;
    return parseKey(date) ? date : `${pad(year, 4)}-03-01`;
  };
  const next = inYear(y) >= key ? inYear(y) : inYear(y + 1);
  return diffDays(key, next);
}

/** Возвращает текст ошибки или null, если дата рождения подходит. */
export function validateBirth(value, today) {
  if (!value) return 'Укажите дату рождения полностью: день, месяц и год.';
  if (!parseKey(value)) return 'Такой даты нет в календаре. Проверьте день и месяц.';
  if (value > today) return 'Дата рождения ещё не наступила. Проверьте год.';
  if (ageOn(value, today) > 120) return 'Получается больше 120 лет. Проверьте год.';
  return null;
}

/** Сетка месяца по неделям с понедельника: ключи дней, включая хвосты соседних месяцев. */
export function monthGrid(key) {
  const first = `${key.slice(0, 7)}-01`;
  const start = addDays(first, -weekday(first));
  const { y, m } = parseKey(first);
  const length = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells = Math.ceil((weekday(first) + length) / 7) * 7;
  return Array.from({ length: cells }, (_, i) => addDays(start, i));
}

export function addMonths(key, n) {
  const { y, m } = parseKey(key);
  const index = y * 12 + (m - 1) + n;
  return `${pad(Math.floor(index / 12), 4)}-${pad((index % 12) + 1)}-01`;
}

export function formatDay(key, { year = false } = {}) {
  const { y, m, d } = parseKey(key);
  return `${d} ${MONTHS_GEN[m - 1]}${year ? ` ${y}` : ''}`;
}

/** plural(5, 'день', 'дня', 'дней') → «дней» */
export function plural(n, one, few, many) {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b === 1) return one;
  return b >= 2 && b <= 4 ? few : many;
}
