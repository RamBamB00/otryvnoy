# История работы с AI

Инструмент: Claude Code, модель Claude Opus 5.5. Диалог один, порядок хронологический.
Выгружено скриптом `scripts/export-history.mjs`. Курсивом показаны действия AI (команды, чтение и запись файлов), их полный вывод опущен.
Скрыты почта и путь к домашней папке. Внутренние рассуждения модели и служебные сообщения программы не включены.

## Пользователь

Тестовые задания для программистов
Выберите одно задание и создайте работающий прототип. Нам важно увидеть, как вы мыслите, используете AI, работаете с данными и проверяете результат.
Варианты заданий

1. [Личный календарь и новости](https://docs.google.com/document/d/17aHhLAmwJ3I_UwANI-I1g4jDCGxcaWHZ/edit?usp=sharing&ouid=101337732518208079031&rtpof=true&sd=true) — персональная страница с привычками, календарём и новостями.
2. [Фабрика опросников](https://docs.google.com/document/d/1TEgMjH_wLQVdGTpiEmL8n_KHgE0XZ_V8/edit?usp=sharing&ouid=101337732518208079031&rtpof=true&sd=true) — создание викторин на основе популярных тем.
3. [Живой собеседник](https://docs.google.com/document/d/1WOpGq1ki9Iqinj6TQFUCu3hDiZ-IwtzP/edit?usp=sharing&ouid=101337732518208079031&rtpof=true&sd=true) — персонаж с характером, эмоциями и собственной жизнью.
4. [Переводчик животных](https://docs.google.com/document/d/1iRIoKaSPb_pFJRRRPdxnDYbHuuGiiTwO/edit?usp=sharing&ouid=101337732518208079031&rtpof=true&sd=true) — трактовка сигналов животных на основе источников.
5. [От ларька до торговой сети](https://docs.google.com/document/d/1mamWAVy6mM_5fkAgguWahiJb82t-c_co/edit?usp=sharing&ouid=101337732518208079031&rtpof=true&sd=true) — игра про магазин, учёт и автоматизацию.

Общие правила

* Выберите любые технологии, AI-инструменты, библиотеки и API. Можно использовать AI на всех этапах работы.
* Мы не предоставляем платные доступы. Используйте бесплатные сервисы или свои подписки. Для проверки проекта платная подписка не должна быть обязательной.
* Выберите дизайн, архитектуру и дополнительные возможности самостоятельно. Основной сценарий должен работать.
* Продумайте визуальный стиль и удобство интерфейса. Проверяющий должен понимать, что происходит после каждого действия.
* Добавьте адаптацию к новым данным или действиям пользователя. Например, меняйте веса факторов или правила. Переобучать AI-модель не обязательно.
* Покажите, какие данные изменили поведение системы. Сохраните параметры адаптации и добавьте возможность их сбросить.

Что прислать

1. Ссылку на репозиторий с исходным кодом.
2. Скриншоты основных экранов. При желании добавьте ссылку на работающую версию.
3. README: запуск, проверка, данные, логика, внешние сервисы и известные ограничения.
4. Читаемую историю работы с AI: ваши сообщения и ответы инструмента.

В README объясните сигналы адаптации, начальные параметры, правила изменения и ограничения. Укажите, где хранится состояние и как его сбросить.
Объясните ключевые решения в коде и дизайне. На следующем этапе мы можем попросить вас показать работу проекта и ответить на вопросы о реализации.
Историю работы с AI можно выгрузить из инструмента или сохранить в файлах. Отдельный отчёт после каждого действия не нужен. Если диалогов несколько, приложите их и укажите порядок. Если часть истории недоступна, напишите об этом.
Удалите из проекта и истории ключи, пароли и личные данные. Если для запуска нужен ключ, объясните, как его получить и куда добавить. Для недоступных сервисов приложите примеры данных и объясните, как включить реальные запросы.

## AI

Сначала прочитаю все пять ТЗ и посмотрю, что уже лежит в папке. Потом выберем вариант. Для проработки дизайна беру скилл brainstorming.

- _Skill: superpowers:brainstorming_

- _Bash: List the working folder and check available tools_

## Пользователь

выбери самый легкий

## AI

Понял, беру самый лёгкий. Читаю все пять ТЗ, чтобы выбрать его по содержанию, а не по названию.

- _read_file_content: 17aHhLAmwJ3I_UwANI-I1g4jDCGxcaWHZ_

- _read_file_content: 1TEgMjH_wLQVdGTpiEmL8n_KHgE0XZ_V8_

- _read_file_content: 1WOpGq1ki9Iqinj6TQFUCu3hDiZ-IwtzP_

- _read_file_content: 1iRIoKaSPb_pFJRRRPdxnDYbHuuGiiTwO_

- _read_file_content: 1mamWAVy6mM_5fkAgguWahiJb82t-c_co_

- _Bash: Check which free news feeds respond and find an installed browser_

Живых лент хватает, есть и казахстанские. Смотрю, чем отличаются их форматы: кодировка, категории, даты.

- _Bash: Inspect sample items from each feed_

- _Bash: Check feed sections and image fields_

Теперь чистая логика. Она не знает про браузер, поэтому одни и те же модули работают на странице и в тестах.

- _Bash: Create the project's logic modules and run unit tests_

> Ошибка: Claude Code did not run this command: it is too long to hand to the shell on Windows in one piece, and it does not fit when sent in pieces either. Save it as a script file outside /tmp, with the Write tool for example, then run that file wi

Команда слишком длинная для оболочки в Windows, поэтому создаю те же файлы по одному.

- _Bash: Create a separate git repository and small project files_

- _Write: ~\Desktop\hh\public\lib\dates.js_

- _Write: ~\Desktop\hh\public\lib\habits.js_

- _Write: ~\Desktop\hh\public\lib\fun.js_

- _Write: ~\Desktop\hh\public\lib\rank.js_

- _Write: ~\Desktop\hh\public\lib\store.js_

- _Write: ~\Desktop\hh\tests\logic.test.js_

- _Write: ~\Desktop\hh\tests\rank.test.js_

- _Write: ~\Desktop\hh\server\feeds.js_

- _Write: ~\Desktop\hh\server\rss.js_

- _Write: ~\Desktop\hh\server\news.js_

- _Write: ~\Desktop\hh\server.js_

- _Write: ~\Desktop\hh\tests\server.test.js_

- _Write: ~\Desktop\hh\scripts\update-sample.mjs_

- _Bash: Fetch a live news snapshot, then run all unit tests_

- _Bash: Fix entity decoding and the Accept header, then recheck Euronews_

- _Write: ~\Desktop\hh\public\index.html_

- _Write: ~\Desktop\hh\public\icon.svg_

- _Write: ~\Desktop\hh\public\lib\html.js_

- _Write: ~\Desktop\hh\public\app.js_

- _Write: ~\Desktop\hh\public\styles.css_

- _Write: ~\Desktop\hh\.claude\launch.json_

- _Write: ~\Desktop\hh\scripts\e2e.mjs_

- _Bash: Refresh the news snapshot, run unit tests and the browser scenario_

- _Bash: Diagnose Euronews responses and reserve every fifth slot for new topics_

- _Bash: Refresh the snapshot with the honest user agent and rerun the browser scenario_

- _Bash: Refine word learning, check the Igromania feed, rerun all checks_

- _Bash: Look for a replacement games feed_

- _Read: ~\Desktop\hh\docs\screenshots\02-desktop.png_

- _Read: ~\Desktop\hh\docs\screenshots\03-adaptation.png_

- _Read: ~\Desktop\hh\docs\screenshots\01-profile.png_

- _Read: ~\Desktop\hh\docs\screenshots\05-mobile.png_

- _Bash: Apply layout fixes, then rerun unit tests and the browser scenario_

Все 16 источников ответили, сценарий пройден. Смотрю новые снимки и ищу, чем выгрузить историю диалога.

- _Read: ~\Desktop\hh\docs\screenshots\03-adaptation.png_

- _Read: ~\Desktop\hh\docs\screenshots\02-desktop.png_

- _Read: ~\Desktop\hh\docs\screenshots\04-sources-down.png_

- _Read: ~\Desktop\hh\docs\screenshots\06-tablet.png_

- _Bash: Inspect the structure of this session's transcript for the AI history export_

- _Write: ~\Desktop\hh\scripts\export-history.mjs_

- _Write: ~\Desktop\hh\README.md_

- _Bash: Run every check again and export the cleaned AI history_

- _preview_start_

- _javascript_tool_

- _Bash: Check the sample and failure modes and list project files_

- _Bash: Fix keyword dedupe, add an animation check, rerun tests and scenario_

- _Bash: Update scenario expectations and rerun it_

- _Read: ~\Desktop\hh\docs\screenshots\03-adaptation.png_

- _Read: ~\Desktop\hh\docs\screenshots\05-mobile.png_

- _javascript_tool_

- _Bash: Refresh the AI history export and scan the project for personal data_

Я выбрал задание 1, «Личный календарь и новости», и сделал рабочий прототип. Оно самое лёгкое: не нужны ни LLM, ни ключи. Все 36 тестов проходят, как и сценарий «Как проверить» из ТЗ в настоящем Chrome.

Сейчас страница открыта в панели браузера: http://localhost:3210. Позже её можно запустить так:

```powershell
node server.js
```

**Что получилось**
- **Образ:** страница сделана как отрывной календарь. На ней листок дня, привычки с историей, гороскоп, карта Таро, кубик и новости.
- **Новости:** настоящие, из 16 открытых RSS-лент, включая Tengrinews и Курсив. Если ленты не отвечают, страница говорит об этом и предлагает повторить или открыть сохранённый пример.
- **Адаптация:** отметки «Интересно» и «Не интересно» меняют веса тем, источников и слов. Под каждой новостью видно, из чего сложился её счёт. Любую отметку можно отменить, всё обучение — сбросить.

**Что стоит знать перед собеседованием**
- **Место для новых тем:** каждая пятая новость берётся не из интересов пользователя. Без этого при двух интересах вся первая страница состояла только из них.
- **Связь возраста с темами:** это моё допущение, а не данные. Вклад маленький и отключается в профиле. В README это указано.
- **Анимации:** на вашем компьютере они, похоже, отключены в настройках Windows, поэтому листок не будет «отрываться». С включёнными анимациями я это проверил, всё работает.

**Что осталось до сдачи**
1. Сделать коммит. По вашему прежнему правилу для тестовых заданий — без подписи Claude.
2. Создать репозиторий на GitHub и отправить туда проект. В коммитах будет видна почта из настроек git.
3. Перед отправкой выполнить `npm run history`, чтобы в историю AI попал и конец этого диалога.

Запуск, параметры и ограничения описаны в [README.md](README.md), диалог лежит в [01-dialog.md](docs/ai-history/01-dialog.md), скриншоты — в `docs/screenshots`.

Сделать первый коммит в папке `hh`?

## Пользователь

Создай коммит с изменениями из рабочего дерева и понятным сообщением.

## AI

- _Bash: Refresh the AI history, run tests and commit the project_

