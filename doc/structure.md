# Структура проекта Woman Calendar

Описание структуры проекта `woman-calendar-by-malokhatko` (v0.2.3-alpha).

## Назначение и стек

Настольное приложение-календарь для Windows/Linux/macOS на **Electron** + **React**.

- **Оболочка:** Electron, Electron Forge (сборщик/паковщик), Vite как бандлер для main / preload / renderer.
- **UI:** React 19, react-router-dom (`MemoryRouter`), Bootstrap 5, собственные CSS-модули и стили.
- **Состояние:** собственный mini-Store на React Context + reducer + actions (без Redux), операции с наборами — через `src/lib/set-op`.
- **Безопасность:** шифрование файлов AES-192-CBC (`node:crypto` в main), хранение секретов через `keytar`, PIN-защита.
- **Язык/инфраструктура:** TypeScript 5, Jest (+ Testing Library), oxlint / oxfmt.
- **Локализация:** i18next / react-i18next (кии `i18next-cli`).

## Дерево каталогов (верхний уровень)

```
wcd/
├── __mocks__/            # моки для Jest: electronMock.js, styleMock.js
├── doc/                  # документация проекта (components/, features/, planes/, protection.txt)
├── images/               # иконки приложения для установщиков (.ico и пр.)
├── node_modules/         # зависимости
├── out/                  # артефакты сборки electron-forge (packaged-приложение)
├── .vite/                # скомпилированный бандл main/preload/renderer (entry "main" в package.json → .vite/build/main.cjs)
├── src/                  # весь исходный код приложения (см. ниже)
├── .babelrc              # конфиг Babel (ts-jest / тесты)
├── .oxfmtrc.json         # конфиг форматтера oxfmt
├── .oxlintrc.json        # конфиг линтера oxlint
├── const.ts              # APPLICATION_NAME — имя приложения из package.json
├── forge.config.mts      # конфиг electron-forge ( makers, плагины Vite/Fuses/AutoUnpackNatives )
├── index.html            # HTML-оболочка renderer (точка монтирования React, CSP)
├── jest.config.js        # конфиг Jest
├── package.json          # скрипты и зависимости
├── tsconfig.json         # TypeScript + пути-алиасы (@shared, @main, @api, @components)
└── vite.{main,preload,renderer}.config.mts  # конфиги Vite для трёх слоёв Electron
```

## Структура `src/`

Проект следует классической для Electron архитектуре **три слоя процессов**: `main` (главный процесс), `preload` (безопасный мост), `renderer` (UI в Chromium-окне). Плюс каталог, не привязанный к одному слою: `shared` (общий код, включая единый модуль IPC-типов). Глобальные объявления типов более не ambient: они собраны в модулях `src/shared/types/ipc.ts` и `src/preload/electron-api.d.ts`.

```
src/
├── main/            # Главный процесс Electron
├── preload/         # Preload-скрипт — мост между main и renderer
├── renderer/        # React-приложение (UI)
├── shared/          # Общий код, используемый несколькими слоями
└── lib/             # Чистые утилиты без зависимостей от Electron/React
```

### `src/main/` — главный процесс

Точка входа: **`main.ts`**. Создаёт окно `BrowserWindow`, подключает preload, регистрирует меню и IPC-обработчики.

