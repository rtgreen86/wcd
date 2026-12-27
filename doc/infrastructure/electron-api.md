# Electron API

Данный документ описывает взаимодействие renderer и main process через preload-мост (`contextBridge`).

Документ фиксирует **текущее состояние после унификации поколений IPC** (выполнена 2026-12-19, план `doc/planes/done/2026-12-13-fix-preload-types-error.md`, units U1–U7) и **удаления поколения v2** (прототип экспорта/импорта, план `doc/planes/done/2026-12-19-export.md`, 2026-12-20): единый типизированный объект `window.electronAPI`; шим `window.electronAPI2`, канал `ipc-request-2`, типы `WCD`/`ElectronAPI2` и v3-заглушки export/import удалены; импорт/экспорт переехал на dedicated IPC-каналы (`data:export`/`data:import`), обслуживаемые слоем controllers. Инвентаризация до унификации — в git-истории этого файла (commit до 2026-12-19). Архитектура приложения в целом описана в `doc/structure.md`.

## 1. Общая схема

Electron-приложение состоит из трёх процессов; renderer общается с main исключительно через preload-мост (`contextBridge`), обходя прямой доступ к Node API.

```
renderer                          preload                         main
─────────                         ───────                         ────
компоненты (InitScreen, ...)  ┐
                              ├─► api.ts (фасад)                  main.ts
кабинет: calendar-container ──┘        │                           ├── ipcMain.handle('ipc-request')    → handlers/subscription.ts
                                        │                           ├── ipcMain.handle('ipc-dispatch')   → handlers3/subscribe.ts
Export/Import-контейнеры (features)  ┐  │                           ├── handle('data:export' | 'data:import')
        └─► services/data-service.ts ─┼──► window.electronAPI ◄── contextBridge.exposeInMainWorld ─┤       → controllers/init.ts (Handler.chain контроллеров)
                                        │                           └── ipcMain.handle('show-about' | 'get-system-locale')
```

Регистрация каналов в main выполняется из `src/main/controllers/init.ts` (`init(model)`, вызывается из `main.ts` как `initControllers(model)`): он регистрирует прямые каналы `show-about`/`get-system-locale`, dedicated-каналы экспорта/импорта `data:export`/`data:import` (типизированной обёрткой `handle()`, цепочки `Handler.chain` из контроллеров — §3.2) и вызывает подписки `handlers/subscription.ts` (`subscribeHandlers`) и `handlers3/subscribe.ts` (`subscribe`). Каналы и обработчики main при унификации поколений **не менялись** — изменена только поверхность preload и типизация; dedicated-каналы export/import добавлены прототипом плана `doc/planes/done/2026-12-19-export.md`.

Файлы: мост — `src/preload/preload.ts` (единственный preload-скрипт) + расширение `Window` в `src/preload/electron-api.d.ts`; обработчики main — `src/main/handlers/` (v1, синхронная цепочка на локальном базовом классе `Handler`), `src/main/handlers3/` (v3, асинхронная цепочка `Handler.chain` из `handlers3/Handler.ts`), `src/main/controllers/` (dedicated-каналы экспорта/импорта, тот же паттерн `Handler.chain`). Из `@shared/infrastructure` удалён невостребованный `Pipeline`; остался интерфейс `Command` (используется `@deprecated`-командами Model — §3.2).

## 2. Единая поверхность: `window.electronAPI`

Единственный объект экспозиции (KTD1 плана 2026-12-13). Объявлен в `preload.ts` с явными сигнатурами из контракта `src/shared/types/ipc.ts`; производный тип поверхности — `export type ElectronAPI = typeof electronAPI`, подключается к `Window` в `electron-api.d.ts` (KTD5). Типизация renderer'а — только через `window.electronAPI` (KTD6).

