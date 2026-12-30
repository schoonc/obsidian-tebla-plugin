# Миграция на ts-fsrs 6 / FSRS-7

Запись о сессии обновления плагина **30 декабря 2026**: `ts-fsrs` 5.2.3 → 6.0.1, модель FSRS-6 → FSRS-7.
Плагин на момент миграции — для личного использования.

## Что изменилось в ts-fsrs 6 (кратко)

Мажорный релиз со сломанной совместимостью:

- `Card.elapsed_days` удалён; поля карточки переведены на camelCase (`dueAt`, `lastReviewAt`, `learningStep`, `scheduledDays`).
- `State`/`Rating` больше не TS-enum, а frozen-объекты (числовые значения те же: New 0, Learning 1, Review 2, Relearning 3; Again 1 … Easy 4). Из-за этого `z.enum(FsrsState)` в zod-схеме перестал работать.
- Старый API (`fsrs()`, `FSRS`, `createEmptyCard`, `generatorParameters`) объявлен устаревшим (работает на FSRS-6, но удалится).
- Новый API: асинхронная фабрика `DefaultScheduler` (по умолчанию FSRS-7), методы `newCard`/`review`/`preview`/`rollback`/`forget`, результат `review` — `{ card, revlog }`.
- FSRS-7: 34 веса (вместо 21), поле `stabilityFast` в карточке, интервалы в дробных днях.
- `engines: node >= 24`.

## Node.js и Obsidian

Версия Node в Dockerfile намеренно повторяет рантайм Obsidian — карта `OBSIDIAN_VERSION_TO_NODE_VERSION` в `npmScripts/internal/getDockerfile.ts`.

- Obsidian 1.16.2 → Node 24.22.3; `minAppVersion` поднят с 1.9.12 до **1.16.2** (старые версии Obsidian плагин больше не поддержит).
- `@types/node` следует за мажором Node: 20.19.11 → 24.19.5.
- `.node-version` / `.nvmrc` → 24.22.3.
- Dockerfile и manifest перегенерируются скриптом `npm run updateMinAppVersion <версия>`.

## Формат файла: v1 → v2

- `CURRENT_FILE_STRUCTURE_VERSION = 2`, версия 1 добавлена в `OLDER_FILE_STRUCTURE_VERSIONS` (`src/domain/constants.ts`).
- Миграция — `src/domain/migration.ts`; вызывается из `FileDataSource.dataToState`, если в файле `version === 1`.

Соответствие полей карточки:

| v1 (ts-fsrs 5) | v2 (ts-fsrs 6) | Примечание |
|---|---|---|
| `due` | `dueAt` | |
| `last_review` | `lastReviewAt` | `null` у новых карточек |
| `learning_steps` | `learningStep` | |
| `scheduled_days` | `scheduledDays` | в FSRS-7 дробные дни |
| `elapsed_days` | — | удалён в ts-fsrs 6 |
| `stability`, `difficulty`, `reps`, `lapses`, `state` | без изменений | |
| — | `stabilityFast` | новое поле FSRS-7 |
| — | `scheduleStatus` | выводится из `state`: New → `"new"`, Learning/Relearning → `"learning"`, Review → `"review"` |
| — | `cardId` | равен `itemId` |

Параметры планировщика (`fsrsParams`) переведены в форму опций `DefaultScheduler`:
`request_retention` → `desiredRetention`, `maximum_interval` → `maximumInterval`, `enable_fuzz` → `enableFuzz`, `enable_short_term` → `enableShortTerm`, `learning_steps` → `learningSteps`, `relearning_steps` → `relearningSteps`.
Веса (`w`) **не персистятся**: FSRS-7 требует 34 веса, старые несовместимы — используются пресет-дефолты библиотеки.

## Сброс памяти карточек и его последствия

Плагин хранит только текущее состояние карточки, **без истории повторений**. Официальный гайд ts-fsrs требует пересчитывать память FSRS-7 через `Reschedule.replay()` по полной истории и запрещает выдумывать `stabilityFast`. Поэтому принято решение:

- память всех мигрированных карточек сброшена к дефолтам новой карточки FSRS-7 (`stability`/`stabilityFast`/`difficulty` = 0);
- сохранены `dueAt`, `lastReviewAt`, `reps`, `lapses`, `state` — карточки приходят в срок как раньше.

Последствия (наблюдались 30.12.2026, это **не баги**):

- колонки Stability/Difficulty показывают 0 у всех карточек, пока они не будут повторены заново;
- сортировка «Unstable first» / «Difficult first» — no-op по той же причине (все значения равны); «Ascending» по дате тоже может ничего не менять, если список уже отсортирован;
- интервалы неточны, пока карточки не переучатся под FSRS-7.

## Миграция при открытии файла

Файл v1 перезаписывается в v2 **сразу при открытии**, а не при первом изменении:

- `FileDataSource.dataToState` возвращает `{ state, migrated }`;
- `teblaView.setViewData` после инициализации store вызывает `Store.flush()` (принудительно отправляет состояние через repository → dataSource), если `migrated === true`.

Раньше файл переписывался только при первом изменении состояния (оценка/добавление карточки).

## Сборка: один main.js

ts-fsrs 6 лениво подгружает модели через dynamic import → rollup разбивает бандл на чанки (`main.js` становился обёрткой над `main-*.cjs`). Obsidian грузит плагин своим лоадером и относительные импорты чанков не резолвит — ошибка `Cannot find module './main-*.cjs'`.

Исправление: `inlineDynamicImports: true` в `rollupOptions.output` (`vite.config.ts`) — все модели инлайнятся, `main.js` снова самодостаточный (~245 КБ). **Не убирать**: без этого плагин не загружается в Obsidian.

## Прочие изменения поведения

- Дефолт `enableFuzz` для новых файлов: `true` (старый `generatorParameters()`) → `false` (дефолт `DefaultScheduler`).

## Проверено

- `tsc -noEmit -skipLibCheck` — чисто;
- `vitest run` — 45/45, включая тест миграции v1→v2 с выученной карточкой (`tests/testData.ts`, `src/data/tests/fileDataSource.spec.ts`);
- production-сборка — один самодостаточный `main.js`;
- реальный Obsidian: `Tebla.md` (91 карточка) мигрировал до v2 при открытии 30.12.2026.

## Если когда-нибудь делать плагин публичным

- Чтобы мигрировать память корректно (а не сбрасывать), нужно хранить историю повторений (revlog) по каждой карточке — тогда станет доступен `Reschedule.replay()`.
- Инфраструктура версионирования формата уже есть (`version` + `OLDER_FILE_STRUCTURE_VERSIONS` + модуль миграции) — расширять её для будущих изменений формата.
- `minAppVersion: 1.16.2` означает, что пользователи со старым Obsidian не смогут загрузить плагин.
- Перед релизом прогнать сценарии на реальном Obsidian: открытие старых файлов, оценка карточек, сохранение.