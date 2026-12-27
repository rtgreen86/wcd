# Задача: Реализовать защиту операций Export/Import

Статус: **не начато** — незакрытый Follow Up плана [2026-12-19-export](./done/2026-12-19-export.md) (раздел «Follow Ups», пункт 1). Вынесено из плана 2026-12-27.

## Что нужно сделать

В плане экспорта/импорта защита была out of scope: `ProtectionController` проверяет token только формально (реджект при `null`) и стоит лишь в цепочке экспорта (`data:export`); в цепочке импорта (`data:import`, `ImportController`), которая перезаписывает данные приложения, проверок нет вовсе. `ExportContainer` подставляет захардкоженный `'token'`.

1. Реализовать настоящую проверку токена в `ProtectionController` — сверку с `model.sessionTokens`, а не truthiness (контекст — Q1 плана).
2. Решить, нужна ли защита цепочки импорта; при положительном решении — реализовать её.
3. После реализации убрать захардкоженный `'token'` из `ExportContainer` (`src/renderer/features/export/ExportContainer.tsx`).

**Источник:** [doc/planes/done/2026-12-19-export.md](./done/2026-12-19-export.md) — «Follow Ups» (пункт 1), Q1 «Token проверяется формально или не проверяется вовсе?».