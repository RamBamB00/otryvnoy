// Открытые RSS-ленты, ключи не нужны. Чтобы добавить источник, допишите строку.
// sections: раздел из адреса или рубрика из ленты → тема, для лент с разными темами.
export const FEEDS = [
  {
    id: 'tengri', name: 'Tengrinews', topic: 'kz', url: 'https://tengrinews.kz/news.rss',
    sections: {
      world_news: 'world', europe: 'world', usa: 'world', near_east: 'world', sng: 'world', curious: 'world',
      private_finance: 'business', educationscience: 'science', 'kino-life': 'film',
    },
  },
  {
    id: 'kursiv', name: 'Курсив', topic: 'kz', url: 'https://kz.kursiv.media/feed/',
    sections: {
      Экономика: 'business', Ресурсы: 'business', Единоборства: 'sport', 'Зимние виды': 'sport', Футбол: 'sport', Путешествия: 'travel',
    },
  },
  { id: 'euronews', name: 'Euronews', topic: 'world', url: 'https://ru.euronews.com/rss' },
  { id: 'habr', name: 'Хабр', topic: 'tech', url: 'https://habr.com/ru/rss/news/?fl=ru' },
  { id: '3dnews', name: '3DNews', topic: 'tech', url: 'https://3dnews.ru/news/rss/' },
  { id: 'nplus1', name: 'N + 1', topic: 'science', url: 'https://nplus1.ru/rss' },
  { id: 'naked', name: 'Naked Science', topic: 'science', url: 'https://naked-science.ru/feed' },
  { id: 'vedomosti', name: 'Ведомости', topic: 'business', url: 'https://www.vedomosti.ru/rss/rubric/economics' },
  { id: 'championat', name: 'Чемпионат', topic: 'sport', url: 'https://www.championat.com/rss/news/' },
  { id: 'sports', name: 'Sports.ru', topic: 'sport', url: 'https://www.sports.ru/rss/all_news.xml' },
  { id: 'kinonews', name: 'КиноНьюс', topic: 'film', url: 'https://www.kinonews.ru/rss/' },
  { id: 'filmru', name: 'Film.ru', topic: 'film', url: 'https://www.film.ru/rss.xml' },
  { id: 'goha', name: 'GoHa', topic: 'games', url: 'https://www.goha.ru/rss/news' },
  { id: 'stopgame', name: 'StopGame', topic: 'games', url: 'https://stopgame.ru/rss/rss_news.xml' },
  { id: 'intermedia', name: 'InterMedia', topic: 'music', url: 'https://www.intermedia.ru/rss' },
  { id: 'tourdom', name: 'TourDom', topic: 'travel', url: 'https://www.tourdom.ru/rss' },
];