| Модуль | Назначение |
|---|---|
| `main.ts` | Жизненный цикл приложения: `whenReady()` → создание Model и вызов `initControllers(model)` → создание окна; загрузка URL в dev-режиме или файла в production |
| `controllers/` | Слой контроллеров и точка регистрации IPC в main: `init.ts` (прямые каналы `show-about`/`get-system-locale`, dedicated-каналы `data:export`/`data:import` типизированной обёрткой `handle()` + вызов подписок обработчиков), `Handler` (асинхронная цепочка ответственности, `Handler.chain`), `ProtectionController`, `ExportController`, `ImportController` |
| `SysInfo.js` | Сведения о системе для панели About |
| `CONST.ts` | Константы main-процесса: имя шифрованного файла (`marks.json.enc`), параметры AES (алгоритм, размеры IV/ключа), лимиты попыток разблокировки PIN, имя сервиса keytar, длина токена |
| `menu/AppMenu.ts` | Меню приложения |
| `models/Model.ts` | Общее состояние main-процесса: `data`, `fsKey` (ключ расшифровки файла), `sessionTokens` (множество активных сессионных токенов). Один экземпляр создаётся в `main.ts` и передаётся всем обработчикам |
| `models/commands/` | Команды импорта/экспорта данных (`Import.ts`, `Export.ts`) + тесты — **`@deprecated`**, оставлены как референс логики (удаление — Follow Ups плана `doc/planes/done/2026-12-19-export.md`) |
| `services/` | Сервисный слой: **`system/`** (`TextFileService` — чтение/запись файлов открытого текста, `EncryptedFileService`, `AppDataService`, `helpers`), **`workflow/`** (`export-service.ts` / `import-service.ts` — запись в файл и чтение из файла экспорта `%USERPROFILE%\Documents\wc-export.json`; путь — константа внутри сервисов, базовую директорию даёт `app.getPath('documents')`); плюс legacy-сервисы: **`FileSystem.ts`** (шифрованные чтение/запись файлов в каталоге application data), **`SecureStorage.ts`** (keytar: get/put/remove secret), **`PinGuard.ts`**, **`DataStorage.ts`** (обёртка FileSystem для основного файла данных), **`tokens.ts`**, **`fileSystemKey.ts`** (генерация/получение ключа файловой системы), **`backward-converters/`** (`BackwardFacade`, конвертер `rename-marks`) — миграция старых форматов данных |
| `handlers/` | **IPC-обработка версии 1**: `IpcHandler` — базовый абстрактный обработчик по цепочке ответственности (`Handler.CreateChain`), `CheckHasPinHandler`, `PinHandler`, `ProtectionHandler`; точка подписки — **`subscription.ts`** (хендлеры v2 и `ExportHandler` удалены вместе с поколением v2) |
| `handlers3/` | **IPC-обработка версии 3**: `Handler<T,K>` — абстрактный обработчик с асинхронной цепочкой (`Handler.chain`), `AuthHandler`, `InitHandler`, `ProtectionHandler`, `ChangePinHandler`, `DataHandler`, `UnsupportedHandler`; точка подписки — **`subscribe.ts`** |

### `src/preload/` — мост процессов

Файлы: **`preload.ts`** (мост) и **`electron-api.d.ts`** (расширение `Window`: `electronAPI`). Через `contextBridge.exposeInMainWorld` renderer'у экспонируется **единый типизированный API** — унификация поколений выполнена 2026-12-19 (план `doc/planes/done/2026-12-13-fix-preload-types-error.md`, U3/U5):

- `window.electronAPI` — единый объект: `dispatch` (контракт v3, канал `ipc-dispatch`), `getSystemLocale` (`get-system-locale`), `exportData`/`importData` (dedicated-каналы `data:export`/`data:import`, план `doc/planes/done/2026-12-19-export.md`), `ipcRequest` (v1, канал `ipc-request`), `showAbout` (`show-about`, @deprecated — не используется). Типы — явные сигнатуры из контракта `src/shared/types/ipc.ts` (`import type`; алиасы в `vite.preload.config.mts` нет — type-only импорты стираются при сборке); производный тип поверхности — `export type ElectronAPI = typeof electronAPI`.
- `window.electronAPI2` — **удалён** 2026-12-20 вместе с поколением v2 (шим, канал `ipc-request-2`, типы `WCD`/`ElectronAPI2`); импорт/экспорт переехал на dedicated-каналы.

Экспозиция `electronAPI3` удалена — её места обращений в `api.ts` мигрированы на единый API. Детальное описание IPC — каналы, обработчики main, потребители в renderer, очередь удаления: **`doc/infrastructure/electron-api.md`**.