| Метод | Поколение контракта | Канал ipcRenderer.invoke | Потребители (renderer) | Статус |
|---|---|---|---|---|
| `dispatch<T>({type, payload}) → Promise<IpcResponseFor<T>>` | v3 (типизированный) | `ipc-dispatch` | `api.ts`: `init`, `getData`, `putData`, `wipeData` → поверх `getMarks`/`putMarks`/`wipeMarks` (`calendar-container`) | используется |
| `getSystemLocale(): Promise<string>` | — (прямой канал) | `get-system-locale` | `InitScreen.tsx` (`window.electronAPI.getSystemLocale()`) | используется |
| `ipcRequest(request: V1IpcRequest): Promise<V1IpcResponse>` | v1 | `ipc-request` | `api.ts`: `checkPinExists`, `getToken`, `signOut`, `setPin`, `removePin` (`useAuth`, `LoginForm`, `PinCodePanel`, `SetPinModal`, `DeletePinModal`) | используется |
| `exportData(payload: ExportDataPayload): Promise<SuccessResult \| FailedResult>` | dedicated-канал (план экспорта) | `data:export` | `services/data-service.ts::exportData` → контейнер фичи `ExportContainer` (`SettingsScreen`) | используется (§3.2) |
| `importData(): Promise<ImportResult>` | dedicated-канал (план экспорта) | `data:import` | `services/data-service.ts::importData` → контейнер фичи `ImportContainer` (`SettingsScreen`) | используется (§3.2) |
| `showAbout(): Promise<void>` | — (прямой канал) | `show-about` | **— не вызывается нигде** | `@deprecated` → очередь удаления (§5) |

Дубли `dispatch`/`getSystemLocale` прежних экспозиций устранены (KTD3); у `ipcRequest` убраны `@ts-ignore`/`any`. Catch-ветка `dispatch` в preload приводит ошибки к формату KTD7: resolved-fail `{ type, status: 'fail', payload: { message } }` — потребители читают корректный `payload.message` (ранее получали `undefined`). Ошибки остальных методов уходят в renderer как rejection'ы (`Error`, Electron восстанавливает его при reject через `invoke`).

Dedicated-каналы импорта/экспорта обслуживает слой controllers (§3.2). **Соглашение об ошибках** контроллеров (зафиксировано комментарием в `src/shared/types/ipc.ts`): ожидаемые исключения операционного слоя ловятся и возвращаются как `{ success: false, message }` (`FailedResult`); исключение, брошенное наружу из `ipcMain.handle`, — только ошибка программиста (например, запрос не в свою цепочку) и до renderer доходит как rejection.

### 2.1. Удалённая экспозиция: `window.electronAPI2` (шим v2)

Удалена 2026-12-20 при реализации прототипа импорта/экспорта (план `doc/planes/done/2026-12-19-export.md`) вместе с каналом `ipc-request-2`, типами `WCD`/`ElectronAPI2` и v3-заглушками export/import. Единственный потребитель (`api.ts::exportData`/`importData`) мигрирован на dedicated-каналы: renderer-сервис `src/renderer/services/data-service.ts` (pass-through к `window.electronAPI`, работает с уже сериализованным JSON), кнопки — через render-prop контейнеры фич в `SettingsScreen`. Команды Model `models/commands/Export.ts`/`Import.ts` помечены `@deprecated` и оставлены как референс логики (удаление — «Follow Ups» плана).

### 2.2. Удалённая экспозиция: `window.electronAPI3`

Удалена 2026-12-19 (U5): её места обращений в `api.ts` (4 функции) мигрированы на единый API; после этого она не использовалась — удаление по правилу 1 Q10. Типы прежнего интерфейса `ElectronAPI3` в новый контракт не переносились: производная типизация идёт через `typeof electronAPI`.

## 3. Контракты и обработчики main (v1/v3 сохранены; v2 удалено — §3.2)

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

### 3.2. Удалённое поколение v2 и его замена — dedicated-каналы экспорта/импорта

Поколение v2 (импорт/экспорт, канал `ipc-request-2`, шим `window.electronAPI2`, типы `WCD`/`ElectronAPI2`) **удалено** 2026-12-20 при реализации плана `doc/planes/done/2026-12-19-export.md`. Вместо него — dedicated IPC-каналы вне диспетчера `ipc-dispatch`, обслуживаемые слоем controllers (`src/main/controllers/`, регистрация типизированной обёрткой `handle()` в `init.ts`, цепочки — паттерн «Цепочка ответственности» `Handler.chain`):

