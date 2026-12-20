// Темы общие для сервера (разметка лент) и клиента (выбор интересов, ранжирование).
export const TOPICS = {
  kz: 'Казахстан',
  world: 'Мир',
  tech: 'Технологии',
  science: 'Наука',
  business: 'Экономика',
  sport: 'Спорт',
  film: 'Кино',
  games: 'Игры',
  music: 'Музыка',
  travel: 'Путешествия',
};
export const topicName = (id) => TOPICS[id] ?? id;
