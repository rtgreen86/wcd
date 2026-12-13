# Архитектура слоёв приложения

Документ сравнивает **планируемую** архитектуру слоёв (`doc/planes/2026-12-15-application-layer-architecture.md`) с **текущим состоянием кода** (инвентаризация от 2026-12-16). Детали IPC-контрактов и трёх поколений electronAPI — в `doc/infrastructure/electron-api.md`; общая схема приложения — в `doc/structure.md`.

Условные обозначения: ✅ сделано · ⚠️ частично · ❌ отсутствует.

## 1. Платформенная схема (из плана)

```
main process                      renderer
─────────────                     ─────────
controllers  → IPC-события        Components   (чистые, props-only)
    │                            Containers     (async, хуки, services)
models       → бизнес-логика       │ Context + reducer (состояние UI)
    │                            Services     (DataService: get/put/export/import)
services     → БД, ФС, ОС             │
               electronAPI ◄── preload ──► window.electronAPI*
```

Правило границ из плана: *services не знают про бизнес-правила, models не знают про Electron*. Явно нигде не зафиксировано.

## 2. Main process

| Слой плана | Состояние | Что есть / чего не хватает |
|---|---|---|
| `main/services/*` | ✅ ⚠️ | Есть: `FileSystem`, `SecureStorage`, `PinGuard`, `DataStorage`, `tokens.ts`, `backward-converters/`. ❌ Граница плывёт: `FileSystem.ts` и `rename-marks.ts` импортируют `app` из `electron` — сервисы не платформенно-независимы (тесты вынуждены делать `jest.mock('electron')`). |
| `main/models/*` | ⚠️ | `Model.ts` — по сути мутабельный holder состояния (`data`, `fsKey`, `sessionTokens`), без сервисов и методов. Есть зачаток бизнес-логики: команды `models/commands/Export.ts`, `Import.ts` (с тестом на Export). ❌ Нет DI: модели получают зависимости импортом, не конструктором; services вызываются статически из handlers. |
| `main/controllers` | ⚠️ | Каталог есть, но содержит только `init.ts` (регистрация каналов + подписка цепочек). Роль контроллеров фактически играют цепочки `handlers/` (v1) и `handlers3/` (v3). ❌ Не тонкие: например, `DataHandler.getData/putData/wipeData` содержат бизнес-логику — формирование имени файла `${key}.enc`, семантику «ENOENT → пустая строка», ветвления ошибок. По плану это должно быть в model/service. |

Детали плана против кода:

| Требование плана | Состояние |
|---|---|
| Валидация входа renderer'а (zod) на стороне main | ❌ zod отсутствует (нет в зависимостях). Валидация минимальна и разрознена: `ProtectionHandler` проверяет непустоту `payload.token`; handlers3 сами делают проверки key/content. |
| Единый формат ошибок через IPC (`{ok, data}` / `{ok:false, error}`) | ⚠️ Частично: v3 использует `{type, status:'success'\|'fail', payload}`, но preload-catch при ошибке возвращает `payload: <string>` вместо `{message, error?}` (несогласованность с типом); v1 — `{success:boolean, message}`. Два формата сосуществуют. |
| Общий пакет типов main/preload/renderer | ✅ `src/shared/types/ipc.d.ts` — карты `IpcRequestMap`/`IpcResponseMap`, дженерики `IpcRequestFor<T>`/`IpcResponseFor<T>`. ❌ Но: файл продублирован (`src/shared/ipc-types.d.ts`), тип `data` в `data:export` нигде не определён (TS2304, скрыт `skipLibCheck`). |
| Список каналов в одном месте | ❌ Строки-каналы разбросаны: `'ipc-dispatch'`, `'ipc-request'`, `'ipc-request-2'`, `'get-system-locale'`, `'show-about'` — литералы и в preload, и в main. Endpoint'ы старого поколения (`'get:check-has-pin'`, `'put:pin'`…) живут строками внутри `api.ts`. |
| DI в main (models получают services через конструктор) | ❌ Только `Model` передаётся в конструктор handlers/commands; services импортируются напрямую. |

## 3. IPC / preload

| Требование плана | Состояние |
|---|---|
| Preload создаёт узкие функции для renderer (примеры: `getData`, `putData`, `showAboutDialog`, `exportData`) | ⚠️ Только для v2 (`electronAPI2.export()`) и части v1 (`electronAPI.showAbout()`, не используется). Основное поколение v3 экспонирует **универсальный** `dispatch(request)` вместо набора именованных функций. Три поколения IPC сосуществуют (подробности — в `electron-api.md`). |
| Не пробрасывать `ipcRenderer` целиком | ✅ Так и есть: наружу идут только конкретные инвоки. ❌ Оговорка: `electronAPI.ipcRequest(request)` фактически пропускает произвольный `{endpoint, payload}` как через мост v1 — узость формальная. |
| Подписки main → renderer: `onXxx(callback)` с функцией отписки (прогресс экспорта, «файл изменён снаружи», события меню) | ❌ Отсутствуют полностью: нет ни `webContents.send`, ни `ipcRenderer.on` в коде. При появлении долгих операций (экспорт/импорт) сигнатуры придётся переделывать — как и предупреждал план. |
| Долгие операции: прогресс и отмена заранее | ❌ Нет ни прогресса, ни отмены; v3-хендлеры `data:export`/`data:import` — заглушки, реальная логика только в v2 (`models/commands/*`). |
| Меню принадлежит main; renderer сообщает состояние для enabled-флагов | ⚠️ Меню в main ✅ (`menu/AppMenu.ts`), `AppMenu.handleSignIn/handleSignOut` вызываются из v1-хендлеров. Но тела методов закомментированы, пункты Export/Import жёстко `enabled: false`; IPC-сигналов «документ открыт / можно экспортировать» от renderer нет. Логика enabled-флагов фактически не работает. |

