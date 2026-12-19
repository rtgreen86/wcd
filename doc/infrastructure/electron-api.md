# Electron API

Данный документ описывает взаимодействие renderer и main process через preload-мост (`contextBridge`).

Документ фиксирует **текущее состояние после унификации поколений IPC** (выполнена 2026-12-19, план `doc/planes/2026-12-13-fix-preload-types-error.md`, units U1–U7): единый типизированный объект `window.electronAPI` и deprecated-шим `window.electronAPI2`; экспозиции прежних поколений сведены в одну поверхность. Инвентаризация до унификации — в git-истории этого файла (commit до 2026-12-19). Архитектура приложения в целом описана в `doc/structure.md`.

## 1. Общая схема

Electron-приложение состоит из трёх процессов; renderer общается с main исключительно через preload-мост (`contextBridge`), обходя прямой доступ к Node API.

```
renderer                          preload                         main
─────────                         ───────                         ────
компоненты (InitScreen, ...)  ┐
                              ├─► api.ts (фасад)                  main.ts
кабинет: calendar-container ──┘        │                           ├── ipcMain.handle('ipc-request')    → handlers/subscription.ts
                                       │                           ├── ipcMain.handle('ipc-request-2')  → handlers/subscription.ts
window.electronAPI   ◄── contextBridge.exposeInMainWorld ──┤       ├── ipcMain.handle('ipc-dispatch')   → handlers3/subscribe.ts
window.electronAPI2  ◄── @deprecated shim                    │       └── ipcMain.handle('show-about' | 'get-system-locale') → controllers/init.ts
```

Регистрация каналов в main выполняется из `src/main/controllers/init.ts` (`init(model)`, вызывается из `main.ts` как `initControllers(model)`): он регистрирует прямые каналы `show-about`/`get-system-locale` и вызывает подписки `handlers/subscription.ts` (`subscribeHandlers`) и `handlers3/subscribe.ts` (`subscribe`). Каналы и обработчики main унификацией **не менялись** — изменена только поверхность preload и типизация.

Файлы: мост — `src/preload/preload.ts` (единственный preload-скрипт) + расширение `Window` в `src/preload/electron-api.d.ts`; обработчики main — `src/main/handlers/` (v1, цепочка на базовом классе `Handler` + общий `Pipeline` из `@shared/infrastructure`), `src/main/handlers3/` (v3, асинхронная цепочка `Handler.chain`), общие паттерны цепочки — `src/shared/infrastructure/` (`Pipeline`/`BaseHandler`).

## 2. Единая поверхность: `window.electronAPI`

Единственный объект экспозиции (KTD1 плана 2026-12-13). Объявлен в `preload.ts` с явными сигнатурами из контракта `src/shared/types/ipc.ts`; производный тип поверхности — `export type ElectronAPI = typeof electronAPI`, подключается к `Window` в `electron-api.d.ts` (KTD5). Типизация renderer'а — только через `window.electronAPI` (KTD6).

| Метод | Поколение контракта | Канал ipcRenderer.invoke | Потребители (renderer) | Статус |
|---|---|---|---|---|
| `dispatch<T>({type, payload}) → Promise<IpcResponseFor<T>>` | v3 (типизированный) | `ipc-dispatch` | `api.ts`: `init`, `getData`, `putData`, `wipeData` → поверх `getMarks`/`putMarks`/`wipeMarks` (`calendar-container`) | используется |
| `getSystemLocale(): Promise<string>` | — (прямой канал) | `get-system-locale` | `InitScreen.tsx` (`window.electronAPI.getSystemLocale()`) | используется |
| `ipcRequest(request: V1IpcRequest): Promise<V1IpcResponse>` | v1 | `ipc-request` | `api.ts`: `checkPinExists`, `getToken`, `signOut`, `setPin`, `removePin` (`useAuth`, `LoginForm`, `PinCodePanel`, `SetPinModal`, `DeletePinModal`) | используется |
| `exportData(): Promise<void>` | v2 | `ipc-request-2` | `api.ts::exportData` (`SettingsScreen`) — **через шим** `window.electronAPI2.export()` | используется (см. §5) |
| `importData(): Promise<void>` | v2 | `ipc-request-2` | `api.ts::importData` (`SettingsScreen`) — **через шим** `window.electronAPI2.dispatch({type:'import'})` | используется (см. §5) |
| `showAbout(): Promise<void>` | — (прямой канал) | `show-about` | **— не вызывается нигде** | `@deprecated` → очередь удаления (§5) |