| Канал | Цепочка | Payload → результат |
|---|---|---|
| `data:export` | `ProtectionController → ExportController` | `{ token, data }` (`data` — готовая сериализованная строка JSON-конверта) → `{success:true}` или `{success:false,message}`. `ProtectionController` формально проверяет присутствие токена (реджектит `null`; настоящая защита — Follow Ups плана). `ExportController` пишет содержимое в `%USERPROFILE%\Documents\wc-export.json`: путь — константа внутри workflow-сервиса (`services/workflow/export-service.ts`, `app.getPath('documents')`), файловые операции — через `services/system/TextFileService` |
| `data:import` | `ImportController` | аргументов нет → `{success:true,data}` (содержимое файла) или `{success:false,message}`. Читает тот же файл (`services/workflow/import-service.ts`). Разбор и минимальная валидация JSON (корректность, `type === 'WCE'`, поле `version` — решение Q5 плана) — на стороне renderer (`ImportContainer`); marks дописываются в стор union-ом через `marks/set` |

Типы каналов — карта `InvokeChannels` (`'data:export'`, `'data:import'`) и payload/результаты (`ExportDataPayload`, `SuccessResult`/`FailedResult`, `ImportResult`) в `src/shared/types/ipc.ts`. Соглашение об ошибках контроллеров: см. §2 и комментарий там же.

**Потребители:** renderer-сервис `src/renderer/services/data-service.ts` (pass-through к `window.electronAPI`) → контейнеры фич `features/export/ExportContainer`, `features/import/ImportContainer` (render-prop кнопки в `SettingsScreen`). В меню (`src/main/menu/AppMenu.ts`) пункты Export/Import по-прежнему отключены (`enabled: false`), IPC из меню не вызывается (оживление — T5 плана `2026-12-16-ipc-preload-layer.md`). Команды Model `models/commands/Export.ts`/`Import.ts` помечены `@deprecated`, оставлены как референс (удаление — Follow Ups плана).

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
| 6 | `UnsupportedHandler` | всё остальное | бросает `Error('Unsupported request type ...')` → rejection до preload; catch в `dispatch` единого объекта превращает его в resolved-fail `{message}` (KTD7) |

Запросы `data:export`/`data:import` из v3-карт удалены вместе с поколением v2 — импорт/экспорт обслуживают dedicated-каналы (§3.2).

Типы `auth:get-token`, `auth:dispose-token` объявлены в `IpcRequestMap` с пометкой `@deprecated` (U2/U6), обработчиков нет — фактически не обслуживаются; удаление после миграции v1-auth на v3 (Q2).

**Прямые каналы** (`src/main/controllers/init.ts`, вне цепочек v1/v3): `get-system-locale` → `app.getLocale()`; `show-about` → `app.showAboutPanel()` (опции панели заполняются в `main.ts` через `fillAboutPanel()`/`SysInfo`); dedicated-каналы `data:export`/`data:import` регистрируются там же типизированной обёрткой `handle()` (§3.2).

## 4. Файлы типов

| Файл | Что описывает |
|---|---|
| `src/shared/types/ipc.ts` | **Единый источник IPC-типов** (модуль, не ambient). Контракт v3 (§3.3), задел событий main→renderer `MainToRendererEvents` (T3 плана `2026-12-16-ipc-preload-layer.md`, сами события — вне этой задачи), dedicated-каналы экспорта/импорта (`InvokeChannels`, `ExportDataPayload`, `SuccessResult`/`FailedResult`, `ImportResult` — §3.2), legacy-типы v1 (`V1IpcPayload`/`V1IpcRequest`/`V1IpcResponse`). Потребляется явными импортами `@shared/types/ipc` всеми тремя процессами (main-хендлеры и контроллеры, preload; renderer — через типизацию `window.electronAPI`) |
| `src/preload/electron-api.d.ts` | Расширение `Window`: `electronAPI: import('./preload').ElectronAPI` (производный тип поверхности). Единственное расширение `Window` для IPC (KTD5/KTD6) |
| `src/declarations.d.ts` | `*.css`, типы Forge/Vite — не относится к IPC, не менялся |

