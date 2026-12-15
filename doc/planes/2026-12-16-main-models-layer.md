# Улучшение: слой models (main process)

Статус: **предложено** (2026-12-16).
Целевая архитектура: `doc/planes/2026-12-15-application-layer-architecture.md` (раздел «Main Process»). Разрыв: `doc/infrastructure/architecture-layers.md` (§2). Связанные файлы: `2026-12-16-main-services-layer.md` (платформенная независимость services), `2026-12-16-main-controllers-layer.md` (тонкие контроллеры).

## Текущее состояние

- `src/main/models/Model.ts` — мутабельный holder состояния (`data`, `fsKey`, `sessionTokens: Set<string>`), **без методов и зависимостей**.
- Бизнес-логика рассредоточена по handlers3: `DataHandler` строит имя файла `${key}.enc`, решает «ENOENT → пустая строка», маппит ошибки в IPC-ответы; `InitHandler` содержит трёхветочную нормализацию ошибок. Это нарушает правило «controllers тонкие, логики там быть не должно».
- Единственная настоящая бизнес-логика — команды `models/commands/Export.ts`, `Import.ts` (используются только v2-пайплайном; у Export есть тест). Направление правильное, но команды вызывают сервисы статическим импортом (`FileSystem.putTextFile`), а не через внедрённые зависимости.
- DI частично: `Model` передаётся в конструктор handlers/commands, но services внутрь Model не внедряются и импортируются напрямую.

## Целевое состояние (по плану)

- Model содержит высокоуровневую бизнес-логику main-процесса; при необходимости использует services.
- Services-зависимости модели внедряются через конструктор — «сильно упрощает тесты без Electron» (цитата плана).
- Handlers (controllers) только маршрутизируют и маппят ответы; прикладная политика живёт в models/commands.

## Задачи

**T1. Наделить Model методами и внедрить зависимости.**
Конструктор `Model(deps)` получает хранилище (см. T3 файла services — `EncryptedFileStore`/расширенный `DataStorage`), token store, PIN-сервис. Методы-кандидаты:
- `init()` — инициализация ключа ФС + миграции (`initializeFSKey`, `BackwardFacade`) — сейчас в `InitHandler`;
- `getData(key)` / `putData(key, content)` / `wipeData(key)` — политика `<key>.enc` и «ENOENT → ''» — сейчас в `DataHandler`;
- `signIn(pin)` / `signOut()` / `hasToken(token)` — жизненный цикл сессии (`sessionTokens`, `fsKey`) — сейчас размазан между v1-хендлерами и handlers3 `ProtectionHandler`.

**T2. Привести команды к DI.**
`models/commands/Export.ts`, `Import.ts`: получать filesystem/хранилище через конструктор, а не `import FileSystem from '@main/services/FileSystem'`. Добавить команды (или методы Model) для операций, которые сейчас-заглушки в `handlers3/ExportHandler` (`data:export`, `data:import`) — реальная логика живёт в v2; после унификации IPC (см. `2026-12-13-fix-preload-types-error.md`, Q2-вариант б) v3-хендлер должен дёргать эти же команды.

**T3. Composition root для main.**
Одно место сборки графа зависимостей (расширение `main.ts` или новый `src/main/composition.ts`): создать services → внедрить в Model → передать Model в handlers при подписке (`handlers3/subscribe.ts`, `handlers/subscription.ts`). Убрать статические импорты services из моделей и команд.

**T4. Тесты models на чистом Node.**
Юнит-тесты Model/команд с mock-хранилищем (без Electron, без `jest.mock('electron')`): политика ключей, ENOENT-семантика, очистка сессии. Образец — существующий `Export.spec.ts`.

## Зависимости

- T1 зависит от T3 файла `2026-12-16-main-services-layer.md` (единое хранилище зашифрованных файлов) — либо делать синхронно, приняв интерфейс хранилища заранее.
- T2 связан с миграцией IPC v1/v2 → v3 (отдельная задача в `2026-12-13-fix-preload-types-error.md`, Q2): команды должны быть готовы к вызову из handlers3.
- Порядок: services (T1–T3) → models (этот файл) → controllers (`2026-12-16-main-controllers-layer.md`).

## Проверка

- `npm run typecheck && npm test` зелёные; новые тесты Model проходят без Electron.
- В `models/` нет прямых вызовов статических методов FileSystem/DataStorage — только внедрённые зависимости.
- Handlers3 больше не содержат прикладной политики (перенесена в model) — подтверждается задачами из файла controllers.