// Обновляет снимок настоящих новостей для запуска без интернета: npm run update-sample
import { writeFile } from 'node:fs/promises';
import { collectNews } from '../server/news.js';

const news = await collectNews();
const failed = news.sources.filter((s) => !s.ok);
if (news.items.length < 50) {
  console.error('Слишком мало новостей, снимок не обновлён:', failed);
  process.exit(1);
}
await writeFile(new URL('../data/news-sample.json', import.meta.url), `${JSON.stringify(news, null, 1)}\n`);
console.log(`Сохранено ${news.items.length} новостей от ${news.fetchedAt}.`, failed.length ? failed : 'Все источники ответили.');
