# Задача: Привести function-only модули `src/main/services/system/` в соответствие правилу именования файлов

Статус: **не начато** — незакрытый Follow Up плана [2026-12-19-export](./done/2026-12-19-export.md) (раздел «Follow Ups», пункт 5). Вынесено из плана 2026-12-27.

## Что нужно сделать

Правило зафиксировано в `AGENTS.md`: модули, экспортирующие только функции, именуются в lowercase kebab-case; класс-модули — PascalCase (им уже соответствуют). Под правило в `src/main/services/system/` попадают:

- `TextFileService.ts` → `text-file-service.ts`;
- `EncryptedFileService.ts` → `encrypted-file-service.ts`;
- `AppDataService.ts` → `app-data-service.ts`;

плюс их спецификации (`*.spec.ts` переименовать синхронно).

Обновить все импорты этих модулей (потребители: workflow-сервисы со спецификациями, `DataStorage.ts`, `handlers3/DataHandler.ts`, `backward-converters/rename-marks.ts`, команды в `models/commands/`).

Замечания по очерёдности и сопровождению:

- сначала выполнить задачу [удаления @deprecated-команд Export/Import](./2026-12-27-remove-deprecated-export-import-commands.md) — `Export.ts`/`Import.ts` тоже импортируют модули из `system/`, но будут удалены;
- после переименования обновить пример в `AGENTS.md` (упоминание легаси-модуля `TextFileService.ts`).

Проверка: `npm run typecheck && npm test`.

**Источник:** [doc/planes/done/2026-12-19-export.md](./done/2026-12-19-export.md) — «Follow Ups» (пункт 5), Q3; правило именования — `AGENTS.md`.