**Удалены при унификации (2026-12-19, U5):** `src/shared/types/ipc.d.ts` (ambient-глобалы: `var electronAPI`, интерфейсы `ElectronAPI`/`ElectronAPI3`, `Window`; ошибка TS2304 в типе `data` исправлена на `content: string` при переносе — Q1), дубль `src/shared/ipc-types.d.ts` (удалён на U2), `src/types/electron-api.d.ts` (namespace `electronAPI` с опечаткой `Proimise`, namespace `WCD`), `src/types/interface.d.ts` (`ElectronAPI2` без типа возврата, TS7010). Временная запись `"files"` в `tsconfig.json` (добавлена на U2 из-за исключения d.ts с тем же basename из include-глоба) удалена вместе с файлом. Удалены также при прототипе экспорта/импорта (2026-12-20): namespace `WCD`, `ElectronAPI2` в `ipc.ts`, шим `electronAPI2` в preload и `electron-api.d.ts`.

Состояние типизации после унификации: `npm run typecheck` — **0 ошибок**; при `--skipLibCheck false` в файлах проекта ошибок нет (было 20), осталась только TS7016 в `node_modules/@electron/osx-sign` — вне рамок задачи.

## 5. Очередь удаления и пометки (U6, KTD8/Q5)

Удаление каждого элемента — отдельное будущее решение; в рамках плана 2026-12-13 ничего сверх указанного не удалялось.

| Элемент | Помечен | Что нужно для удаления | Где зафиксировано |
|---|---|---|---|
| Метод `showAbout` (+ канал `show-about`, регистрация в `src/main/controllers/init.ts`) | `@deprecated` в `preload.ts`; из renderer не вызывается | Решение об удалении метода, канала и регистрации; правки только на стороне main (в рамках U6 **не тронуты**) | Этот документ, §2/§3.3; KTD8 плана 2026-12-13 |
| Типы `auth:get-token`, `auth:dispose-token` | `@deprecated` в `IpcRequestMap` (`ipc.ts`) | Удалить вместе с миграцией v1-auth на v3 (Q2); сейчас обработчиков нет | Этот документ, §3.3 |
| Шим `window.electronAPI2`, канал `ipc-request-2`, типы `WCD`/`ElectronAPI2` | — | **Уже удалены** 2026-12-20 (прототип экспорта/импорта, план `doc/planes/done/2026-12-19-export.md`) — в очереди не числятся | Этот документ, §2.1/§3.2 |
| Методы `exportData`/`importData` единого объекта | Не помечены: переведены с shima на dedicated-каналы (`InvokeChannels`) и используются renderer'ом через `services/data-service.ts` | Удалены из очереди — миграция выполнена в рамках плана экспорта/импорта; реальная логика живёт в слое controllers (§3.2) | Этот документ, §2/§3.2; план `doc/planes/done/2026-12-19-export.md` |
| Заглушки `handlers3/ExportHandler`, записи `data:export`/`data:import` v3-карт | — | **Уже удалены** 2026-12-20 вместе с поколением v2; реальные операции обслуживают контроллеры (§3.2) | Этот документ, §3.2/§3.3 |
| Экспозиция `window.electronAPI3`, дубль `dispatch` в v1-экспозиции, дубль `getSystemLocale` | — | **Уже удалены** 2026-12-19 (U5, правила 1/3 Q10) — в очереди не числятся | Этот документ, §2.2; план 2026-12-13 (KTD1/KTD3) |

## 6. Связанные документы

- `doc/planes/done/2026-12-13-fix-preload-types-error.md` — план унификации (выполнён 2026-12-19): требования R1–R7/R4a, вопросы Q1–Q11 и решения KTD1–KTD8 (все закрыты/приняты), шаги реализации U1–U7.
- `doc/planes/done/2026-12-19-export.md` — план импорта/экспорта (реализован 2026-12-27): dedicated-каналы и слой controllers (§3.2), workflow-системные сервисы, контейнеры фич, соглашение об ошибках; решения Q1–Q7.
- `doc/planes/2026-12-16-renderer-services-layer.md` — миграция renderer на сервисный слой (интерфейсы сервисов с моками); шим `electronAPI2`, который он упоминал как срок удаления, уже удалён (§2.1).
- `doc/planes/2026-12-16-ipc-preload-layer.md` — T3 (события main→renderer), T5 (оживление меню).
- `doc/structure.md` — общая архитектура (разделы «Preload-скрипт», «IPC», описание трёх слоёв).
