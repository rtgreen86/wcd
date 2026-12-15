# Улучшение: слой UI (renderer process): containers, hooks, components

Статус: **предложено** (2026-12-16).
Целевая архитектура: `doc/planes/2026-12-15-application-layer-architecture.md` (разделы «Renderer», «Хуки и контейнеры»). Разрыв: `doc/infrastructure/architecture-layers.md` (§4). Связанный файл: `2026-12-16-renderer-services-layer.md` (services — источник данных для контейнеров).

## Текущее состояние

Что уже соответствует плану:

- ✅ Mini-store на React Context + reducer (без Redux): `state/`, `actions/`, `reducers/`, хуки `useStore`/`useDispatch`; контексты — `contexts/state-context`. Редьюсер чистый, использует set-операции из `src/lib/set-op`.
- ✅ Образцовый контейнер: `components/calendar-container.tsx` — загрузка marks при `isLoading`, отложенное сохранение при `isDirty`, рендер презентационного `YearCalendar` с колбэками.
- ✅ Листовые компоненты библиотеки Calendar в основном чистые (props-only) + snapshot-тесты.

Что нарушает план:

- ❌ Прямой доступ компонентов к backend'у мимо сервисов: `InitScreen.tsx` вызывает глобал `electronAPI.getSystemLocale()`; части экранов дёргают api.ts напрямую в телах компонентов вместо контейнеров/хуков (`SettingsScreen`: export/import).
- ⚠️ Асинхронщина местами живёт не только в контейнерах: инлайн-`async` функции внутри `useEffect` компонентов, без единого хука-обёртки (план: «Асинхронные операции … либо в React Containers либо в hooks»).
- ⚠️ Легаси `.jsx` без типов: `MainScreen.jsx`, `back-panel.jsx`, UIKit `Toolbar.jsx`, `HorizontalToolbar.jsx` — prop-типы не проверяются, правило «листовые компоненты чистые» не автоматизируется.
- ❌ Нет хуков уровня фичи (`useDocument`, `useExport`) — контейнер-эквивалент `calendar-container` дублирует паттерн загрузи/сохрани вручную.

## Целевое состояние (по плану)

- Листовые компоненты: только props, без хуков доступа к данным и сервисам.
- Контейнер (уровень фичи/экрана): вызывает хуки (`useDocument`, `useExport`), собирает данные и колбэки, отдаёт вниз через props; сам почти без разметки, рендерит презентационный компонент.
- Асинхронные операции — в контейнерах или хуках.

## Задачи

**T1. Хуки доступа к данным.**
Создать `src/renderer/hooks/useMarks.ts` (обёртка над `DataService` из файла services): загрузка при монтировании, сохранение по флагу dirty, статусы loading/error. `calendar-container` переводится на хук — инлайн-логика `useEffect`+api уходит в хук. Аналогично по мере необходимости: `useExport`, `useAuth` (существует — привести к тому же стилю).

**T2. Убрать прямой доступ компонентов к backend'у.**
`InitScreen.getSystemLocale()` → через api-слой/сервис (минимальная правка по R9 плана 2026-12-13 допустима как промежуточная); `SettingsScreen` export/import → контейнер/хук над сервисом. Критерий: в `components/screens/*` нет импортов api/services и обращений к `window.*`.

**T3. Конвертация легаси `.jsx` → `.tsx`.**
`MainScreen.jsx`, `back-panel.jsx`, UIKit-файлы: перенести типы props (можно черновые, `Record<string, unknown>` с последующим уточнением), не меняя поведение; snapshot-тесты Calendar остаются якорем. Делать точечно по touched-файлам, не переформатировать репозиторий wholesale (см. AGENTS.md про oxfmt).

**T4. Зафиксировать правило «листовые компоненты чистые».**
Записать правило в `doc/structure.md` (или `doc/infrastructure/architecture-layers.md` как ссылку): data-хуки и сервисы — только в контейнерах/hooks; листовые компоненты получают всё через props. Опционально: lint-правило `react-hooks`-ограничения или review-чеклист. **Не** создавать каталог `features/` в рамках этой задачи — feature-реорганизация renderer остаётся планом (`doc/features/*`), не текущим состоянием.

## Зависимости

- T1 зависит от T2/T3 файла `2026-12-16-renderer-services-layer.md` (хук должен вызывать сервис, а не api.ts) — либо временно на api.ts с последующей заменой импорта в одном месте хука.
- T2 согласуется с R8/R9 плана 2026-12-13 (границы объёма миграции).
- T3, T4 — независимо.

## Проверка

- `npm run typecheck && npm test` зелёные; snapshot-тесты Calendar не изменились (поведение UI не затронуто).
- Grep по `src/renderer/components`: обращений к `window.electronAPI*` и импортов `../api`/services — 0.
- Ревью: асинхронные операции — только в хуках/контейнерах ( T1 ), листовые компоненты не имеют `useContext`/data-хуков.