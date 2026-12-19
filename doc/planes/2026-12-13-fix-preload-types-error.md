# План: унификация поколений IPC-API (preload, типы)

Свести три поколения IPC-объектов (`electronAPI`, `electronAPI2`, `electronAPI3`) к одному типизированному `window.electronAPI`, приведя в порядок типы и документацию. Текущее состояние infrastructure зафиксировано в `doc/infrastructure/electron-api.md` (инвентаризация от 2026-12-13). Требования ниже покрывают исходную постановку задачи (пункты 1–5) и замечания предварительного ревью; не воспроизведшиеся или спорные формулировки вынесены в вопросы (Q2, Q3) и решения (KTD). **Обновлено 2026-12-17:** принято решение не делать мост `renderer/api` (R8/R9 сняты); объём задачи сужен до рефакторинга IPC-типов и типизации preload, изменения main и renderer решаются в смежных планах (см. «Границы задачи»). **Обновлено 2026-12-18:** все вопросы Q1–Q11 закрыты; исправление ошибок типов в местах обращений к electronAPI в renderer/main выполняется в рамках этой задачи (R6, Q11).

## Границы задачи (уточнены решением от 2026-12-17)

**Принято решение: мост `src/renderer/api/` не создаётся — требования R8/R9 сняты.** Renderer согласуется с планом `doc/planes/2026-12-16-renderer-services-layer.md`: компоненты обращаются к backend через сервисный слой (интерфейс `DataService`, реализации `ElectronDataService`/`MockDataService`, composition root), построенный поверх единого типизированного `window.electronAPI`; текущий `src/renderer/api.ts` остаётся транспортным фасадом до слияния с services. Ссылки плана services на R8/R9 этого плана и на каталог `src/renderer/api/` считать устаревшими: фактическая зависимость того плана — единый типизированный `window.electronAPI` (R2–R6).

**В объёме этой задачи:**
- **Типизация preload — ключевой результат задачи:** после выполнения preload объявляет ровно один `electronAPI`; все экспонируемые функции типизированы, типы аргументов и результатов описаны явно (R4a);
- **Новая структура и расположение типов** (решение от 2026-12-17, заменяет единый ambient-файл `definitions.d.ts`):
  1. `src/shared/types/ipc.ts` — единый источник экспортируемых типов, общих для main и renderer: объявления каналов renderer→main и ответов, типы событий main→renderer, контракт v3 (`IpcRequestMap`/`IpcResponseMap`) и legacy-типы (v1/v2, `WCD`, `ElectronAPI2` — по мере удаления поколений);
  2. `src/preload/preload.ts` — импортирует типы из `ipc.ts`, использует их для объявления единого объекта; экспортирует тип `export type ElectronAPI = typeof electronAPI;`;
  3. `src/preload/electron-api.d.ts` — расширяет `Window`: `electronAPI: import('./preload').ElectronAPI` + deprecated-объявление `electronAPI2` (Q10, правило 2; KTD5) (файл-модуль с `export {}`);
  4. main импортирует типы из `ipc.ts` и использует их;
  5. renderer может импортировать типы из `ipc.ts` и видит `window.electronAPI` через глобальное расширение `Window`.
- Старые d.ts-файлы IPC удаляются: `src/shared/types/ipc.d.ts`, `src/shared/ipc-types.d.ts` (дубль), `src/types/electron-api.d.ts`, `src/types/interface.d.ts`; при этом объявление `Window.electronAPI2` из `interface.d.ts` сохраняется с пометкой `@deprecated` в новом файле (Q10, правило 2; KTD5). `src/declarations.d.ts` содержит только не-IPC объявления (`*.css`, forge-vite-env) — остаётся как есть;
- Формат fail-ответа в catch-ветках preload (KTD7);
- Транзитная совместимость со старыми экспозициями так, чтобы неисключённые места обращений продолжали работать (Q10, закрыт 2026-12-18: `electronAPI2` — deprecated-шим; `electronAPI3` — удаляется после миграции его мест обращений на единый API в этой же задаче);
- Исправление ошибок типов по правилу R6 (связанные с типами/preload; места обращений к electronAPI в renderer; typecheck-ошибки, порождённые изменениями типов, в main — включая миграцию ссылок на IPC-типы) — решения от 2026-12-18.

**Вне объёма (решаются в других задачах):**
- Изменения main-обработчиков (логика, регистрация каналов) → планы слоя main и `2026-12-16-ipc-preload-layer.md`; **исключение (2026-12-18):** исправление ошибок типов в main-файлах, порождённых миграцией IPC-типов на явные импорты из `@shared/types/ipc` (R4/R6, U5) — логика хендлеров и регистрация каналов не меняются;
- Изменения кода renderer (функциональная миграция `api.ts`/`InitScreen.tsx`, изоляция доступа компонентов к backend) → `2026-12-16-renderer-services-layer.md` (T1–T4), `2026-12-16-renderer-ui-layer.md`; **исключение (2026-12-18):** исправление ошибок типов в местах обращений к electronAPI в renderer, включая 4×TS2552 (R6, Q11);
- Удаление устаревших алиасов (`@api/*`) из конфигов → `2026-12-13-cleanup-configs.md`.

## Смежные планы (doc/planes)

