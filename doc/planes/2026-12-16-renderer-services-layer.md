# Улучшение: слой services (renderer process)

Статус: **предложено** (2026-12-16).
Целевая архитектура: `doc/planes/2026-12-15-application-layer-architecture.md` (раздел «Renderer»). Разрыв: `doc/infrastructure/architecture-layers.md` (§4). Связанные файлы: `2026-12-13-fix-preload-types-error.md` (R8/R9 — выделение каталога `src/renderer/api/`, единый `window.electronAPI`).

## Текущее состояние

`src/renderer/api.ts` — фасад, но не сервисный слой по определению плана:

- Три поколения backend'а в одном файле: v1 (`ipcRequest`: `checkPinExists`, `getToken`, `signOut`, `setPin`, `removePin`), v2 (`electronAPI2.export/dispatch`: `exportData`, `importData`), v3 (нетипизированный глобал `electronAPI3`: `init`, `getData`, `putData`, `wipeData` — 4×TS2552).
- Частичный доменный язык уже есть: `getMarks`/`putMarks`/`wipeMarks` сериализуют JSON, нормализуют ошибки (`marks.json` захардкожен внутри) — это зачаток `DataService`.
- IPC-типы протекают наружу: публичные `getData`/`putData`/`wipeData` возвращают сырой `IpcResponse` — компоненты получают транспортный формат вместо домена (план запрещает: «Типы электронного API не должны утекать выше ElectronDataService»).
- Нет интерфейса сервиса, нет реализаций `ElectronDataService`/`MockDataService`, нет composition root: вызовы идут напрямую к глобалам `window.electronAPI*`.

## Целевое состояние (по плану)

- Нижний уровень renderer — services с доменным языком (`DataService.save(doc)` вместо `putData(json)`), преобразованием данных, нормализацией ошибок.
- Интерфейс сервиса описан отдельно; реализации — `ElectronDataService` и `MockDataService`; выбор — в одном месте (composition root), передача через Context или DI. UI не знает ни про Electron, ни про мок.

## Задачи

**T1. Доменные типы сервисов.**
Создать `src/renderer/services/types.ts`: интерфейс `DataService` (или разбить на `MarksService`, `AuthService`, `TransferService` — выбор гранулярности фиксируется отдельным решением, KTD) с доменными сигнатурами: `getMarks(): Promise<Marks[]>`, `saveMarks(marks)`, `setPin(...)`, `exportData()`, `importData()` и т.п. Ошибки — доменный тип (`DataServiceError` с `code`), а не сырые ответы IPC. IPC-типы (`IpcResponse*`) в публичной сигнатуре сервисов запрещены.
Зависимость: план 2026-12-13 (R8) — каталог `src/renderer/api/` с `electronAPI.ts`/`index.ts` должен существовать, чтобы сервисы строились поверх одного typed-API.

**T2. `ElectronDataService`.**
Реализация интерфейса поверх функций `api/electronAPI.ts`: перевод доменных вызовов в dispatch-запросы v3, разбор `{status:'success'|'fail', payload}` в результат/исключение. Сюда же переезают `getMarks`/`putMarks`/`wipeMarks` (текущая логика `marks.json`). Файлы: новый `src/renderer/services/electronDataService.ts`; `api.ts` остаётся транспортным фасадом (или вливается, см. KTD).

**T3. `MockDataService` + composition root.**
In-memory реализация (marks в Map/Promise) для тестов и dev-режима. Выбор реализации — в одном месте: `src/renderer/services/createServices.ts`, результат отдаётся через React Context (согласуется с существующим mini-store на Context — `state-provider`). Признак окружения (mock vs electron) определяется в одном условии, не «протечёт» в компоненты.

**T4. Перевод потребителей.**
`calendar-container` (getMarks/putMarks), `SettingsScreen` (export/import), `useAuth`/`LoginForm`/`PinCodePanel`/модалки PIN — на интерфейс сервиса через Context, а не на функции api.ts напрямую. Глобальный доступ к `window.electronAPI*` вне сервисного слоя исключается (усиливает R8/R9 плана 2026-12-13).

**T5. Тесты сервисов.**
Юнит-тесты `ElectronDataService` с моком `window.electronAPI` (формат success/fail, ошибки) и смоук-тесты `MockDataService` на контракт интерфейса (один набор тестов на обе реализации).

## Зависимости

- T1–T2: после R8 плана 2026-12-13 (или синхронно с ним — каталог `api/` можно завести в своём T4 тоже).
- T3 независимо от миграции v1/v2 → v3: интерфейс сервисов скрывает поколения, поэтому перевод auth на typed-контракт (Q2-б плана 2026-12-13) станет правкой одной реализации, а не всех потребителей. Это главная ценность слоя.
- T4 — после T1–T3; затрагивает UI-файл (`2026-12-16-renderer-ui-layer.md`, T2).

## Проверка

- `npm run typecheck && npm test` зелёные; TS2552 закрыты (совместно с планом 2026-12-13, R6).
- Grep: `IpcResponse`/`electronAPI` не встречаются в файлах UI и хуков — только в `services/electronDataService.ts` и транспортном фасаде.
- Тест: UI-тест контейнера с `MockDataService` проходит без Electron-глобалов.