Дубли `dispatch`/`getSystemLocale` прежних экспозиций устранены (KTD3); у `ipcRequest` убраны `@ts-ignore`/`any`. Catch-ветка `dispatch` в preload приводит ошибки к формату KTD7: resolved-fail `{ type, status: 'fail', payload: { message } }` — потребители читают корректный `payload.message` (ранее получали `undefined`). Ошибки остальных методов уходят в renderer как rejection'ы (`Error`, Electron восстанавливает его при reject через `invoke`).

### 2.1. Deprecated-шим: `window.electronAPI2`

Сохранён по правилу 2 Q10 (используется), помечен `@deprecated` в `preload.ts` и `electron-api.d.ts`. **Срок удаления:** после миграции renderer на единый API — план `doc/planes/2026-12-16-renderer-services-layer.md`; удаляется вместе с поколением v2. Делегирует methods единого объекта:

| Метод шима | Реализация |
|---|---|
| `export(): Promise<void>` | `electronAPI.exportData()` |
| `dispatch(request: WCD.Request): Promise<void>` | `{type:'import'}` → `electronAPI.importData()`, иначе → `electronAPI.exportData()` |

Единственный потребитель: `api.ts` → `exportData`/`importData`. Типизирован контрактом `ElectronAPI2` из `src/shared/types/ipc.ts` (явный `Promise<void>` у `dispatch` снимал TS7010 прежнего объявления).

### 2.2. Удалённая экспозиция: `window.electronAPI3`

Удалена 2026-12-19 (U5): её места обращений в `api.ts` (4 функции) мигрированы на единый API; после этого она не использовалась — удаление по правилу 1 Q10. Типы прежнего интерфейса `ElectronAPI3` в новый контракт не переносились: производная типизация идёт через `typeof electronAPI`.

## 3. Контракты и обработчики main (поколения сохранены, каналы не менялись)

### 3.1. v1 — `ipcRequest`, канал `ipc-request`

Старейший контракт: запрос по строковому `endpoint` с универсальным payload-контейнером. Типы: `V1IpcPayload`/`V1IpcRequest`/`V1IpcResponse` в `src/shared/types/ipc.ts` (перенесены без namespace `electronAPI` — слияние namespace+var давало TS2649, KTD6; опечатка `Proimise` не переносилась).

- Запрос: `{ endpoint: string, token?: string, payload?: V1IpcPayload }`
- Ответ: `V1IpcResponse = { success: boolean, message?: string, payload?: V1IpcPayload }`

**Main:** `handlers/subscription.ts` → цепочка ответственности `Handler.CreateChain` (базовый класс `handlers/Handler.ts`; обработчики возвращают промисы, результат ждёт `ipcMain.handle`):

| Endpoint | Обработчик | Поведение |
|---|---|---|
| `get:check-has-pin` | `CheckHasPinHandler` | `PinGuard.isSettedPin()` → `{success:true, payload:{flags:{hasPin}}}` |
| `get:token` | `ProtectionHandler` | Проверка PIN (`PinGuard.verify`), загрузка ключа ФС (`getKey`), генерация сессионного токена (`model.sessionTokens`) → `payload.strings.token`; при успехе `AppMenu.handleSignIn()`. Ошибка PIN → `{success:false, message:'Incorrect PIN.'}` |
| `put:reset-tokens` | `ProtectionHandler` | Очистка `sessionTokens`, `fsKey`, `data`; `AppMenu.handleSignOut()` |
| `put:pin` | `PinHandler` | `PinGuard.setPin(pin, newPin)` (keytar) |
| `put:remove-pin` | `PinHandler` | `PinGuard.removePin(pin)` |
| неизвестный endpoint | конец цепочки (`IpcHandler.handleEndOfChain`) | `{success:false, message:'No handler', payload:{strings:{endpoint}}}` |

**Потребители (renderer):** все через `api.ts::ipcRequest`: `checkPinExists`, `getToken`, `signOut`, `setPin`, `removePin`. Миграция этих вызовов на типизированный контракт v3 — отдельная задача (Q2 плана 2026-12-13).

### 3.2. v2 — импорт/экспорт, канал `ipc-request-2`