| План | Отношение к этой задаче |
|---|---|
| `2026-12-15-application-layer-architecture.md` | Целевая архитектура слоёв (Main Process / IPC / Renderer): единый пакет типов IPC, каналы в одном месте, тонкие контроллеры. База для планов ниже. |
| `2026-12-16-ipc-preload-layer.md` | Реестр каналов, подписки main→renderer, контракт долгих операций, меню. Опирается на результаты унификации этого плана; T2 (форма поверхности API) пересекается с KTD1–KTD4; имена методов v2 на едином объекте закрыты в Q7 (`exportData`/`importData`, 2026-12-18); реестр каналов T1 сливается с экспортом каналов renderer→main в `src/shared/types/ipc.ts`, типы событий main→renderer описываются там же. |
| `2026-12-16-renderer-services-layer.md` | Целевое состояние renderer: сервисный слой поверх единого типизированного `window.electronAPI`. Снимает зависимость от R8/R9 этого плана; миграция `api.ts` на сервисный слой — там (T1–T4); закрытие TS2552 выполняется в этой задаче правкой мест обращений (Q11/R6), а не в плане services. |
| `2026-12-16-renderer-ui-layer.md` | Слои UI: контейнеры/хуки вместо прямых обращений компонентов к api.ts/глобалам (в т.ч. `InitScreen.getSystemLocale`). Связан с последующей миграцией renderer. |
| `2026-12-16-main-controllers-layer.md` | Тонкие IPC-контроллеры; маппинг «ошибка → IPC-ответ» согласуется с форматом fail из KTD7 этого плана. |
| `2026-12-16-main-models-layer.md` | Бизнес-логика main (в т.ч. команды Export/Import — настоящая логика v3 import/export появится там); связан с Q2 (вариант B) и будущим отказом от канала `ipc-request-2`. |
| `2026-12-16-main-services-layer.md` | Платформенно независимые services (FileSystem/DataStorage) для моделей; контекст переноса логики из handlers3. |
| `2026-12-16-app-security.md` | Сквозная безопасность (webPreferences, CSP): смежный контекст при изменении preload/окон; на контракты IPC не влияет. |
| `2026-12-13-cleanup-configs.md` | Чистка конфигов: удаление неиспользуемых алиасов (`@api/*`, `@components/*`) — принимает вопрос об алиасе `@api` (см. закрытый Q9). |

## Требования

Требования сформулированы как проверяемые утверждения R1–R7 и R4a; R8/R9 сняты решением от 2026-12-17 (см. «Границы задачи»).

**R1. Документация текущего состояния.**
`doc/infrastructure/electron-api.md` должен полностью описывать IPC-взаимодействие main/preload/renderer: все экспонируемые объекты и методы, каналы (`ipc-request`, `ipc-request-2`, `ipc-dispatch`, `show-about`, `get-system-locale`), соответствующие обработчики в `main/handlers/` и `main/handlers3/`, файлы типов и потребителей в renderer. При необходимости обновить `doc/structure.md` (в т.ч. добавить ссылку на документ).
*Первая итерация выполнена: документ заполнен по инвентаризации (см. U1); финальная актуализация после изменений — R7.*

**R2. Один объект `electronAPI`.**
`preload.ts` обязан экспонировать ровно один объект — `window.electronAPI` — со всей текущей используемой функциональностью: методы всех трёх API собираются в единый `ElectronAPI` (Q10, закрыт 2026-12-18). Дубли внутри preload (определения `dispatch` и `getSystemLocale`) устраняются. Судьба старых экспозиций по Q10: `electronAPI3` удаляется в этой задаче — после перевода его мест обращений на единый API она не используется (правило 1; TS2552 исправляются по Q11/R6); `electronAPI2` сохраняется как deprecated-шим, делегирующий `exportData`/`importData`, до миграции renderer (правило 2 — используется; окончательное удаление — план `2026-12-16-renderer-services-layer.md`).

**R3. Разрешение конфликтов имён методов.**
Если имя метода присутствует в нескольких поколениях: версия, которая не используется, удаляется; если используются обе — конфликт разбирается явно (см. KTD2). Дублирующая экспозиция одного имени запрещена.

**R4. Единый источник типов — `src/shared/types/ipc.ts`, модульная структура.**
Все IPC-типы electronAPI описываются в одном модуле `src/shared/types/ipc.ts` (экспортируемые типы, а не ambient-глобалы) и потребляются явными импортами: main (`@shared/types/ipc`, алиас есть в `vite.main.config.mts`), renderer (алиас `@shared`), preload — только `import type` (в `vite.preload.config.mts` алиасы не настроены; type-only импорты стираются esbuild при сборке, разрешение типов идёт через tsconfig paths). Расширение `Window` вынесено в `src/preload/electron-api.d.ts` (`electronAPI: import('./preload').ElectronAPI`). Недопустимы: дубли объявлений (сейчас — 4 файла IPC-типов, два идентичны), неявные intersection-типы (`ElectronAPI & typeof electronAPI`), нетипизированные глобальные переменные (`electronAPI3` без объявления) и подавление ошибок через `@ts-ignore` в коде, работающем с типами API.

**R4a. Типизация функций preload.**
Каждая экспонируемая функция единого `electronAPI` имеет описанные типы аргументов и результата: контракты хранятся как экспортируемые типы в `src/shared/types/ipc.ts`, объект в `preload.ts` объявляется с явной аннотацией контракта (иначе `typeof electronAPI` выведет типы из реализации, а не из контракта), без implicit any и без «голых» `any` там, где контракт известен; возвращаемые типы учитывают реальность `ipcRenderer.invoke` (`Promise<...>`). Проверка — typecheck с `noImplicitAny` и ручная сверка сигнатур с KTD1–KTD4.

**R5. Минимальное изменение API.**
В рамках задачи сводим в один объект только используемые методы: поведение, сигнатуры (где возможно) и внутренние IPC-каналы методов сохраняются. Неиспользуемые методы помечаются для удаления (`@deprecated`/TODO + запись в документации), а не молча удаляются вместе с вызовами.

**R6. Зелёный typecheck; объём исправления ошибок (обновлён 2026-12-18 по Q2/Q3).**
`npm run typecheck` проходит с 0 ошибок. Исправлению подлежат:
1. ошибки типов, непосредственно связанные с изменениями описаний типов и `preload.ts`;
2. ошибки в местах обращений к electronAPI в renderer — в т.ч. существующие 4×TS2552 в `src/renderer/api.ts` (закрываются правкой мест обращений, Q11);
3. ошибки typecheck в Main Process, порождённые изменениями типов/preload, — включая миграцию ссылок на IPC-типы в файлах хендлеров на явные импорты из `@shared/types/ipc` (удаление старых ambient d.ts ломает голые `IpcRequest`/`IpcResponse`/`WCD.Request`/`electronAPI.IpcRequest`; R4, U5).
Остальные ошибки typecheck рассматриваются после реализации (не блокируют задачу). Файлы `.d.ts` проекта не должны давать ошибок и при отключённом `skipLibCheck` (проверено 2026-12-19: сейчас 20 ошибок в d.ts проекта, скрытые настройкой tsconfig; ошибки в `node_modules`, например TS7016 у `@electron/osx-sign`, — вне рамок задачи). Новые подавления (`@ts-ignore`, безосновательный `any`) не допускаются.

