# Задача: Привести function-only модули `src/main/services/system/` в соответствие правилу именования файлов

Статус: **выполнено** (2026-12-27) — Follow Up плана [2026-12-19-export](./2026-12-19-export.md) (раздел «Follow Ups», пункт 5). Вынесено из плана 2026-12-27.

## Что нужно сделать

Правило зафиксировано в `AGENTS.md`: модули, экспортирующие только функции, именуются в lowercase kebab-case; класс-модули — PascalCase (им уже соответствуют). Под правило в `src/main/services/system/` попадают:

- `TextFileService.ts` → `text-file-service.ts`;
- `EncryptedFileService.ts` → `encrypted-file-service.ts`;
- `AppDataService.ts` → `app-data-service.ts`;

плюс их спецификации (`*.spec.ts` переименовать синхронно).

Обновить все импорты этих модулей (потребители: workflow-сервисы со спецификациями, `DataStorage.ts`, `handlers3/DataHandler.ts`, `backward-converters/rename-marks.ts`, команды в `models/commands/`).

Замечания по очерёдности и сопровождению:

- сначала выполнить задачу [удаления @deprecated-команд Export/Import](./2026-12-27-remove-deprecated-export-import-commands.md) — `Export.ts`/`Import.ts` тоже импортируют модули из `system/`, но будут удалены;
- после переименования обновить упоминания в документации:
  - `AGENTS.md`: убрать из раздела про именование пример легаси-модуля (`TextFileService.ts`) и поправить формулировку про источник задачи — переименование больше не «follow-up задача в плане экспорта», а отдельный план (этот файл);
  - `doc/structure.md`: описание каталога `services/` — перечисление `TextFileService`, `EncryptedFileService`, `AppDataService`;
  - `doc/infrastructure/electron-api.md`: ссылка на `services/system/TextFileService` в описании канала `data:export`.

Проверка: `npm run typecheck && npm test`.

**Источник:** [doc/planes/done/2026-12-19-export.md](./2026-12-19-export.md) — «Follow Ups» (пункт 5), Q3; правило именования — `AGENTS.md`.

## Результат (2026-12-27)

- Модули переименованы вместе со спецификациями: `TextFileService.ts` → `text-file-service.ts`, `EncryptedFileService.ts` → `encrypted-file-service.ts`, `AppDataService.ts` → `app-data-service.ts`;
- обновлены все импорты и пути `jest.mock` (workflow-сервисы, `DataStorage.ts`, `handlers3/DataHandler.ts`, `backward-converters/rename-marks.ts`, перекрёстные импорты внутри `system/`);
- сначала выполнена предшествующая задача [удаления @deprecated-команд Export/Import](./2026-12-27-remove-deprecated-export-import-commands.md) — `Export.ts`/`Import.ts`/`Export.spec.ts` удалены, опустевший каталог `models/commands/` убран;
- документация обновлена: `AGENTS.md` (пример легаси-модуля заменён на существующие исключения), `doc/structure.md`, `doc/infrastructure/electron-api.md`;
- проверка `npm run typecheck && npm test` — зелёные (23 тест-сьюта, 110 тестов).