Контракт импорта/экспорта, `{ type: 'export' | 'import' }`. Типы в `src/shared/types/ipc.ts`: namespace `WCD` (`Request = ExportRequest | ImportRequest`) и `ElectronAPI2` — legacy, помечены «подлежит удалению вместе с поколением».

**Main:** `handlers/subscription.ts` → `Pipeline([ExportHandler(model)])` из `handlers/`. **Реальная логика**: `handlers/ExportHandler` вызывает команды Model — `Import` / `Export` (`src/main/models/commands/`). Это единственное поколение с работающим экспортом/импортом.

**Потребители:** только через deprecated-шим (§2.1). В меню (`src/main/menu/AppMenu.ts`) пункты Export/Import отключены (`enabled: false`), IPC из меню не вызывается (оживление — T5 плана `2026-12-16-ipc-preload-layer.md`).

### 3.3. v3 — типизированный `dispatch`, канал `ipc-dispatch`

Контракт `{ type, payload }` → `{ type, status: 'success' | 'fail', payload }`. Типы: `IpcRequestMap`/`IpcResponseMap`/`IpcFailPayload` и производные (`IpcRequest`, `IpcResponse`, `IpcRequestFor<T>`, `IpcResponseFor<T>`), задел событий main→renderer `MainToRendererEvents` — в `src/shared/types/ipc.ts`.

Состав цепочки main (`handlers3/subscribe.ts`, `ipcMain.handle('ipc-dispatch')`), порядок прохождения запроса:

| # | Обработчик | Обрабатываемые типы | Реальность |
|---|---|---|---|
| 1 | `AuthHandler` | `auth:sign-in`, `auth:sign-out` | **заглушки**: возвращают фиктивный `{token:'token'}` / пустой success, PIN игнорируется |
| 2 | `InitHandler` | `data:init` | реализован: `initializeFSKey()` + `BackwardFacade.processAll()` (миграция данных), ошибки → fail `{message}` |
| 3 | `ProtectionHandler` | все остальные | проверка: в `payload.token` должно быть непустое значение, иначе fail `{message:'Unauthorized'}` |
| 4 | `ChangePinHandler` | `auth:change-pin` | **заглушка**: всегда success, PIN не меняется |
| 5 | `DataHandler` | `data:get`, `data:put`, `data:wipe` | реализован: шифрованные файлы `<key>.enc` в каталоге данных приложения (`FileSystem` + `model.fsKey`); `ENOENT` при get → `{content:''}`; ошибки → fail `{message}` |
| 6 | `ExportHandler` | `data:export`, `data:import` | **заглушки**: export → `payload: undefined`; import → фиктивный `{content:'{}'}`. Model не используется — в отличие от v2-хендлера (§3.2). Очередь: T4 плана `2026-12-16-ipc-preload-layer.md` |
| 7 | `UnsupportedHandler` | всё остальное | бросает `Error('Unsupported request type ...')` → rejection до preload; catch в `dispatch` единого объекта превращает его в resolved-fail `{message}` (KTD7) |

Типы `auth:get-token`, `auth:dispose-token` объявлены в `IpcRequestMap` с пометкой `@deprecated` (U2/U6), обработчиков нет — фактически не обслуживаются; удаление после миграции v1-auth на v3 (Q2).

**Прямые каналы** (`src/main/controllers/init.ts`, вне цепочек): `get-system-locale` → `app.getLocale()`; `show-about` → `app.showAboutPanel()` (опции панели заполняются в `main.ts` через `fillAboutPanel()`/`SysInfo`).

## 4. Файлы типов

| Файл | Что описывает |
|---|---|
| `src/shared/types/ipc.ts` | **Единый источник IPC-типов** (модуль, не ambient). Контракт v3 (§3.3), задел событий main→renderer `MainToRendererEvents` (T3 плана `2026-12-16-ipc-preload-layer.md`, сами события — вне этой задачи), legacy: namespace `WCD`, `ElectronAPI2`, `V1IpcPayload`/`V1IpcRequest`/`V1IpcResponse`. Потребляется явными импортами `@shared/types/ipc` всеми тремя процессами (main-хендлеры, preload; renderer — через типизацию `window.electronAPI`) |
| `src/preload/electron-api.d.ts` | Расширение `Window`: `electronAPI: import('./preload').ElectronAPI` (производный тип поверхности) + `@deprecated electronAPI2: ElectronAPI2`. Единственное расширение `Window` для IPC (KTD5/KTD6) |
| `src/declarations.d.ts` | `*.css`, типы Forge/Vite — не относится к IPC, не менялся |

