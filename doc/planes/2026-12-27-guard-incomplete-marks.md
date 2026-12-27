# Задача: Защитить экспорт/импорт от работы с неполными marks

Статус: **не начато** — незакрытый Follow Up плана [2026-12-19-export](./done/2026-12-19-export.md) (раздел «Follow Ups», пункт 7). Вынесено из плана 2026-12-27.

## Что нужно сделать

Замечание #2 ревью [doc/reviews/2026-12-27-export-import.md](../reviews/2026-12-27-export-import.md): при `isLoading` или упавшей начальной загрузке `getMarks`:

- экспорт молча перезаписывает `wc-export.json` пустым `data: {}`;
- autosave после импорта может перезаписать `marks.json` одними только импортированными ключами.

Сейчас `canExport` в `ExportContainer` всегда `true`. Нужно привязать `canExport`/`canImport` к `!store.isLoading` или проверять загруженность marks внутри `exec*`-функций контейнеров.

**Источник:** [doc/planes/done/2026-12-19-export.md](./done/2026-12-19-export.md) — «Follow Ups» (пункт 7); ревью [doc/reviews/2026-12-27-export-import.md](../reviews/2026-12-27-export-import.md), замечание #2.