### `src/renderer/` — React UI

Точка входа: **`index.tsx`** (монтирует `<App />` в `#app`), маршрутизация — **`App.tsx`**:

| Маршрут | Экран |
|---|---|
| `/lock` | `LockScreen` — ввод PIN при блокировке |
| `/app` | `MainScreen` под `RequireAuth` → внутри `CalendarScreen` (основной) |
| `/settings` | `SettingsScreen` |
| `*` (прочее) | `InitScreen` — первичная инициализация/вход по PIN |

Верхний уровень: `<AuthProvider>` + `<StateProvder>` + `<MemoryRouter>`.

Подкаталоги и модули:

- **`api.ts`** — тонкий транспортный фасад над единым `window.electronAPI`: функции `checkPinExists`, `getToken`, `setPin`, `removePin`, `signOut` (v1-метод `ipcRequest`), `init`, `getData`, `putData`, `wipeData`, `getMarks`, `putMarks`, `wipeMarks` (метод `dispatch`, контракт v3). Экспорт/импорт через `api.ts` больше не идёт: их обслуживает `services/data-service.ts`.
- **`features/`** — контейнеры фич (начало feature-based реорганизации, см. раздел ниже): `export/ExportContainer.tsx`, `import/ImportContainer.tsx` — render-prop контейнеры, кнопки которых рисует `SettingsScreen`; работают через `services/data-service.ts` и стор (`useStore`/`useDispatch`).
- **`services/`** — renderer-сервисы: `data-service.ts` — pass-through к `window.electronAPI` для `exportData`/`importData` (работает с уже сериализованным JSON; интерфейс сервиса с моками `ElectronDataService`/`MockDataService` — план `doc/planes/2026-12-16-renderer-services-layer.md`).
- **`actions/`** — определения экшенов: `action.ts` (типы), `action-creators.ts` (фабрики), `index.ts`. Экшены вида `year/increment`, `marks/toggle`, `marks/loaded`.
- **`reducers/reducer.ts`** — чистый reducer, использующий операции над множествами из `src/lib/set-op` (`union`, `diff`, `symDiff`).
- **`state/state.ts`** — форма состояния: `year`, `marks: {[date]: string[]}`, `isLoading`, `isDirty`.
- **`contexts/`** — React-контексты: `AuthContext` (токен), `state-context/` (`StateContext` + `DispatchContext` — самодельный store).
- **`hooks/`** — `useAuth` (логин/логаут поверх контекста и api), хуки `useStore`/`useDispatch`, `state.ts`.
- **`components/`** — UI-компоненты:
  - `screens/` — экраны (`InitScreen`, `LockScreen`, `MainScreen`, `CalendarScreen`, `SettingsScreen`);
  - `modals/` и `containers/modals/` — модальные окна (`SetPinModal`, `DeletePinModal`, `ModalRequestPIN`, `FormModal`, `MessageBox`…);
  - `controls/`, `Modal/` — базовые контролы (кнопки, поля ввода, заголовки/подвалы модалок);
  - `panels/` — панели (`PinCodePanel`);
  - `Form/` — формы (`InputPIN`);
  - корневые: `AuthProvider.tsx`, `RequireAuth.tsx`, `calendar-container.tsx` (связывает store и API: загрузка/сохранение отметок), `LoginForm.tsx`, `LockButton.tsx`, `PinInput.tsx`, `Spinner.tsx`, `main-panel.tsx`, `back-panel.jsx`;
  - `state-provider/state-provider.tsx` — провайдер mini-store.
- **`lib/`** — переиспользуемые UI-библиотеки:
  - **`Calendar/`** — библиотека календаря (год/месяц, дни недели, сетка, локализация): `index.ts`, `MonthCalendar`, `YearCalendar`, `DaysGrid`, `WeekDays`, `CalendarLocale`, `IntlWrapper.js`, утилиты, константы + snapshot-тесты;
  - **`UIKit/`** — набор компонентов UI-кита (Toolbar, nav-item, main-nav-bar…) со своими стилями;
  - **`GoogleIcons/`** — подключение Material Icons.