**R7. Документация актуальна после изменений.**
`doc/infrastructure/electron-api.md` и при необходимости `doc/structure.md` отражают итоговое состояние: один объект, фактические каналы, список методов, помеченных на удаление.

**R8–R9. Сняты решением от 2026-12-17.**
Мост `src/renderer/api/` (`electronAPI.ts` + `index.ts`) не создаётся; требования о каталоге API-слоя renderer и его границе объёма аннулированы. Renderer согласуется с планом `doc/planes/2026-12-16-renderer-services-layer.md`: сервисный слой строится поверх единого типизированного `window.electronAPI`, текущий `api.ts` остаётся транспортным фасадом до слияния с services. Номера R8/R9 не переназначаются — ссылки из других документов считать устаревшими.

Проверка выполнения: `npm run typecheck && npm test`; тесты не затронуты (прямых ссылок на `electronAPI*` в spec-файлах нет).

## Расхождения требований с текущим состоянием

### Текущее положение: три экспозиции в `preload.ts`

| Экспозиция | Канал(ы) | Методы | Потребители (renderer) |
|---|---|---|---|
| `electronAPI2` | `ipc-request-2` | `export()`, `dispatch(WCD.Request)` (`{type:'export'\|'import'}`) | `api.ts`: `exportData`, `importData` — **используются**; main: `handlers/subscription.ts` → `Pipeline([ExportHandler(model)])` — реальная логика импорта/экспорта через Model |
| `electronAPI3` (переменная `electronApi3`) | `ipc-dispatch` | `dispatch(IpcRequest)`, `getSystemLocale()` | `api.ts`: `init`, `getData`, `putData`, `wipeData` — **используются**, но вызывают как глобал `electronAPI3`, которая нигде не объявлена → 4 ошибки TS2552; main: `handlers3/subscribe.ts` |
| `electronAPI` (переменная `electronApi`) | `ipc-request` + `ipc-dispatch` + прямые каналы | `dispatch` (**дубль** v3, тот же канал), `getSystemLocale` (**дубль** v3), `ipcRequest` (v1-эндпоинты), `showAbout` | `api.ts`: `window.electronAPI.ipcRequest` в 5 функциях (`checkPinExists`, `getToken`, `signOut`, `setPin`, `removePin`) — **используются**; `InitScreen.tsx`: глобал `electronAPI.getSystemLocale()` — используется; main: `handlers/subscription.ts` → цепочка `CheckHasPin → Protection → PinHandler`; `show-about`, `get-system-locale` в `main.ts` |

### R2/R3. Конфликты и неиспользуемое

- **Конфликт `dispatch` (v2 vs v3).** Используются обе версии с разной семантикой: v2 (`ipc-request-2`) — реальный импорт/экспорт; v3 (`ipc-dispatch`) — типизированный контракт, причём `handlers3/ExportHandler` — **заглушка** (возвращает фиктивный `{content:'{}'}`, Model не использует). Просто удалить нельзя → KTD2.
- **Конфликт `getSystemLocale`.** Идентичные реализации в `electronAPI` и `electronAPI3` — тривиально, оставить одну → KTD3.
- **Неиспользуется (кандидаты на пометку по R5):** `showAbout` (+ канал `show-about`; меню `AppMenu.ts` IPC не использует), дубль `dispatch` в v1-экспозиции (→ удалён по правилу 1 Q10, закрыт 2026-12-18), `handlers3/ExportHandler` (никто из renderer не отправляет `data:export`/`data:import`). Остальные — только помечаются (KTD8, Q5).
- **v1-контракт `ipcRequest({endpoint, payload:{strings/numbers/flags/data}})`** — используется; типизированных аналогов v3 покрывает не все вызовы (нет аналога `get:check-has-pin`, а `auth:get-token`/`auth:dispose-token` объявлены в карте, но обработчиков нет), миграция на него — отдельная задача, вне рамок R5. В единый объект включается как есть → KTD4; границы объёма см. Q2.

### R4. Файлы типов

| Файл | Содержание | Проблема |
|---|---|---|
| `src/shared/types/ipc.d.ts` | Контракт v3: `IpcRequestMap`/`IpcResponseMap`, `ElectronAPI`, `ElectronAPI3`, глобальный `var electronAPI`, `Window` | Тип `data` в `'data:export': {content: data}` не определён (TS2304); `var electronAPI` конфликтует с namespace из `types/electron-api.d.ts` (TS2649) |
| `src/shared/ipc-types.d.ts` | **Полный дубль** предыдущего | Все те же ошибки (по 9 на файл пары: TS2300 ×5, TS2304 ×2, TS2536 ×1, TS2649 ×1 — проверено 2026-12-19); межфайловое дублирование type-алиасов даёт TS2300 «Duplicate identifier» |
| `src/types/electron-api.d.ts` | Namespace `WCD` (контракт v2) + namespace `electronAPI` (`ipcRequest`, `getSystemLocale`) | Опечатка `Proimise<string>`; слияние namespace и `var electronAPI` даёт неявный тип `window.electronAPI = ElectronAPI & typeof electronAPI` — только так `ipcRequest` «протёк» в типизацию (хрупко, не задокументировано) |
| `src/types/interface.d.ts` | `ElectronAPI2` + расширение `Window` | `dispatch` без типа возврата → implicit any (TS7010); фактически метод возвращает результат `ipcRenderer.invoke`, что в типе не отражено |
| `src/declarations.d.ts` | `*.css`, forge-vite-env | Не относится к IPC — оставить как есть |

Все ошибки d.ts скрыты `skipLibCheck: true` в `tsconfig.json` (единственный tsconfig покрывает все три процесса, поэтому «типы доступны везде» уже выполняется формально — проблема именно в дублях и битых объявлениях). Целевое состояние — KTD5/KTD6.

### R5 vs задача «избавиться от лишних поколений» (границы объёма — см. Q2)

