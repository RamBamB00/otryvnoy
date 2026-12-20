// Превращает журнал Claude Code в читаемую историю: npm run history [путь к .jsonl]
// Остаются сообщения человека, ответы AI и краткие описания его действий. Личные данные вычищаются.
import { readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

async function latestLog() {
  const dir = join(homedir(), '.claude', 'projects', process.cwd().replace(/[^a-zA-Z0-9]/g, '-'));
  const files = (await readdir(dir)).filter((name) => name.endsWith('.jsonl')).map((name) => join(dir, name));
  const times = await Promise.all(files.map(async (file) => ({ file, time: (await stat(file)).mtimeMs })));
  return times.sort((a, b) => b.time - a.time)[0].file;
}

const home = homedir().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\\/g, '[\\\\/]+');
const clean = (text) => text
  .replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '')
  .replace(/<\/?pasted_content[^>]*>/g, '')
  .replace(new RegExp(home, 'gi'), '~')
  .replace(/\/c\/Users\/[^/\s"']+/gi, '~')
  .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[почта скрыта]')
  .replace(/\b(sk-|ghp_|gho_|github_pat_|AIza)[\w-]{12,}/g, '[ключ скрыт]')
  .trim();

const parts = (content) => (typeof content === 'string' ? [{ type: 'text', text: content }] : content ?? []);
const describe = ({ name, input }) => {
  const subject = input.description ?? input.file_path ?? input.fileId ?? input.skill ?? input.query ?? '';
  return `${name.replace(/^mcp__.*__/, '')}${subject ? `: ${subject}` : ''}`;
};

const file = process.argv[2] ?? await latestLog();
const lines = (await readFile(file, 'utf8')).split('\n').filter(Boolean).map((line) => JSON.parse(line));
const out = [];
let speaker = null;
const say = (who, text) => {
  if (!text) return;
  if (who !== speaker) out.push(`\n## ${who}\n`);
  speaker = who;
  out.push(text, '');
};

for (const entry of lines) {
  if (entry.isSidechain || entry.isMeta) continue;
  if (entry.type === 'user') {
    for (const part of parts(entry.message.content)) {
      if (part.type === 'text') say('Пользователь', clean(part.text));
      if (part.type === 'tool_result' && part.is_error) {
        const message = parts(part.content).map((p) => p.text ?? '').join(' ');
        say('AI', `> Ошибка: ${clean(message).replace(/\s+/g, ' ').slice(0, 240)}`);
      }
    }
  }
  // Сообщение, отправленное, пока AI работал, лежит в журнале отдельным видом записи.
  if (entry.type === 'attachment' && entry.attachment?.type === 'queued_command') {
    say('Пользователь', clean(parts(entry.attachment.prompt).map((p) => p.text ?? '').join('\n')));
  }
  if (entry.type === 'assistant') {
    for (const part of parts(entry.message.content)) {
      if (part.type === 'text') say('AI', clean(part.text));
      if (part.type === 'tool_use' && !/update_plan|wrap_up|ToolSearch/.test(part.name)) say('AI', `- _${clean(describe(part))}_`);
    }
  }
}

const header = `# История работы с AI

Инструмент: Claude Code, модель Claude Opus 5.5. Диалог один, порядок хронологический.
Выгружено скриптом \`scripts/export-history.mjs\`. Курсивом показаны действия AI (команды, чтение и запись файлов), их полный вывод опущен.
Скрыты почта и путь к домашней папке. Внутренние рассуждения модели и служебные сообщения программы не включены.
`;
await writeFile(new URL('../docs/ai-history/01-dialog.md', import.meta.url), `${header}${out.join('\n').replace(/\n{3,}/g, '\n\n')}\n`);
console.log(`Записано в docs/ai-history/01-dialog.md, реплик и действий: ${out.length}`);
