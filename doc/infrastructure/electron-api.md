# Electron API

Данный документ описывает взаимодействие renderer и main process. Взаимодействие происходит через объект electronAPI.

Документ фиксирует **текущее состояние** (три поколения IPC-инфраструктуры, сосуществующие в коде) по результатам инвентаризации от 2026-12-13; сверено с кодом 2026-12-19. План унификации — `doc/planes/2026-12-13-fix-preload-types-error.md`. Архитектура приложения в целом описана в `doc/structure.md`.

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
window.electronAPI2  ◄──                                        │       └── ipcMain.handle('show-about' | 'get-system-locale') → controllers/init.ts
window.electronAPI3  ◄──                                        │
```

Регистрация каналов в main выполняется из `src/main/controllers/init.ts` (`init(model)`, вызывается из `main.ts` как `initControllers(model)`): он регистрирует прямые каналы `show-about`/`get-system-locale` и вызывает подписки `handlers/subscription.ts` (`subscribeHandlers`) и `handlers3/subscribe.ts` (`subscribe`).

Файлы: мост — `src/preload/preload.ts` (единственный preload-скрипт); обработчики main — `src/main/handlers/` (v1, цепочка на базовом классе `Handler` + общий `Pipeline` из `@shared/infrastructure`), `src/main/handlers3/` (v3, асинхронная цепочка `Handler.chain`), общие паттерны цепочки — `src/shared/infrastructure/` (`Pipeline`/`BaseHandler`).

## 2. Поколения IPC-объектов

В `preload.ts` через `contextBridge.exposeInMainWorld` объявлено **три** объекта:

| Экспозиция | Переменная в preload.ts | Канал(ы) ipcRenderer.invoke | Методы | Статус использования renderer'ом |
|---|---|---|---|---|
| `window.electronAPI2` | (литерал, без имени) | `ipc-request-2` | `export()`, `dispatch(request: WCD.Request)` | используется: `api.ts` → `exportData`, `importData` |
| `window.electronAPI3` | `electronApi3` | `ipc-dispatch`, `get-system-locale` | `dispatch(request: IpcRequest)`, `getSystemLocale()` | используется: `api.ts` (`init`, `getData`, `putData`, `wipeData`) — **но** вызываются как нетипизированный глобал `electronAPI3` (4 ошибки TS2552) |
| `window.electronAPI` | `electronApi` | `ipc-request`, `ipc-dispatch`, `show-about`, `get-system-locale` | `ipcRequest(request)`, `dispatch(request)`, `getSystemLocale()`, `showAbout()` | используется: `ipcRequest` — 5 функций `api.ts`; `getSystemLocale` — `InitScreen.tsx` (глобал `electronAPI`); **не используется**: `dispatch` (дубль v3), `showAbout` |

Внутри preload `dispatch` и `getSystemLocale` определены **дважды** (для `electronApi3` и `electronApi`) с идентичными телами.

### 2.1. Поколение v1 — `window.electronAPI.ipcRequest`, канал `ipc-request`

Старейший контракт: запрос по строковому `endpoint` с универсальным payload-контейнером.

- Запрос: `{ endpoint: string, token?: string, payload?: { strings?, numbers?, flags?, data? } }`
- Ответ: `{ success: boolean, message?: string, payload?: IpcPayload }`
- Типизация: namespace `electronAPI` в `src/types/electron-api.d.ts`.

**Main:** `handlers/subscription.ts` → цепочка ответственности `Handler.CreateChain` (базовый класс `handlers/Handler.ts`; обработчики возвращают промисы, результат ждёт `ipcMain.handle`):

| Endpoint | Обработчик | Поведение |
|---|---|---|
| `get:check-has-pin` | `CheckHasPinHandler` | `PinGuard.isSettedPin()` → `{success:true, payload:{flags:{hasPin}}}` |
| `get:token` | `ProtectionHandler` | Проверка PIN (`PinGuard.verify`), загрузка ключа ФС (`getKey`), генерация сессионного токена (`model.sessionTokens`) → `payload.strings.token`; при успехе `AppMenu.handleSignIn()`. Ошибка PIN → `{success:false, message:'Incorrect PIN.'}` |
| `put:reset-tokens` | `ProtectionHandler` | Очистка `sessionTokens`, `fsKey`, `data`; `AppMenu.handleSignOut()` |
| `put:pin` | `PinHandler` | `PinGuard.setPin(pin, newPin)` (keytar) |
| `put:remove-pin` | `PinHandler` | `PinGuard.removePin(pin)` |
| неизвестный endpoint | конец цепочки (`IpcHandler.handleEndOfChain`) | `{success:false, message:'No handler', payload:{strings:{endpoint}}}` |

**Потребители (renderer):** все через `api.ts`: `checkPinExists`, `getToken`, `signOut`, `setPin`, `removePin`. Компоненты: `useAuth`, `LoginForm`, `PinCodePanel`, `SetPinModal`, `DeletePinModal`.

### 2.2. Поколение v2 — `window.electronAPI2`, канал `ipc-request-2`

Контракт импорта/экспорта, `{ type: 'export' | 'import' }`:

- Тип запроса: namespace `WCD` (`Request = ExportRequest | ImportRequest`) в `src/types/electron-api.d.ts`; тип экспозиции — `ElectronAPI2` в `src/types/interface.d.ts` (у `dispatch` не указан тип возврата → implicit any).
- Методы preload: `export()` (инвокирует `{type:'export'}`), `dispatch(request)` (пропускает запрос как есть).

**Main:** `handlers/subscription.ts` → `Pipeline([ExportHandler(model)])` из `handlers/`. **Реальная логика**: `handlers/ExportHandler` вызывает команды Model — `Import` / `Export` (`src/main/models/commands/`). Это единственное поколение с работающим экспортом/импортом.

**Потребители:** `api.ts` → `exportData` (через `.export()`), `importData` (через `.dispatch({type:'import'})`). Компонент: `SettingsScreen`. В меню (`src/main/menu/AppMenu.ts`) пункты Export/Import отключены (`enabled: false`), IPC из меню не вызывается.

### 2.3. Поколение v3 — `window.electronAPI3`, канал `ipc-dispatch`

Текущее целевое поколение: типизированный контракт `{ type, payload }` → `{ type, status: 'success' | 'fail', payload }`.

- Контракт запросов/ответов: `IpcRequestMap` / `IpcResponseMap` и производные типы (`IpcRequest`, `IpcResponse`, `IpcRequestFor<T>`, `IpcResponseFor<T>`), интерфейсы `ElectronAPI3` и `ElectronAPI`, глобальный `var electronAPI` и расширение `Window` — в `src/shared/types/ipc.d.ts`. **Полная копия** этого файла лежит в `src/shared/ipc-types.d.ts` (дублирование объявлений см. §4).

Состав цепочки main (`handlers3/subscribe.ts`, `ipcMain.handle('ipc-dispatch')`), порядок прохождения запроса:

| # | Обработчик | Обрабатываемые типы | Реальность |
|---|---|---|---|
| 1 | `AuthHandler` | `auth:sign-in`, `auth:sign-out` | **заглушки**: возвращают фиктивный `{token:'token'}` / пустой success, PIN игнорируется |
| 2 | `InitHandler` | `data:init` | реализован: `initializeFSKey()` + `BackwardFacade.processAll()` (миграция данных), ошибки → fail с `{message}` (+ поле `error` для экземпляров `Error`) |
| 3 | `ProtectionHandler` | все остальные | проверка: в `payload.token` должно быть непустое значение, иначе fail `{message:'Unauthorized'}` |
| 4 | `ChangePinHandler` | `auth:change-pin` | **заглушка**: всегда success, PIN не меняется |
| 5 | `DataHandler` | `data:get`, `data:put`, `data:wipe` | реализован: шифрованные файлы `<key>.enc` в каталоге данных приложения (`FileSystem` + `model.fsKey`); `ENOENT` при get → `{content:''}`; ошибки → fail с `{message, error}` |
| 6 | `ExportHandler` | `data:export`, `data:import` | **заглушки**: export → `payload: undefined`; import → фиктивный `{content:'{}'}`. Model не используется — в отличие от v2-хендлера (§2.2) |
| 7 | `UnsupportedHandler` | всё остальное | бросает `Error('Unsupported request type ...')` → ловится catch в preload |

Типы `auth:get-token`, `auth:dispose-token` объявлены в `IpcRequestMap`, но обработчиков нет и ответов в `IpcResponseMap` нет — фактически они не обслуживаются (до ProtectionHandler доходят только запросы с непустым `token`, а payload этих типов устроен иначе).

**Прямые каналы** (`src/main/controllers/init.ts`, вне цепочек): `get-system-locale` → `app.getLocale()`; `show-about` → `app.showAboutPanel()` (опции панели заполняются в `main.ts` через `fillAboutPanel()`/`SysInfo`).

**Потребители:** `api.ts` → `init` (`data:init`), `getData` / `putData` / `wipeData`; поверх них `getMarks` / `putMarks` / `wipeMarks` (`marks.json`). Компоненты: `InitScreen`, `calendar-container`, `SettingsScreen`. Кроме того, `InitScreen.tsx` напрямую обращается к глобалу `electronAPI.getSystemLocale()` (это уже не v3-объект, а v1-экспозиция).

## 3. Прямые каналы и вспомогательное

| Канал | Регистрация | Назначение | Используется renderer'ом |
|---|---|---|---|
| `show-about` | `controllers/init.ts` | `app.showAboutPanel()` (предзаполнен через `SysInfo.get()`) | **нет** — метод `electronAPI.showAbout` экспонируется, но не вызывается нигде |
| `get-system-locale` | `controllers/init.ts` | `app.getLocale()` | да — через `electronAPI.getSystemLocale()` (`InitScreen.tsx`) и дубль в `electronAPI3` (не используется) |

## 4. Файлы типов и известные проблемы типизации

| Файл | Что описывает | Проблемы |
|---|---|---|
| `src/shared/types/ipc.d.ts` | Контракт v3 (§2.3): карты запросов/ответов, `ElectronAPI`, `ElectronAPI3`, `var electronAPI`, `Window.electronAPI` | Тип `data` в `'data:export': { content: data }` **не определён нигде** (TS2304); слияние `var electronAPI` с namespace из `types/electron-api.d.ts` даёт TS2649; TS2536 — `IpcResponseMap` не покрывает все типы запросов (`app:init`, `auth:get-token`, `auth:dispose-token`) |
| `src/shared/ipc-types.d.ts` | **Полный дубль** `shared/types/ipc.d.ts` (различие — одна пустая строка) | Все те же ошибки; плюс межфайловое дублирование даёт TS2300 «Duplicate identifier» ×5 на файл (type-алиасы не сливаются между файлами) |
| `src/types/electron-api.d.ts` | v1/v2: namespace `WCD` (запросы export/import), namespace `electronAPI` (`IpcRequest` с `endpoint`, `IpcPayload`, `IpcResponse`, функции `ipcRequest`, `getSystemLocale`) | Опечатка `Proimise<string>`; namespace `electronAPI` сливается с глобальным `var electronAPI`, из-за чего тип `window.electronAPI` фактически `ElectronAPI & typeof electronAPI` — только так `ipcRequest` попадает в типизацию (неявно, не задокументировано) |
| `src/types/interface.d.ts` | v2: `ElectronAPI2`, `Window.electronAPI2` | `dispatch(request: WCD.Request)` без указания типа возврата → implicit any (TS7010); фактически метод возвращает результат `ipcRenderer.invoke` (`Promise<void>`), что в типе не отражено |
| `src/declarations.d.ts` | `*.css`, типы Forge/Vite | Не относится к IPC — актуален как есть |

Скрытые ошибки: в `tsconfig.json` указано `skipLibCheck: true`, поэтому все перечисленные ошибки d.ts не попадают в вывод `npm run typecheck`. Единственный фактический вывод `tsc --noEmit` сейчас — 4×TS2552 «Cannot find name 'electronAPI3'» в `src/renderer/api.ts` (строки 63, 67, 74, 81): глобал `electronAPI3` в renderer существует только в рантайме, его нет ни в одном d.ts. При запуске с отключённым `skipLibCheck` (проверено 2026-12-19) — всего 25 ошибок: те же 4×TS2552 + **20 ошибок в d.ts-файлах проекта** (по 9 в паре ipc-dubлей — TS2300 ×5, TS2304 `data` ×2, TS2536 ×1, TS2649 ×1; плюс `Proimise` в `types/electron-api.d.ts` и TS7010 в `types/interface.d.ts`) + 1 в `node_modules` (TS7016 у `@electron/osx-sign`, вне рамок задачи).

Прочие несогласованности типов с рантаймом:

- `getSystemLocale()` объявлен как возвращающий `string`, фактически — `Promise<string>` (потребители ставят `await`).
- Catch-ветки `dispatch` в preload при ошибке возвращают `{ status:'fail', payload: <string>, error }`, тогда как тип и main-хендлеры используют `payload: { message, error? }`. Потребители (`getMarks`/`putMarks`/`wipeMarks`) читают `response.payload.message` — при fail из preload-catch получат `undefined`.
- В `electronApi.dispatch`/`ipcRequest` параметры объявлены как `any` с `@ts-ignore`, что скрывает несоответствия контракта.

## 5. Сводка: что где используется

| Возможность | Метод экспозиции | Канал | Вызывающий код | Статус |
|---|---|---|---|---|
| Проверка наличия PIN | `electronAPI.ipcRequest` | `ipc-request` | `api.ts::checkPinExists` (`useAuth`, `LoginForm`, `PinCodePanel`) | v1, используется |
| Получение токена по PIN | `electronAPI.ipcRequest` | `ipc-request` | `api.ts::getToken` (`useAuth`) | v1, используется |
| Выход (сброс токенов) | `electronAPI.ipcRequest` | `ipc-request` | `api.ts::signOut` (`useAuth`) | v1, используется |
| Установка PIN | `electronAPI.ipcRequest` | `ipc-request` | `api.ts::setPin` (`SetPinModal`) | v1, используется |
| Удаление PIN | `electronAPI.ipcRequest` | `ipc-request` | `api.ts::removePin` (`DeletePinModal`) | v1, используется |
| Экспорт данных | `electronAPI2.export()` | `ipc-request-2` | `api.ts::exportData` (`SettingsScreen`) | v2, используется (реальная логика) |
| Импорт данных | `electronAPI2.dispatch({type:'import'})` | `ipc-request-2` | `api.ts::importData` (`SettingsScreen`) | v2, используется (реальная логика) |
| Инициализация приложения | `electronAPI3.dispatch({type:'data:init'})` | `ipc-dispatch` | `api.ts::init` (`InitScreen`) | v3, используется |
| Чтение/запись/очистка данных | `electronAPI3.dispatch({type:'data:get'\|'data:put'\|'data:wipe'})` | `ipc-dispatch` | `api.ts::getData/putData/wipeData` → `getMarks/putMarks/wipeMarks` (`calendar-container`, `SettingsScreen`) | v3, используется |
| Локаль системы | `electronAPI.getSystemLocale()` | `get-system-locale` | `InitScreen.tsx` (напрямую, глобал) | v1-экспозиция, используется; дубль в `electronAPI3` — нет |
| Показ «О программе» | `electronAPI.showAbout()` | `show-about` | — | **не используется** → кандидат на удаление |
| Дубль typed-dispatch в v1-экспозиции | `electronAPI.dispatch` (дубль v3) | `ipc-dispatch` | — | **не используется** → кандидат на удаление |

Типизированные аналоги v3 для auth-операций (`auth:get-token`, `auth:change-pin`, `auth:sign-out`) и импорта/экспорта (`data:export`, `data:import`) в main отсутствуют или являются заглушками — поэтому перевод v1/v2-вызовов на v3-контракт требует доработки обработчиков (вне рамок текущей задачи унификации).

## 6. Связанные документы

- `doc/planes/2026-12-13-fix-preload-types-error.md` — план унификации: требования R1–R7/R4a, вопросы Q1–Q11 и решения KTD1–KTD8 (все закрыты/приняты), шаги реализации U1–U7.
- `doc/structure.md` — общая архитектура (разделы «Preload-скрипт», «IPC», описание трёх слоёв).