- **`styles/styles.css`** — глобальные стили приложения.

### `src/shared/` — общий код

Каталог для кода и типов, которые используются **и main-процессом, и renderer'ом**. Доступен по алиасу `@shared`.

| Модуль | Назначение |
|---|---|
| `infrastructure/Command.ts` | Интерфейс команды (`execute`, опционально `undo`) — используется `@deprecated`-командами `models/commands/`; невостребованный `Pipeline` удалён (2026-12-20) |
| `infrastructure/index.ts` | Точка реэкспорта |
| `const.ts` | Общие константы: `PIN_LENGTH = 4` |
| `types/ipc.ts` | **Единый источник IPC-типов** (модуль, не ambient): контракт v3 (`IpcRequestMap`/`IpcResponseMap`, производные `IpcRequest`/`IpcResponse`/`IpcRequestFor<T>`/`IpcResponseFor<T>`, fail-формат `IpcFailPayload {message}`), задел событий main→renderer (`MainToRendererEvents`), dedicated-каналы экспорта/импорта (`InvokeChannels`, `ExportDataPayload`, `SuccessResult`/`FailedResult`, `ImportResult`), legacy-типы v1 (`V1IpcPayload`/`V1IpcRequest`/`V1IpcResponse`). Потребляется явными импортами `@shared/types/ipc` всеми тремя процессами |

### `src/lib/` — чистые утилиты

- **`set-op/`** — операторы над множествами (`union`, `diff`, `symDiff`), покрытые тестами (`set-ops.spec.ts`). Используется reducer'ом в `renderer/reducers`. Не зависит от Electron и React.

### Глобальные объявления типов

IPC-типы больше не ambient: единый источник — модуль **`src/shared/types/ipc.ts`** (явные импорты, см. таблицу выше); расширение `Window` для единого API — **`src/preload/electron-api.d.ts`** (`electronAPI: import('./preload').ElectronAPI`). Старые ambient-файлы (`src/shared/types/ipc.d.ts`, дубль `src/shared/ipc-types.d.ts`, `src/types/electron-api.d.ts`, `src/types/interface.d.ts`) удалены при унификации поколений (2026-12-19).

Прочие ambient-объявления лежат в корне `src/`: **`src/declarations.d.ts`** — ссылки на типы Forge/Vite и модуль `*.css` (к IPC не относятся).

## Связь модулей и поток данных

### Общая схема слоёв

```
┌────────────── Renderer (Chromium) ──────────────┐
│ index.tsx → App.tsx (routes, AuthProvider,      │
│   StateProvider)                                │
│ components/ ── uses ── hooks/ ── api.ts         │
│ features/export|import → services/data-service  │
│                              │ window.electronAPI │
├──────── Preload ─────────────┼──────────────────┤
│ preload.ts: contextBridge.exposeInMainWorld()   │
│   electronAPI (единый объект):                    │
│     ipcRequest  → invoke('ipc-request')          │
│     dispatch    → invoke('ipc-dispatch')         │
│     exportData  → invoke('data:export')          │
│     importData  → invoke('data:import')          │
├────────────── Main (Node.js) ──────────────────┤
│ ipcMain.handle(...) ← handlers/ + handlers3/     │
│   handlers3: цепочка Auth→Init→Protection→      │
│     ChangePin→Data→Unsupported                   │
│   controllers/: data:export/data:import          │
│     (Handler.chain контроллеров)                 │
│ services/ (system/, workflow/, FileSystem,       │
│   SecureStorage/keytar, PinGuard, DataStorage)   │
│ models/Model — общее состояние (fsKey, сессии)  │
└─────────────────────────────────────────────────┘
```

### Поколения IPC API: v1 и v3, dedicated-каналы (v2 удалено)