**Удалены при унификации (2026-12-19, U5):** `src/shared/types/ipc.d.ts` (ambient-глобалы: `var electronAPI`, интерфейсы `ElectronAPI`/`ElectronAPI3`, `Window`; ошибка TS2304 в типе `data` исправлена на `content: string` при переносе — Q1), дубль `src/shared/ipc-types.d.ts` (удалён на U2), `src/types/electron-api.d.ts` (namespace `electronAPI` с опечаткой `Proimise`, namespace `WCD`), `src/types/interface.d.ts` (`ElectronAPI2` без типа возврата, TS7010). Временная запись `"files"` в `tsconfig.json` (добавлена на U2 из-за исключения d.ts с тем же basename из include-глоба) удалена вместе с файлом.

Состояние типизации после унификации: `npm run typecheck` — **0 ошибок**; при `--skipLibCheck false` в файлах проекта ошибок нет (было 20), осталась только TS7016 в `node_modules/@electron/osx-sign` — вне рамок задачи.

## 5. Очередь удаления и пометки (U6, KTD8/Q5)

Удаление каждого элемента — отдельное будущее решение; в рамках плана 2026-12-13 ничего сверх указанного не удалялось.

| Элемент | Помечен | Что нужно для удаления | Где зафиксировано |
|---|---|---|---|
| Метод `showAbout` (+ канал `show-about`, регистрация в `src/main/controllers/init.ts`) | `@deprecated` в `preload.ts`; из renderer не вызывается | Решение об удалении метода, канала и регистрации; правки только на стороне main (в рамках U6 **не тронуты**) | Этот документ, §2/§3.3; KTD8 плана 2026-12-13 |
| Типы `auth:get-token`, `auth:dispose-token` | `@deprecated` в `IpcRequestMap` (`ipc.ts`) | Удалить вместе с миграцией v1-auth на v3 (Q2); сейчас обработчиков нет | Этот документ, §3.3 |
| Шим `window.electronAPI2` | `@deprecated` в `preload.ts` и `electron-api.d.ts`; **срок удаления:** после миграции renderer | План `doc/planes/2026-12-16-renderer-services-layer.md` (сервисный слой); удаляется вместе с v2-поколением | Этот документ, §2.1; план 2026-12-13 (KTD2/Q10) |
| Методы `exportData`/`importData` единого объекта | **не помечены** — используются через шим, правило пометки Q5/R5 на них не распространяется | Перевести `api.ts::exportData/importData` с shima на типизированный контракт v3 (Q2). Блокировка: реальные обработчики v3 export/import — сначала заглушки | Этот документ, §3.3 (строка 6); T4 плана `2026-12-16-ipc-preload-layer.md` (контракт долгих операций спроектировать до реализации) |
| Заглушки `handlers3/ExportHandler` (`data:export`/`data:import`) | не тронуты — правки main вне объёма плана 2026-12-13 | Реальная логика (команды Model `Import`/`Export`, аналогично v2) после дизайна контракта T4; работающий экспорт/импорт сейчас живёт в v2 (§3.2) | Этот документ, §3.3; план `2026-12-16-ipc-preload-layer.md` (T4/T5) и main-слой |
| Экспозиция `window.electronAPI3`, дубль `dispatch` в v1-экспозиции, дубль `getSystemLocale` | — | **Уже удалены** 2026-12-19 (U5, правила 1/3 Q10) — в очереди не числятся | Этот документ, §2.2; план 2026-12-13 (KTD1/KTD3) |

## 6. Связанные документы

- `doc/planes/2026-12-13-fix-preload-types-error.md` — план унификации (выполнён 2026-12-19): требования R1–R7/R4a, вопросы Q1–Q11 и решения KTD1–KTD8 (все закрыты/приняты), шаги реализации U1–U7.
- `doc/planes/2026-12-16-renderer-services-layer.md` — миграция renderer на сервисный слой; срок удаления шима `electronAPI2`.
- `doc/planes/2026-12-16-ipc-preload-layer.md` — T3 (события main→renderer), T4 (контракт долгих операций перед реальным v3 export/import), T5 (оживление меню).
- `doc/structure.md` — общая архитектура (разделы «Preload-скрипт», «IPC», описание трёх слоёв).