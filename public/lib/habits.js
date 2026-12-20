import { addDays } from './dates.js';

const isDone = (marks, key, id) => Boolean(marks[key]?.[id]);

/** Серия подряд до выбранного дня. Если сам день ещё не отмечен, серия считается со вчерашнего. */
export function streak(marks, id, key) {
  let day = isDone(marks, key, id) ? key : addDays(key, -1);
  let count = 0;
  while (isDone(marks, day, id)) {
    count += 1;
    day = addDays(day, -1);
  }
  return count;
}

/** Последние n дней, заканчивая выбранным: [{ key, done }]. */
export const history = (marks, id, key, n = 14) =>
  Array.from({ length: n }, (_, i) => addDays(key, i - n + 1)).map((day) => ({ key: day, done: isDone(marks, day, id) }));

/** Сколько привычек отмечено за день и сколько их было. До дня создания привычка не считается пропущенной. */
export function dayProgress(habits, marks, key) {
  const relevant = habits.filter((h) => h.createdAt <= key || isDone(marks, key, h.id));
  return { done: relevant.filter((h) => isDone(marks, key, h.id)).length, total: relevant.length };
}