Полное сводивание поколений в один канал (перевод v1/v2 на контракт v3) **не укладывается** в «менять API минимально»: потребовались бы правки контракта (`IpcRequestMap`), перенос реальной логики Export/Import в `handlers3`, переписывание main-обработчиков. Фиксируем предложение: сводим **поверхность экспозиции** (один объект, вызовы renderer), каналы и main-хендлеры не трогаем; неиспользуемое помечаем. Полная миграция на v3 — отдельная задача (KTD2, вариант B).

### R6. Фактический typecheck и прежние замечания ревью (см. Q3)

Проверено `npx tsc --noEmit` (текущий конфиг) и `--skipLibCheck false`:

- **«В preload.ts ошибки TypeScript» — не воспроизводится:** 0 ошибок в `preload.ts`. Однако там два `@ts-ignore`, `request: any`, и fail-ответы не соответствуют объявленному типу (см. KTD7; Q4 закрыт 2026-12-18) — замечание частично по делу, но не в части ошибок компиляции.
- **«В InitScreen.tsx TS не видит electronAPI» — не воспроизводится:** `InitScreen.tsx:27` (`electronAPI.getSystemLocale()` как глобал) компилируется за счёт `var electronAPI` из d.ts. Вероятно, замечание устарело или относилось к другому состоянию кода. **Реальные ошибки typecheck:** 4×TS2552 «Cannot find name 'electronAPI3'» в `src/renderer/api.ts` (строки 63, 67, 74, 81) — именно они попадают под R6.
- При `--skipLibCheck false` (проверено 2026-12-19) — всего 25 ошибок: базовые 4×TS2552 + 20 ошибок d.ts-файлов проекта (перечислены выше) + 1 в `node_modules/@electron/osx-sign` (TS7016, вне рамок задачи).

### Потенциальный рантайм-баг (влияет на R4/R6, требует решения)

Тип объявляет fail-ответ как `payload: { message: string, error?: Error }` — так и возвращают main-хендлеры (`handlers3/DataHandler.ts` и др.). Но catch-ветки в `preload.ts` (обе копии `dispatch`) возвращают `payload: <string>` + отдельное поле `error`. Потребители `getMarks`/`putMarks`/`wipeMarks` читают `response.payload.message` — при fail из preload-catch получат `undefined`. → KTD7 (Q4 закрыт 2026-12-18: resolved-fail передаёт только message; ошибки, доходящие как rejection, остаются `Error`).

## Вопросы

**Q1 — закрыт (2026-12-18).** Тип `data` в контракте v3: `'data:export': { token: string, content: data }` — тип `data` не определён нигде (TS2304). **Решение: `content: string`.** Исправление вносится в `src/shared/types/ipc.ts` на шаге U2; заглушка `unknown` + TODO не нужна. Связан с R4, KTD5.

**Q2 — закрыт (2026-12-18).** Границы унификации: изменения планируются в описании типов и `preload.ts` (по сути вариант (а) — поверхность и типы, без полной миграции v1/v2 на контракт v3; полная миграция — последующая задача). Правила обработки typecheck-ошибок зафиксированы в R6 (обновлён 2026-12-18): исправляются ошибки, непосредственно связанные с изменениями типов и preload.ts, а также ошибки в местах обращений к electronAPI в renderer и typecheck-ошибки, порождённые изменениями типов, в Main Process (R6 категория 3); остальные ошибки рассматриваются после реализации.

**Q3 — закрыт (2026-12-18).** Место наблюдения TS-ошибок из прежних замечаний ревью не выяснено (в текущем состоянии репозитория не воспроизводятся). Вместо уточнения прошлых отчётов принято правило из R6: правим ошибки, связанные с изменениями типов/preload, и ошибки в местах обращений к electronAPI (renderer), а также typecheck-ошибки, порождённые изменениями типов, в Main Process (категория 3); остальные — после реализации.

**Q4 — закрыт (2026-12-18).** Как передавать ошибку при сбое: **для rejected promise оставить `Error`** (не конвертировать в plain-object; при reject через `ipcRenderer.invoke` Electron достраивает объект ошибки на стороне renderer — message/stack сохраняются); **если сбоя передан как штатный resolved-ответ (`{status:'fail', ...}`) — передавать только сообщение** (`payload: { message: string }`, поле `error` из контракта убрать). Реализация — KTD7.

**Q5 — закрыт (2026-12-18).** Неиспользуемые API — **только пометить** (`@deprecated`/TODO + запись в документации); решение об удалении каждого элемента принимается отдельно, вне рамок этой задачи. Реализация — KTD8/U6.

**Q6 — закрыт (2026-12-17).** Гранулярность фасада `electronAPI.ts` относилась к снятому требованию R8 (мост renderer/api не делается). Вопрос о форме доступа компонентов к backend перенесён в план `2026-12-16-renderer-services-layer.md` (сервисный слой поверх единого типизированного `window.electronAPI`).

**Q7 — закрыт (2026-12-18).** Имена методов v2 на едином объекте: **`exportData` и `importData`** (отказ от зарезервированного ESM `import`/`export`; имена совпадают с публичными функциями, которые вызывает `api.ts`). Реализация — KTD1/KTD2. Явный тип возврата для этих методов задаётся по KTD6/R4a при переносе типов в `src/shared/types/ipc.ts`.

**Q8 — закрыт (2026-12-17).** Вопрос рантайм-состояния между миграцией renderer (U4) и переписыванием preload утратил актуальность: U4 снят вместе с R8/R9, renderer в этой задаче не меняется. Сожительство старых и новых экспозиций в preload перенесено в Q10.

**Q9 — закрыт (2026-12-17).** Вопрос путей импорта относился к переносу `api.ts` в каталог `src/renderer/api/` (снятому R8). Файловая структура renderer не меняется. Справка: алиас `@api/* → src/renderer/api/*` устаревший, в коде не используется (настроен только в `tsconfig.json:18` и `vite.renderer.config.mts`); его удаление — в плане `2026-12-13-cleanup-configs.md`.

