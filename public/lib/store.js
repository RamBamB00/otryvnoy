// Состояние живёт в localStorage одной записью. Данные не уходят на сервер.
import { parseKey } from './dates.js';

export const STORAGE_KEY = 'otryvnoy.v1';

export const emptyState = () => ({
  profile: null, // { name, birth, interests[], keywords[], useAge }
  habits: [], // { id, name, color, createdAt }
  marks: {}, // { 'ГГГГ-ММ-ДД': { habitId: true } }
  tarot: {}, // { 'ГГГГ-ММ-ДД': номер карты }
  dice: {}, // { 'ГГГГ-ММ-ДД': [[3, 5], [6]] }
  feedback: [], // журнал для адаптации новостей
  news: null, // последняя удачная подборка на случай недоступности источников
});

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Приводит прочитанное к ожидаемой форме. Бросает ошибку, если это вообще не наше состояние. */
function normalize(raw) {
  if (!isObject(raw)) throw new Error('Неверный формат');
  const state = emptyState();
  for (const key of ['marks', 'tarot', 'dice']) if (isObject(raw[key])) state[key] = raw[key];
  for (const key of ['habits', 'feedback']) if (Array.isArray(raw[key])) state[key] = raw[key];
  if (isObject(raw.news) && Array.isArray(raw.news.items)) state.news = raw.news;
  if (isObject(raw.profile) && parseKey(raw.profile.birth)) {
    state.profile = { name: '', interests: [], keywords: [], useAge: true, ...raw.profile };
  }
  return state;
}

/** Повреждённая запись не теряется: копия уходит под отдельный ключ. */
export function loadState(storage) {
  const text = storage.getItem(STORAGE_KEY);
  if (text === null) return { state: emptyState(), recovered: false };
  try {
    return { state: normalize(JSON.parse(text)), recovered: false };
  } catch {
    storage.setItem(`${STORAGE_KEY}.broken`, text);
    return { state: emptyState(), recovered: true };
  }
}

export const saveState = (storage, state) => storage.setItem(STORAGE_KEY, JSON.stringify(state));