В проекте параллельно сосуществуют **две версии** межпроцессного API (миграция на v3 завершена для экспорт/импорта и ведётся постепенно в остальном):

1. **v1 (`ipcRequest`, канал `ipc-request`)** — запросы по строковому `endpoint` с типизированными payload-контейнерами (strings/numbers/flags/data). main: `handlers/subscription.ts` → цепочка `CheckHasPinHandler → ProtectionHandler → PinHandler` (синхронная, паттерн «Цепочка ответственности» через локальный `Handler`).
2. **v3 (`dispatch`, канал `ipc-dispatch`)** — типизированные запросы `{type, payload}` по контракту `src/shared/types/ipc.ts` (типизация `auth:*`, `data:*` и ответ `{status: 'success'|'fail', payload}`). main: `handlers3/subscribe.ts` → асинхронная цепочка обработчиков; каждый хендлер через switch по типу запроса отдаёт управление дальше или завершает цепочку ответом.
3. **Dedicated-каналы** (`exportData`/`importData`, каналы `data:export`/`data:import`) — вне диспетчера; обслуживаются слоем controllers (`src/main/controllers/`, цепочки `Handler.chain`). План экспорта/импорта: `doc/planes/done/2026-12-19-export.md`.

Поколение **v2** (шим `electronAPI2`, канал `ipc-request-2`, типы `WCD`/`ElectronAPI2`) **удалено** 2026-12-20 вместе с v3-заглушками export/import.

### Внутренние связи renderer'а

```
App.tsx
 ├─ AuthProvider (AuthContext, токен) ← useAuth() ← api.ts (getToken/signOut)
 └─ StateProvder → StateContext/DispatchContext ← hooks/useStore, useDispatch
     reducer.ts (pure) ← actions/
        └── uses lib/set-op (union/diff/symDiff)
calendar-container.tsx  — «клетка» между store и api:
     getMarks()  при isLoading → dispatch marks/loaded
     putMarks()  при isDirty   → dispatch marks/saved
     клик по дате              → dispatch marks/toggle
 screens / modals / controls — отображение и ввод; доступ к main-данным
 только через api.ts (никогда не обращаются к Node API напрямую).
```

### Общие зависимости

- **`src/shared/infrastructure`** — интерфейс команды `Command`, используемый `@deprecated`-командами `models/commands/`. Аналогичные по смыслу базовые обработчики цепочки ответственности определены отдельно в `main/handlers3` (асинхронная версия) и в `main/handlers` (синхронная); невостребованный `Pipeline` удалён (2026-12-20).
- **`src/shared/types/ipc.ts`** — единый источник правды для IPC-типов: модуль с явными экспортами (`import type … from '@shared/types/ipc'`) в main, preload и renderer. Ambient-файлы (`ipc.d.ts`, `src/types/*.d.ts`) удалены при унификации поколений (2026-12-19).
- **`src/lib/set-op`** — единственная утилита общего назначения вне Electron; зависит только от чистых вычислений.

### Aliases TypeScript и Vite

| Алиас | Цель (tsconfig `paths`) | Где используется |
|---|---|---|
| `@shared/*` | `src/shared/*` | main (`handlers/subscription.ts`), renderer, конфиги Vite |
| `@main/*` | `src/main/*` | только TypeScript-код (vite.main.config.mts) |
| `@api/*` | `src/renderer/api/*` | renderer |
| `@components/*` | `src/renderer/components/*` | renderer (Vite + tsconfig) |

Алиасы продублированы в трёх местах: `tsconfig.json`, `vite.renderer.config.mts` и `vite.main.config.mts` — при добавлении нового слоя/путь-алиасов нужно обновлять все три.

## Сборка и конфиги

