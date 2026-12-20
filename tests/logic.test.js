import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../public/lib/dates.js';
import { dayProgress, history, streak } from '../public/lib/habits.js';
import { TAROT, horoscope, motto, randomInt, rollDice, shuffleSpread, zodiac } from '../public/lib/fun.js';
import { STORAGE_KEY, emptyState, loadState, saveState } from '../public/lib/store.js';

test('дата рождения: пустая, несуществующая, будущая и слишком старая отклоняются', () => {
  const today = '2026-12-20';
  assert.match(D.validateBirth('', today), /полностью/);
  assert.match(D.validateBirth('2001-02-30', today), /нет в календаре/);
  assert.match(D.validateBirth('2026-12-21', today), /не наступила/);
  assert.match(D.validateBirth('1890-01-01', today), /120/);
  assert.equal(D.validateBirth('2026-12-20', today), null);
  assert.equal(D.validateBirth('2004-02-29', today), null);
});

test('возраст меняется в день рождения, а для 29 февраля — 1 марта', () => {
  assert.equal(D.ageOn('2000-12-20', '2026-12-19'), 25);
  assert.equal(D.ageOn('2000-12-20', '2026-12-20'), 26);
  assert.equal(D.ageOn('2004-02-29', '2026-02-28'), 21);
  assert.equal(D.ageOn('2004-02-29', '2026-03-01'), 22);
});

test('дней до дня рождения', () => {
  assert.equal(D.daysToBirthday('2000-12-20', '2026-12-20'), 0);
  assert.equal(D.daysToBirthday('2000-12-19', '2026-12-20'), 364);
  assert.equal(D.daysToBirthday('2004-02-29', '2026-02-28'), 1);
});

test('сетка месяца начинается с понедельника и содержит весь месяц', () => {
  const grid = D.monthGrid('2026-12-20');
  assert.equal(grid.length % 7, 0);
  assert.equal(grid[0], '2026-11-30');
  assert.equal(grid.filter((k) => k.startsWith('2026-12')).length, 31);
  assert.equal(D.monthGrid('2027-02-01').length, 28);
});

test('переход через год и високосный день', () => {
  assert.equal(D.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(D.addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(D.addMonths('2026-12-20', 1), '2027-01-01');
  assert.equal(D.addMonths('2026-01-05', -1), '2025-12-01');
  assert.equal(D.dayOfYear('2026-12-31'), 365);
});

test('склонения', () => {
  const f = (n) => D.plural(n, 'день', 'дня', 'дней');
  assert.deepEqual([1, 2, 5, 11, 21, 112].map(f), ['день', 'дня', 'дней', 'дней', 'день', 'дней']);
});

test('знак зодиака на границах', () => {
  const sign = (md) => zodiac(`2000-${md}`).name;
  assert.equal(sign('01-01'), 'Козерог');
  assert.equal(sign('01-20'), 'Водолей');
  assert.equal(sign('03-20'), 'Рыбы');
  assert.equal(sign('03-21'), 'Овен');
  assert.equal(sign('12-21'), 'Стрелец');
  assert.equal(sign('12-22'), 'Козерог');
});

test('гороскоп и установка постоянны для дня и меняются между днями', () => {
  const aries = zodiac('2000-04-01');
  assert.deepEqual(horoscope(aries, '2026-12-20'), horoscope(aries, '2026-12-20'));
  const days = Array.from({ length: 30 }, (_, i) => D.addDays('2026-12-01', i));
  assert.ok(new Set(days.map((d) => horoscope(aries, d).text)).size > 20);
  assert.ok(new Set(days.map((d) => motto('2000-01-01', d))).size > 8);
});

test('серия привычки и история привязаны к выбранному дню', () => {
  const marks = { '2026-12-17': { a: true }, '2026-12-18': { a: true }, '2026-12-19': { a: true } };
  assert.equal(streak(marks, 'a', '2026-12-20'), 3, 'сегодня ещё не отмечено, серия не сгорела');
  assert.equal(streak(marks, 'a', '2026-12-21'), 0, 'пропущен целый день');
  assert.equal(streak(marks, 'a', '2026-12-18'), 2);
  assert.equal(history(marks, 'a', '2026-12-20', 5).filter((d) => d.done).length, 3);
});

test('дни до создания привычки не считаются пропущенными', () => {
  const habits = [{ id: 'a', createdAt: '2026-12-10' }];
  assert.deepEqual(dayProgress(habits, {}, '2026-12-09'), { done: 0, total: 0 });
  assert.deepEqual(dayProgress(habits, { '2026-12-09': { a: true } }, '2026-12-09'), { done: 1, total: 1 });
});

test('расклад даёт разные карты, кубик — только 1…6 и все грани', () => {
  const spread = shuffleSpread(5);
  assert.equal(new Set(spread).size, 5);
  assert.ok(spread.every((i) => TAROT[i]));
  assert.equal(TAROT.length, 22);
  assert.deepEqual([...new Set(rollDice(2000))].sort(), [1, 2, 3, 4, 5, 6]);
});

test('случайное число отбрасывает хвост, который дал бы перекос', () => {
  const values = [2 ** 32 - 1, 7];
  assert.equal(randomInt(6, () => values.shift()), 1);
  assert.equal(values.length, 0);
});

const memory = (init = {}) => ({
  data: { ...init },
  getItem(k) { return this.data[k] ?? null; },
  setItem(k, v) { this.data[k] = v; },
});

test('состояние переживает сохранение и чтение', () => {
  const storage = memory();
  const state = {
    ...emptyState(),
    habits: [{ id: 'a', name: 'Чтение', createdAt: '2026-12-20' }],
    marks: { '2026-12-20': { a: true } },
  };
  saveState(storage, state);
  assert.deepEqual(loadState(storage).state, state);
});

test('повреждённая запись не роняет страницу и сохраняется копией', () => {
  const storage = memory({ [STORAGE_KEY]: '{oops' });
  const { state, recovered } = loadState(storage);
  assert.deepEqual(state, emptyState());
  assert.equal(recovered, true);
  assert.equal(storage.data[`${STORAGE_KEY}.broken`], '{oops');
});
