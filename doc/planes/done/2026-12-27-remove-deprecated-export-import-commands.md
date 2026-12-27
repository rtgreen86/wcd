# Задача: Удалить @deprecated-команды Export/Import

Статус: **выполнено** (2026-12-27) — Follow Up плана [2026-12-19-export](./2026-12-19-export.md) (раздел «Follow Ups», пункт 3). Вынесено из плана 2026-12-27.

## Что нужно сделать

Удалить `@deprecated`-команды v2-экспорта/импорта после реализации реальных операций (решение Q7, 2026-12-20). Условие выполнено: реальные операции работают через workflow-сервисы и `ExportController`/`ImportController`.

Удалить:

- `src/main/models/commands/Export.ts`;
- `src/main/models/commands/Import.ts`;
- их спецификации (`Export.spec.ts`; для `Import.ts` спецификации нет).

Проверено 2026-12-27: потребителей у этих модулей в `src` не осталось (канал `ipc-request-2` и вызывавший его обработчик удалены раньше) — удаление безопасно. После удаления прогнать `npm run typecheck && npm test`; заодно проверить, остались ли другие потребители каталога `models/commands` и типа `Command` из `@shared/infrastructure`.

**Источник:** [doc/planes/done/2026-12-19-export.md](./2026-12-19-export.md) — «Follow Ups» (пункт 3), Q7.

## Результат (2026-12-27)

Удалены `Export.ts`, `Import.ts`, `Export.spec.ts`; опустевший каталог `models/commands/` убран. Других потребителей каталога и типа `Command` из `@shared/infrastructure` в `src` не осталось — сам модуль `src/shared/infrastructure` пока оставлен (кандидат на отдельную зачистку). Обновлены упоминания в `doc/structure.md` и `doc/infrastructure/electron-api.md`. Проверка `npm run typecheck && npm test` — зелёные (23 тест-сьюта, 110 тестов).