- **Electron Forge** (`forge.config.mts`): плагин Vite собирает два entry для main/preload и renderer-проект `main_window`; плагины Fuses (безопасность) и AutoUnpackNatives (keytar как native-модуль, должен лежать вне asar). Артефакты → `out/`, скомпилированный бандл main/preload → `.vite/` (отсюда `"main": ".vite/build/main.cjs"` в package.json).
- **Vite**: три отдельных конфига для слоёв; renderer собирает `index.html`.
- **Jest** (`jest.config.js`, `__mocks__/`): тесты лежат рядом с кодом (`*.spec.ts(x)`, `*.test.js(x)`) + snapshot-тесты в `lib/Calendar/components/__snapshots__`.

## Ключевые наблюдения о структуре

1. **Слоистость строгая:** renderer никогда не трогает Node API — только через preload-мост (`window.electronAPI`); main не имеет прямого доступа к UI.
2. **Две системы IPC** (устаревшая `handlers/` с v1-контрактом и актуальная `handlers3/` с v3) сосуществуют; renderer'ом (`api.ts`, `calendar-container.tsx`) вызываются обе. Dedicated-каналы export/import обслуживает слой controllers (см. `doc/infrastructure/electron-api.md`, §3.2). Миграция на v3 ведётся постепенно.
3. **Нет классического state-менеджера:** вместо Redux — Context + reducer + action creators, с флагом `isDirty` для отложенной записи отметок на диск.
4. **Общий код вынесен осознанно** в `src/shared/` (типы IPC и инфраструктура цепочек) и `src/lib/` (чистые утилиты), чтобы избегать дублирования между main и renderer.
5. **Константы разнесены по слоям:** `main/CONST.ts` (шифрование, PIN, keytar), `shared/const.ts` (`PIN_LENGTH`), корневой `const.ts` (имя приложения) — единого центрального места для констант нет.
6. **Планируется feature-based реорганизация renderer'а** (см. раздел «Планируемая структура `src/renderer`»): плоский `components/` заменится на `features/<feature>/` + общий UI-кит в `components/`. До завершения миграции описанное выше текущее дерево остаётся актуальным.

## Планируемая структура `src/renderer`: feature-based организация (features/)

Статус: **план, не реализован**. Текущее дерево из раздела «Структура `src/`» остаётся в силе до завершения миграции. Цель — разгрузить плоский каталог `components/` и связать код с бизнес-функциями приложения.

### Принципы

1. **Feature — самодостаточная единица** UI + логики, живущая в собственном каталоге `src/renderer/features/<feature-name>/`.
2. **Общие компоненты выносятся в `src/renderer/components/`.** После реорганизации этот каталог становится только общим UI-китом (кнопки, поля ввода, базовая модалка) — без бизнес-логики и без обращений к `window.electronAPI*`.
3. **Feature не импортирует из других feature.** Если код нужен двум фичам — он либо переезжает в `components/` (UI), либо в store-слой (`state/`, `contexts/`, `hooks/`) — на уровень приложения.
4. У каждой feature есть точка входа `index.ts`, наружу экспортируется только нужное остальным (экран, провайдер, хук).
5. Тесты лежат рядом с кодом внутри каталога фичи (как сейчас: `*.spec.*` / `*.test.*`).

### Целевое дерево (предложение)

```
src/renderer/
├── index.tsx                  # точка монтирования
├── App.tsx                    # каркас приложения: маршруты + провайдеры
├── components/                # общий UI-кит (shared между features)
│   ├── controls/              # Button, InputPin, ModalButtonClose…
│   └── Modal/                 # новая controlled-реализация модалки
├── features/                  # фичи приложения
│   ├── auth/                  # вход по PIN / выход
│   ├── init/                  # первый запуск, установка PIN
│   ├── lock/                  # экран блокировки, запрос PIN
│   ├── calendar/              # календарь и отметки
│   └── settings/              # экспорт / импорт / wipe
├── state/  actions/  reducers/  contexts/  hooks/   # общий store уровня приложения
├── lib/                       # независимые библиотеки: Calendar, UIKit, GoogleIcons
└── styles/
```

Структура внутри фичи (соглашение):