## 4. Renderer

| Слой плана | Состояние |
|---|---|
| Services — нижний уровень: абстрактные сервисы (`DataService`: get, put, export, import) | ⚠️ `src/renderer/api.ts` — фасад над electronAPI с частичным доменным языком: `getMarks`/`putMarks`/`wipeMarks` (нормализуют ошибки, сериализуют JSON), но рядом живут сырые `getData`/`putData`/`wipeData`, возвращающие **IPC-типы как есть** (план запрещает протаскивать ipc-типы выше сервисного слоя). ❌ Нет интерфейса `DataService` и реализаций `ElectronDataService`/`MockDataService`; выбор реализации не вынесен в composition root — вызовы идут напрямую к глобалам `window.electronAPI*`, причём `electronAPI3` не типизирован вовсе (4×TS2552). |
| React Context хранит загруженный документ как состояние UI | ✅ Министор на Context + reducer (без Redux): `contexts/state-context`, `state/state.ts` (`year`, `marks`, `isLoading`, `isDirty`), чистый reducer в `reducers/reducer.ts` (+тесты). Ответвляет «document» → пока только `marks`. |
| dispatcher и actions — синхронные изменения состояния | ✅ `actions/action.ts`, `action-creators.ts`, хуки `useDispatch`/`useStore` (`hooks/state.ts`). |
| Containers: логика, async-операции, обращения к services, колбэки вниз через props | ✅ Образцовый пример — `components/calendar-container.tsx`: грузит marks при `isLoading`, сохраняет при `isDirty` (отложенная запись на диск), рендерит презентационный `YearCalendar`. Частично async живёт и в hooks/компонентах (`useAuth`). |
| Components отображают данные из props; листовые компоненты без data-хуков | ⚠️ В основном так (Calendar-библиотека, UIKit). ❌ Смесь Generations: легаси `.jsx`-файлы (`MainScreen.jsx`, `back-panel.jsx`, часть Toolbar); некоторые компоненты дёргают API/глобалы напрямую (`InitScreen` → `electronAPI.getSystemLocale()`, `SettingsScreen` → `exportData/importData`). |

## 5. Общие замечания плана

| Требование | Состояние |
|---|---|
| Безопасность: `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, CSP, ограничение навигации и `window.open` | ⚠️ В `webPreferences` задан только `preload` — остальные флаги работают «по умолчанию» (в Electron ≥20 `contextIsolation`/`sandbox` включены по умолчанию при выключенном `nodeIntegration`), но **явно не зафиксированы**. CSP в `index.html` отсутствует (есть только комментарий-ссылка). Ограничений навигации нет: ни `setWindowOpenHandler`, ни `will-navigate`. |
| Тестируемость: models/services main на чистом Node; renderer services с моками | ⚠️ Тесты есть (`Export.spec.ts`, `FileSystem.spec.ts`, `PinGuard.spec.ts`, `reducer.spec.ts`, snapshot-тесты Calendar), но main-сервисы тестируются через `jest.mock('electron')` из-за импорта `app` внутри — «чистый Node» не достигается. Renderer-services как отдельных модулей с моками нет (см. §4). |
| Миграция схемы данных и обработка повреждённых файлов — «добавить позже» | ⚠️ Опережает план: `services/backward-converters/` (`BackwardFacade`, `rename-marks`) уже делает миграцию старого формата marks в `InitHandler`. Обработка повреждённых файлов по-прежнему не покрыта. |

## 6. Сводка пробелов (по приоритету внедрения)

1. **Убрать дубль IPC-типов** (`src/shared/ipc-types.d.ts` ≡ `src/shared/types/ipc.d.ts`) и определить тип `data`; вынести имена каналов в общий константный модуль. — дешёвое, снимает TS2649/TS2300/TS2552.
2. **Единый формат ошибок IPC**: согласовать fail-payload preload-catch с типом `{message, error?}`; после унификации на v3 — убрать v1/v2-экспозиции (`ipcRequest`, `electronAPI2`, неиспользуемый `showAbout`).
3. **Renderer-services**: ввести интерфейс `DataService` (get/put/export/import/marks), реализация поверх typed-dispatch, composition root; перестать возвращать IPC-типы из `api.ts`; типизировать `electronAPI3`.
4. **Main: тонкие контроллеры + DI**: вынести бизнес-логику из handlers3 (имена файлов, семантика ENOENT) в models/commands; services внедрять через конструктор; убрать импорт `app` из платформенных сервисов (передавать путь/каталог).
5. **Подписки main → renderer** (`onXxx(callback)` + отписка) — заделать до реализации реального экспорта с прогрессом, иначе переделка сигнатур гарантирована.
6. **Валидация входа** (zod или аналог) в v3-хендлерах вместо ручных проверок.
7. **Безопасность явно**: `sandbox: true`, CSP-meta, `setWindowOpenHandler({action:'deny'})` / `will-navigate`.
8. **Меню ↔ состояние**: включить/оживить `AppMenu.handleSignIn/Out`, передавать renderer-сигналы для enabled-флагов Export/Import.

## 7. Связанные документы

- `doc/planes/2026-12-15-application-layer-architecture.md` — исходный план слоёв.
- `doc/infrastructure/electron-api.md` — инвентаризация IPC-поколений и типов (2026-12-13).
- `doc/structure.md` — общий архитектурный обзор приложения.