**Q10 — закрыт (2026-12-18).** Методы всех трёх API собираются в один объект `ElectronAPI` (единственный `contextBridge.exposeInMainWorld('electronAPI', ...)`; KTD1). Конфликты имён разбираются по статусу использования:
1. **Конфликт + не используется → удалить** при сборке. Конкретный случай: дубль `dispatch` в v1-экспозиции (`ipc-dispatch`, renderer не вызывает `window.electronAPI.dispatch`) — удаляется (R3/KTD3, правило 1). Это точечное исключение из Q5/KTD8: только-пометка действует для неиспользуемых элементов **без** конфликта имён (`showAbout`, типы `auth:get-token`/`auth:dispose-token`).
2. **Конфликт + используется → оставить с пометкой `@deprecated`.** Конкретное применение:
   - v2-методы `export()`/`dispatch({type:'import'})` (используются: `api.ts`, строки 53, 57) в едином объекте получают неконфликтующие имена `exportData`/`importData` (Q7/KTD2); старая экспозиция `electronAPI2` остаётся deprecated-шимом, делегирующим им. Места обращений в `api.ts` в этой задаче **не мигрируются** (KTD2: миграция — план services), поэтому типы и объявление `Window.electronAPI2` сохраняются с пометкой «подлежит удалению вместе с поколением».
   - v3-методы `dispatch`/`getSystemLocale` живут внутри единого объекта (`dispatch` = контракт v3, KTD2; дубль `getSystemLocale` сводится к одной реализации, KTD3). Сама экспозиция `electronAPI3` шимом **не сохраняется**: её 4 обращения в `api.ts` — ошибки TS2552, исправляемые прямо в этой задаче по Q11/R6 (перевод на единый API), поэтому после правок она не используется → удаляется (правило 1).

Итоговый облик экспозиций preload: один `electronAPI`; `electronAPI2` — deprecated-шим до миграции renderer (план `2026-12-16-renderer-services-layer.md`, удаление — отдельное решение); `electronAPI3` — удаляется в этой задаче после миграции его мест обращений.

**Q11 — закрыт (2026-12-18).** Разрешён решением от 2026-12-18 (правка R6): ошибки в местах обращений к electronAPI в renderer исправляются, поэтому 4×TS2552 закрываются непосредственно в `src/renderer/api.ts` (`electronAPI3.dispatch(...)` → вызовы единого типизированного API). Временное deprecated-объявление глобала `electronAPI3` не вводится.

## Ключевые решения (KTD)

Статус каждого KTD: **«принято»** — все открытые вопросы закрыты (Q1–Q5, Q7, Q10, Q11 — 2026-12-18; Q6/Q8/Q9 — решением от 2026-12-17). Окончательное подтверждение решений — при реализации через units и проверки R1–R7/R4a; изменения решений фиксируются датой в этом документе.

**KTD1. Единая точка экспозиции.**
Один вызов `contextBridge.exposeInMainWorld('electronAPI', ...)` с объектом, содержащим все используемые методы: `dispatch` (v3), `getSystemLocale`, `ipcRequest` (v1), `exportData`/`importData` (v2; имена — Q7, закрыт 2026-12-18). Экспозиции по Q10 (закрыт 2026-12-18): `electronAPI3` удаляется в этой задаче — его места обращений мигрируют на единый API по Q11/R6, после чего экспозиция не используется (правило 1); `electronAPI2` остаётся deprecated-шимом, делегирующим `exportData`/`importData`, и удаляется после миграции renderer (правило 2; R2). Обоснование: R2; единственный типизированный канал для renderer.

**KTD2. Разрешение конфликта `dispatch` (v2 vs v3) — вариант A.**
В едином объекте `dispatch` = v3 (`ipc-dispatch`, типизированный контракт). Методы v2 получают неконфликтующие имена (Q7, закрыт 2026-12-18): **`exportData()`** и **`importData()`** — отказ от зарезервированных имён ESM `export`/`import` (Q7); оба идут в канал `ipc-request-2` (реальная логика через Model сохраняется). Перевод `api.ts` на новые имена — вне объёма этой задачи (план `2026-12-16-renderer-services-layer.md`, T1–T4); до него совместимость обеспечивает deprecated-шим `electronAPI2` (Q10 закрыт 2026-12-18, правило 2 — сохранён как используемый). Main не трогается. Обоснование: соответствует R5 (минимальные изменения), конфликт по R3 снят переименованием, а не удалением используемой функциональности. Вариант B (перенос Import/Export в `handlers3`, удаление канала `ipc-request-2`) — отложен в отдельную задачу (Q2).

**KTD3. `getSystemLocale` — одна реализация.**
Идентичные определения в `electronApi3` и `electronApi` сводятся к одному методу единого объекта (канал `get-system-locale`). Дубль `dispatch` в v1-экспозиции (`ipc-dispatch`) удаляется как неиспользуемая копия по правилу 1 Q10 (закрыт 2026-12-18; согласуется с R3).

**KTD4. v1-`ipcRequest` включается в единый объект как есть.**
Пять функций `api.ts` продолжают ходить в канал `ipc-request` через метод `ipcRequest` единого объекта; контракт `{endpoint, payload:{strings/numbers/flags/data}}` не меняется. Миграция на типизированные v3-запросы (`auth:*`) — отдельная задача (Q2); в документации метод помечается как подлежащий последующей миграции. Обоснование: R5; типовые аналоги v3 покрывают не все вызовы (нет `get:check-has-pin`).