```
features/<feature>/
├── components/                # приватные компоненты фичи
├── hooks/                     # фичевые хуки (например useAuth → features/auth/hooks/)
├── api.ts                     # обращения к main-процессу, относящиеся к фиче
└── index.ts                   # публичный API фичи
```

### Соответствие «текущее → целевое»

| Текущий модуль | Целевое место |
|---|---|
| `components/screens/InitScreen` | `features/init/` |
| `components/LoginForm`, `components/PinInput`, `contexts/AuthContext.ts`, `hooks/useAuth.ts` + auth-часть `api.ts` (`getToken`, `signOut`, `checkPinExists`) | `features/auth/` |
| `components/screens/LockScreen`, `components/modals/ModalRequestPIN` | `features/lock/` |
| `components/screens/CalendarScreen`, `calendar-container.tsx`, календарные modals | `features/calendar/` (использует `lib/Calendar`) |
| `components/screens/SettingsScreen`, export/import-часть `api.ts` | `features/settings/` |
| `components/SetPinModal`, `DeletePinModal`, `containers/modals/ModalChangePIN` | `features/auth/` или `features/init/` (решить при миграции) |
| `components/controls/`, `components/Modal/`, `components/Spinner` | остаются в `src/renderer/components/` (общий UI-кит) |
| `state/`, `actions/`, `reducers/`, `contexts/state-context/`, `hooks/state.ts` | остаются на уровне приложения — store общий для всех фич |

### Что считать «общим компонентом» для `components/`

- Переиспользуется двумя и более фичами;
- Не содержит бизнес-семантики (не знает про PIN, токены, отметки);
- Не обращается напрямую к `electronAPI*` — только через props/callbacks.

Компонент, живущий в одной фиче, сначала размещается во внутреннем `features/<feature>/components/`; при появлении второго потребителя его поднимают наверх в `components/`.

### Влияние на конфигурацию (при реализации)

- **`tsconfig.json`** — добавить алиас для фич, если будут абсолютные импорты (например `"@features/*": ["src/renderer/features/*"]`). Существующие `@components/*`, `@api/*` продолжают работать; импорт из `App.tsx` на `@components/screens/InitScreen` требует правки.
- **`vite.renderer.config.mts`** — продублировать новый алиас в `resolve.alias`.
- **`jest.config.js`** — новые алиасы добавить в `moduleNameMapper` (сейчас там замаплены только `@shared`, `@main`; тесты фич с относительными импортами не затронуты).

### Открытые вопросы (нужно решить до миграции)

1. Делить ли глобальный `api.ts` на срезы по фичам, или оставить как общий транспортный слой? Рекомендация: каждое обращение к IPC привязать к фиче-владельцу данных.
2. Конвенция именования каталогов feature: kebab-case (`features/calendar-screen`) или camelCase/короткие имена (`features/calendar`)?
3. Использовать ли `index.ts` как обязательный баррель каждой фичи и алиас `@features/*`, или ограничиться относительными импортами?
4. Судьба легаси `components/modals/` — в свете плана из [`doc/planes/done/improve-modals.md`](./planes/done/improve-modals.md): базовая `Modal/` остаётся в `components/`, а бизнес-модалки (`SetPinModal`, `DeletePinModal`) переезжают внутрь своих фич с переходом на controlled-API.
5. Куда мигрировать компоненты `back-panel.jsx`, `main-panel.tsx` — сейчас они не привязаны к маршрутам явно.

### Связь с существующей документацией

- [`doc/components/button.md`](./components/button.md) — компонентная документация Button (перенесена из `features/` при унификации кнопок); [`doc/components/modal.md`](./components/modal.md) — компонентная документация модалок (перенесена из `features/` при перестройке по плану `planes/done/improve-modals.md`); после реорганизации разделы «Где находится» актуализировать.
- [`doc/planes/done/improve-modals.md`](./planes/done/improve-modals.md) — план рефакторинга модалок, который логично выполнять одновременно с feature-миграцией.
