# Улучшение: слой services (main process)

Статус: **предложено** (2026-12-16).
Целевая архитектура: `doc/planes/2026-12-15-application-layer-architecture.md` (раздел «Main Process»). Разрыв между планом и кодом: `doc/infrastructure/architecture-layers.md` (§2).

Правило границ из плана: *services не знают про бизнес-правила, models не знают про Electron*. В этом файле — вторая половина правила (services платформенно-независимы и не содержат прикладной политики); первая половина (models) — в `2026-12-16-main-models-layer.md`.

## Текущее состояние

`src/main/services/`:

| Модуль | Роль | Замечания |
|---|---|---|
| `FileSystem.ts` | Чтение/запись, шифрование (node:crypto), пути app-data | **Единственный импорт `app` из `electron`** в ядре сервиса: `buildAppDataPath()` → `app.getPath('userData')`. Все методы статические. |
| `DataStorage.ts` | Обёртка над FileSystem для одного зашифрованного файла (`CONST.DATA_ENCRYPTED_FILENAME`) | Логика «ENOENT → ''» уже здесь — и **дублируется** в `handlers3/DataHandler` (см. задачи). |
| `SecureStorage.ts`, `fileSystemKey.ts` | Ключ шифрования ФС через keytar | Чистые (keytar — native, но не Electron API). |
| `PinGuard.ts` | PIN через keytar | Синглтон (`getInstance()`), чистый. |
| `tokens.ts` | Генерация сессионных токенов | Чистый. |
| `backward-converters/` | Миграции формата marks | `rename-marks.ts` тоже импортирует `app` из `electron`. |

Следствие: тесты (`FileSystem.spec.ts`) вынуждены делать `jest.mock('electron')` ради единственного `app.getPath`; «тестируемость на чистом Node» из плана не достигается.

## Целевое состояние

- Services — транспорт/хранилища/интеграции: **без импортов `electron` и без прикладной политики** (имена файлов, семантика «нет файла = пусто» — политика, её место в models/services-контракте, см. ниже).
- Пути и конфигурация внедряются извне (composition root в main), сервисы тестируются на чистом Node без мока Electron.
- Доступ к зашифрованным файлам приложения — через один сервис-хранилище, без дублирования логики в handlers.

## Задачи

**T1. Убрать `app` из `FileSystem`.**
Заменить `buildAppDataPath()` на внедрение каталога: `FileSystem.configure({ dataDir })` (вызывается один раз в `main.ts` из `app.getPath('userData')`) либо перевод `buildAppDataPath` на параметр. Остальные статические методы (`getTextFile`, `getEncryptedFile`, …) уже чистые — не трогать.
Файлы: `src/main/services/FileSystem.ts`, `src/main/main.ts`.

**T2. То же для `backward-converters/rename-marks.ts`.**
Путь до userData передавать параметром из `InitHandler`/composition root (или через уже настроенный `FileSystem`).
Файлы: `src/main/services/backward-converters/*`, `src/main/handlers3/InitHandler.ts`.

**T3. Единое хранилище зашифрованных файлов.**
Объединить `DataStorage` и логику `DataHandler.getData/putData/wipeData` в один сервис (например, `EncryptedFileStore`: `get(key)`, `put(key, content)`, `wipe(key)` с политикой `<key>.enc` и «ENOENT → ''» внутри). Убрать дубль из handlers (перенос вызовов — в задаче T3 файла `2026-12-16-main-models-layer.md`).
Файлы: `src/main/services/DataStorage.ts`, `src/main/handlers3/DataHandler.ts`.

**T4. Зафиксировать правило границ в документации.**
В `doc/structure.md` (или отдельный раздел) записать: services = примитивы ввода-вывода и интеграции; прикладная политика (имена файлов, дефолты, миграции форматов) — в models/commands или явном сервис-контракте. Правило из плана 2026-12-15 должно быть записано «в явном виде», иначе границы поплывут (прямая цитата плана).

## Зависимости

- T1–T3 не зависят друг от друга, но T3 логически связан с переносом бизнес-логики из handlers (`2026-12-16-main-models-layer.md`, T1) — согласовать, где живёт политика ключей.
- До выполнения: ничего не блокируется.

## Проверка

- `npm run typecheck && npm test` зелёные.
- В `src/main/services/` нет `import … from 'electron'` (кроме модулей ОС-интеграции, если появятся — диалоги и т.п.; сейчас таких нет).
- `FileSystem.spec.ts` не требует `jest.mock('electron')` для путей (каталог передаётся в тесте напрямую).