**KTD5. Структура типов: `src/shared/types/ipc.ts` + производный тип preload.**
Единый источник экспортируемых IPC-типов — модуль `src/shared/types/ipc.ts`: объявления каналов renderer→main и соответствующих ответов, типы событий main→renderer (задел под T3 плана `2026-12-16-ipc-preload-layer.md`), контракт v3 (`IpcRequestMap`/`IpcResponseMap`). Сюда же переезжают legacy-типы как экспорты с пометкой «подлежит удалению вместе с поколением»: namespace `WCD` (канал v2), типы v1, `ElectronAPI2` (нужен deprecated-шиму `electronAPI2` до миграции renderer — Q10, правило 2). Имена типов v1 экспортируются с префиксом (`V1IpcPayload`/`V1IpcRequest`/`V1IpcResponse`): имена `IpcRequest`/`IpcResponse` в корневом уровне модуля уже заняты union-типами контракта v3, а вторая декларация того же имени в одном модуле — TS2300; ссылки в main-хендлерах v1 (`electronAPI.IpcRequest`/`.IpcResponse`) обновляются на новые имена по R4/R6 (U5).
Механика вывода типа поверхности: в `preload.ts` единый объект объявляется с явной аннотацией контракта из `ipc.ts`, затем `export type ElectronAPI = typeof electronAPI;` — тип экспонируемой поверхности выводится из проаннотированной реализации (R4a), а не описывается интерфейсом заново.
Расширение `Window`: отдельный файл-модуль `src/preload/electron-api.d.ts` (с объявлением устаревшего `electronAPI2` — Q10, правило 2; иначе обращения `window.electronAPI2.*` в `api.ts` станут ошибкой типов после удаления `interface.d.ts`, что противоречит сохранению шима):
```ts
export {}; // делает файл модулем
declare global {
  interface Window {
    electronAPI: import('./preload').ElectronAPI;
    /** @deprecated удалить после миграции renderer (план 2026-12-16-renderer-services-layer); Q10, правило 2 */
    electronAPI2: import('../shared/types/ipc').ElectronAPI2;
  }
}
```
Удалить старые IPC d.ts-файлы: `src/shared/types/ipc.d.ts`, `src/shared/ipc-types.d.ts` (дубль), `src/types/electron-api.d.ts`, `src/types/interface.d.ts` — при этом объявление `Window.electronAPI2` из `interface.d.ts` сохраняется с пометкой `@deprecated` в новом файле (выше). Исправить по пути: тип `data` → `content: string` (Q1 закрыт 2026-12-18), опечатку `Proimise`, явные типы возврата вместо implicit any. `src/declarations.d.ts` (`*.css`, forge-vite-env) не трогается.
Технические условия: в preload — только `import type { ... } from '@shared/types/ipc'` (алиасы в `vite.preload.config.mts` нет; type-only импорты стираются при сборке, для будущих value-импортов понадобится добавить алиас в конфиг preload); main/renderer потребляют через `@shared` (алиасы настроены в vite-конфигах и tsconfig; jest `moduleNameMapper` покрывает `@shared`).
Обоснование: R4/R4a; явные импорты вместо ambient-глобалов, устраняет TS2300/TS2649/TS2304 и разбросанность типов.

**KTD6. Типизация renderer — только через `window.electronAPI`.**
Убрать глобальный `var electronAPI`, namespace-слияние `electronAPI` и расширение `Window` из старых d.ts (источник неявного intersection-типа); исключение — deprecated-объявление `Window.electronAPI2`, сохраняемое в новом `electron-api.d.ts` по Q10 (правило 2). Расширение `Window` для единого API единственное: `src/preload/electron-api.d.ts` c `electronAPI: import('./preload').ElectronAPI` (KTD5) — тип поверхности выводится из проаннотированного объекта preload (R4a), все методы (`dispatch`, `getSystemLocale`, `ipcRequest`, `exportData`, `importData`) имеют точные типы аргументов и результата вместо `any`/`@ts-ignore`. Renderer при необходимости импортирует контракты из `src/shared/types/ipc.ts`; изоляция доступа компонентов к `window.electronAPI.*` — не в этой задаче: она выполняется сервисным слоем `ElectronDataService` по плану `2026-12-16-renderer-services-layer.md` (T1–T4); до него транспортный фасад `src/renderer/api.ts` остаётся единственным потребителем. Исключение по Q11/R6 (закрыты 2026-12-18): временное deprecated-объявление глобала `electronAPI3` **не вводится** — TS2552 исправляются прямо в местах обращений `src/renderer/api.ts`. Обоснование: R4; явная типизация без скрытых слияний.

**KTD7. Формат fail-ответа — по Q4 (закрыт 2026-12-18).**
Два канала доставки ошибки:
- **Resolved-ответ со статусом `fail`:** payload передаёт только `{ message: string }`; поле `error` убирается из контракта (`IpcResponseMap` в `src/shared/types/ipc.ts`). Catch-ветки preload возвращают именно такой формат (без «голого» string-payload и без отдельного верхнеуровневого `error`); потребители `getMarks`/`putMarks`/`wipeMarks` читают `response.payload.message` — получают корректное значение вместо `undefined`. Если из-за удаления поля у main-хендлеров появятся excess-property ошибки на return-literal'ах — они правятся в рамках R6 (категория 1: связаны с изменениями типов). В `src/renderer/api.ts` три места читают `response.payload.error` как `cause` при `throw new Error(...)` (~строки 91, 111, 118) — после удаления поля это ошибки типов по R6 (категория 2: места обращений к electronAPI); исправляются упрощением до `new Error(message)` (брос остаётся rejected promise с `Error` — второй пункт ниже).
- **Rejected promise:** ошибка остаётся объектом `Error` (Electron восстанавливает её при reject через `invoke`; message/stack сохраняются) — не конвертировать в plain-object и не оборачивать в fail-payload.
Обоснование: рантайм-баг с `undefined` устраняется; семантика «исключение → rejection, штатный сбой → fail+message» явная.

**KTD8. Неиспользуемое — только пометить; удаление каждого элемента — отдельное решение (Q5 закрыт 2026-12-18).**
Пометить `@deprecated`/TODO в коде там, где это в объёме задачи (типы: `auth:get-token`/`auth:dispose-token`; метод preload `showAbout` — переносится в единый объект с пометкой, его канал `show-about` и регистрация в `main.ts` не меняются); пункты на стороне main (`showAbout` + канал `show-about` в `main.ts`, заглушки `handlers3/ExportHandler`) фиксируются только записью в `doc/infrastructure/electron-api.md` со ссылками на планы `2026-12-16-ipc-preload-layer.md` (T4/T5) и main-слоя. Исключение по Q10 (закрыт 2026-12-18, правило 1): неиспользуемые элементы, **конфликтующие по имени** с методами единого объекта, удаляются при сборке (дубль `dispatch` в v1-экспозиции; KTD3). Для остальных элементов удаление в этой задаче не производится ни для одного; каждое удаление — отдельное будущее решение. Обоснование: R5; поведение приложения и код main не меняются.

## Шаги реализации (units)

Порядок подобран так, чтобы после каждого unit `npm run typecheck` не показывал новых ошибок относительно предыдущего и сборка оставалась запускаемой; рантайм-совместимость: deprecated-шим для `electronAPI2` сохраняется, экспозиция `electronAPI3` удаляется в том же изменении, в котором её места обращений мигрируют на единый API (Q10, закрыт 2026-12-18). Удаление старых IPC d.ts-файлов и создание нового `electron-api.d.ts` выполняются тоже атомарно на U5 — вместе с переписыванием preload и миграцией ссылок на типы; между units typecheck не краснеет. Зависимости указаны для каждого unit.

**U1. Документация текущего состояния.** *(выполнено — R1; инвентаризация от 2026-12-13, сверено с кодом 2026-12-19)*
Заполнить `doc/infrastructure/electron-api.md` инвентаризацией: три экспозиции, каналы, обработчики main, файлы типов, потребители, известные проблемы типизации. При необходимости поправить `doc/structure.md`.
Зависимости: —. Проверка: документ описывает фактическое состояние кода; ссылки из плана ведут на него. *Сверка 2026-12-19:* подтверждены три экспозиции, цепочки и потребители, дубль `ipc-types.d.ts`, базовая линия typecheck (4×TS2552 в `api.ts`); исправлены расхождения: регистрация прямых каналов перенесена на `controllers/init.ts` (коммит 6a635c0), `AppMenu.tsx` → `AppMenu.ts`, уточнён fail-формат `InitHandler`, устаревшая ссылка «ДП-1…ДП-3» заменена на Q/KTD/U; в `doc/structure.md` добавлены ссылка на документ и строка `controllers/init.ts`.

**U2. Создать `src/shared/types/ipc.ts` — единый модуль IPC-типов.**
Создать модуль и перенести в него контракт v3 из `src/shared/types/ipc.d.ts` (`IpcRequestMap`/`IpcResponseMap`, типы каналов renderer→main и ответов, производные union-типы `IpcRequest`/`IpcResponse`/`IpcRequestFor`/`IpcResponseFor`); экспортировать legacy-типы с пометкой «подлежит удалению вместе с поколением»: namespace `WCD`, типы v1 — верхнеуровнево, без воссоздания namespace `electronAPI` (слияние namespace+var даёт TS2649, см. KTD6), под именами, не конфликтующими с контрактом v3: `V1IpcPayload`/`V1IpcRequest`/`V1IpcResponse` (`IpcRequest`/`IpcResponse` уже заняты v3; вторая декларация того же имени в модуле = TS2300), `ElectronAPI2`. Удалить дубль `src/shared/ipc-types.d.ts`; исправить тип `data` → `content: string` (Q1 закрыт 2026-12-18) и опечатку `Proimise` по пути переноса; добавить задел экспорта типов событий main→renderer (по T3 плана `2026-12-16-ipc-preload-layer.md`, сами события — не в этой задаче).
Зависимости: — (Q1 закрыт). Проверка: `npm run typecheck` без изменений относительно базовой линии — только 4×TS2552 в `api.ts` (закрываются по Q11); с `--skipLibCheck false` исчезли TS2300 «Duplicate identifier» между двумя d.ts-файлами ipc, прочие ошибки старых d.ts (в т.ч. TS2304 `data`) сохраняются до их удаления на U5.

**U3. Типизировать preload: единый объект + производный тип `ElectronAPI`.**
В `preload.ts`: объявить единый объект с явной аннотацией контракта из `src/shared/types/ipc.ts` (`import type`; алиас в vite.preload.config не настраивать — type-only импорт стирается при сборке) и экспортировать `export type ElectronAPI = typeof electronAPI;`. Старые экспозиции и старые IPC d.ts-файлы в этом unit не трогаются: удаление ambient-деклараций выполняется атомарно на U5 вместе с созданием нового `electron-api.d.ts` и миграцией ссылок на типы (иначе typecheck покраснеет между units — старые объекты preload, main-хендлеры и голые вызовы в `InitScreen.tsx` ссылаются на глобалы из старых d.ts). Проверить, что `@shared/types/ipc` резолвится из всех трёх процессов (алиасы в vite-конфигах и tsconfig есть; jest `moduleNameMapper` покрывает `@shared`).
Зависимости: U2, KTD5/KTD6, R4a. Проверка: методы единого объекта в `preload.ts` имеют явные сигнатуры аргументов/результатов (R4a); `npm run typecheck` — без новых ошибок относительно базовой линии.

**U4 — отменён решением от 2026-12-17 (вместе с R8/R9).**
Миграция renderer на единый API-слой, создание каталога `src/renderer/api/` и удаление алиаса `@api/*` из конфигов — вне объёма этой задачи. Логика renderer не меняется; при этом по Q11/R6 (решение от 2026-12-18) ошибки типов в местах обращений (`api.ts`, `InitScreen.tsx`) исправляются прямо в U5 — временное deprecated-объявление глобала `electronAPI3` не вводится. Удаление алиасов — `2026-12-13-cleanup-configs.md`. Номер U4 не переназначается.

**U5. Переписать `preload.ts` на единую экспозицию + исправить ошибки в местах обращений.**
Оставить один `contextBridge.exposeInMainWorld('electronAPI', {...})` со всеми методами (KTD1). Дубли `dispatch`/`getSystemLocale` убрать (KTD3; дубль `dispatch` v1 — удаление по правилу 1 Q10); v2-импорт/экспорт направить в `ipc-request-2` под именами `exportData`/`importData` (KTD2, Q7 закрыт 2026-12-18); v1-`ipcRequest` — как есть (KTD4). Экспозиции по Q10 (закрыт 2026-12-18): `electronAPI2` сохранить как deprecated-шим с `@deprecated`, делегирующий `exportData`/`importData` (правило 2 — используется); экспозицию `electronAPI3` удалить — её места обращений мигрируются на единый API в этом же изменении, после чего она не используется (правило 1). Метод `showAbout` перенести в единый объект с пометкой `@deprecated`/TODO (KTD8; конфликта нет — только-пометка по Q5). Привести catch-ветки к формату KTD7 (resolved-fail — только `message`; ошибки, доходящие как rejection, остаются `Error`); при excess-property ошибках в return-literal'ах main-хендлеров после удаления поля `error` из контракта — исправить их по R6. Убрать `@ts-ignore`/`any`, типизировать по контрактам `src/shared/types/ipc.ts`. В том же изменении атомарно переключить объявления типов: создать `src/preload/electron-api.d.ts` (сниппет KTD5: `electronAPI` + deprecated-объявление `electronAPI2`) и удалить старые IPC d.ts-файлы: `src/shared/types/ipc.d.ts`, `src/shared/ipc-types.d.ts` (если не удалён на U2), `src/types/electron-api.d.ts`, `src/types/interface.d.ts`.
По R6 (решение 2026-12-18) в том же изменении исправить ошибки типов в местах обращений: `src/renderer/api.ts` — 4×TS2552 (`electronAPI3.*` → единый типизированный API, Q11) и три чтения `response.payload.error` как `cause` (~строки 91, 111, 118) — упрощаются до `new Error(message)` по KTD7; места обращений к `window.electronAPI2` не меняются (шим сохранён по Q10, правило 2); `InitScreen.tsx` — голый вызов `electronAPI.getSystemLocale()` (строка 27) после удаления старых d.ts теряет ambient-namespace и станет ошибкой → исправить на `window.electronAPI.getSystemLocale()`; Main Process — перевести ссылки на IPC-типы в файлах хендлеров на явные импорты из `@shared/types/ipc`: после удаления ambient-деклараций голые `IpcRequest`/`IpcResponse`/`IpcResponseFor`/`WCD.Request`/`electronAPI.IpcRequest` становятся ошибками (handlers3: AuthHandler, ChangePinHandler, DataHandler, ExportHandler, InitHandler, ProtectionHandler, UnsupportedHandler, subscribe.ts; handlers: IpcHandler, CheckHasPinHandler, ProtectionHandler, PinHandler, ExportHandler, subscription.ts) — R6 категория 3 / R4. Логика main/renderer не меняется.
Зависимости: U3, KTD1–KTD5, KTD7, Q10, Q11/R6. Проверка: в рантайме renderer видит `window.electronAPI` и working-шим `electronAPI2`; экспозиции `electronAPI3` нет; старые IPC d.ts-файлы удалены (в `src/declarations.d.ts` остались только не-IPC объявления); каналы и обработчики main не менялись; git diff main/renderer — только правки типов и миграция ссылок на типы (без изменения логики и каналов); `npm run typecheck` — 0 ошибок (R6); ручная проверка ключевых потоков (инициализация, PIN, marks).

**U6. Зафиксировать план удаления неиспользуемого.**
В пределах объёма задачи (типы/preload) пометить `@deprecated`/TODO: типы `auth:get-token`/`auth:dispose-token` в `IpcRequestMap`; метод `showAbout` в едином объекте (неиспользуемый — Q5/KTD8; его канал `show-about` и регистрация в `main.ts` не меняются). Legacy-методы v2 `exportData`/`importData` в коде не помечаются: они используются, поэтому правило пометки Q5/R5 на них не распространяется (deprecated-элемент — сам шим `electronAPI2`, KTD2); их статус до перехода на типизированный контракт v3 (Q2) фиксируется в документации (U7). Неиспользуемые элементы, конфликтующие по имени, удалены на U5 (правило 1 Q10: дубль `dispatch` в v1-экспозиции) — дополнительных удалений здесь не производится. Пункты, требующие правок main (`showAbout` + регистрация канала `show-about` в `main.ts`, заглушки `handlers3/ExportHandler`), **в коде не трогаются** — фиксируются в `doc/infrastructure/electron-api.md` как задачи планов `2026-12-16-ipc-preload-layer.md` (T4/T5) и main-слоя. Удаление в этой задаче не производится: решение об удалении каждого элемента — отдельное (Q5, закрыт 2026-12-18).
Зависимости: U5, KTD8. Проверка: помеченное не вызывается из renderer; сборка и тесты зелёные.

**U7. Актуализировать документацию после изменений.**
Привести `doc/infrastructure/electron-api.md` в соответствие с итоговым состоянием: один объект `electronAPI` (+ deprecated-шим `electronAPI2` и срок его удаления; экспозиции `electronAPI3` больше нет), фактические каналы, список методов и помеченных на удаление; при необходимости обновить `doc/structure.md` (разделы про preload/IPC/типы).
Зависимости: U5/U6, R7. Проверка: документация описывает фактический код без расхождений.

### Сводная зависимость unit-ов

```
U1 (док-вопрос) ─────────────┐
Все Q закрыты (последняя партия — 2026-12-18: Q10, Q11) ┼─► U2 (модуль ipc.ts) ─► U3 (типизация preload) ─► U5 (preload + шим electronAPI2) ─► U6 (метки удаления) ─► U7 (док-после)
```
(U4 отменён 2026-12-17; Q1 закрыл `content: string` до старта U2.)

Критерий завершения задачи: `npm run typecheck && npm test` зелёные (4×TS2552 закрыты правкой мест обращений в renderer — Q11/R6); preload экспонирует один типизированный `window.electronAPI` — все функции с описанными типами аргументов и результата, единый источник экспортируемых IPC-типов `src/shared/types/ipc.ts`, производный тип `ElectronAPI` из `preload.ts`, расширение `Window` в `src/preload/electron-api.d.ts`; старые IPC d.ts-файлы удалены (R4/R4a); `electronAPI2` сохранён как deprecated-шим с пометкой `@deprecated` и сроком удаления, экспозиция `electronAPI3` удалена после миграции её мест обращений в этой задаче (Q10 закрыт 2026-12-18); в main/renderer — только исправления ошибок типов в местах обращений к electronAPI и миграция ссылок на IPC-типы на явные импорты `@shared/types/ipc` в файлах хендлеров, логика и каналы не изменены (R6); неиспользуемое помечено или зафиксировано в документации со ссылками на смежные планы; документация актуальна (R1–R7, R4a выполнены, R8/R9 сняты решением от 2026-12-17).
