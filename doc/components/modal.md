# Модальные окна (`Modal`, `useModalDialog`)

Документация по реализации модальных окон в renderer-процессе. Все пути указаны относительно `src/renderer/`. Документ описывает **единственную** реализацию поверх Bootstrap Modal — результат перестройки по плану [`doc/planes/done/improve-modals.md`](../planes/done/improve-modals.md); легаси-слои (`components/modals/` с `FormModal`, control-компоненты модалок, событие `apply.modal`, data-атрибутные триггеры открытия) удалены.

## Общая архитектура

Диалоги построены поверх JS-компонента **Bootstrap Modal** (`import { Modal as BootstrapModal } from 'bootstrap'`), но React-слой полностью контролирует жизненный цикл: вызов диалога — программный, через реестр контроллеров и хук. Три уровня:

| Уровень | Файл | Роль |
|---|---|---|
| Базовый компонент | [`components/Modal/Modal.tsx`](../../src/renderer/components/Modal/Modal.tsx) | React-обёртка `.modal > .modal-dialog > .modal-content` + секции `Modal.Header/Body/Footer`; рендер через портал в `document.body` |
| Контроллер | [`components/Modal/ModalController.ts`](../../src/renderer/components/Modal/ModalController.ts) | Безреактивная машина состояний: инстанс Bootstrap, подписки на 5 bootstrap-событий, промисы вызовов (`show`→`shown`, `prompt`→`hidden`), политика единственного открытого диалога. Общие контракты без React — в [`components/Modal/types.ts`](../../src/renderer/components/Modal/types.ts) |
| Реестр + хуки | [`components/Modal/registry.ts`](../../src/renderer/components/Modal/registry.ts), [`components/Modal/hooks.ts`](../../src/renderer/components/Modal/hooks.ts) | Модульный `Map` «id → контроллер»; `hooks.ts` — оба хука подкаталога: публичный `useModalDialog` (чистый прокси `show/prompt/close(result?)` по ключу реестра) и внутренний `useModalContext` |

Публичная поверхность подкаталога — баррель [`components/Modal/index.ts`](../../src/renderer/components/Modal/index.ts) (намеренно узкий):

```ts
export { Modal } from './Modal';
export type { ModalProps } from './Modal';          // React-тип пропов живёт в файле компонента
export { useModalDialog } from './hooks';
export type { ModalApi } from './ModalController';  // Pick по членам класса — рядом с классом
export type { ModalHideEvent, ModalResult } from './types';
```

Всё остальное (контроллер, реестр, контекст `ModalContext`, тестовые двойники) — внутренние файлы и наружу не утекают. Бизнес-диалоги импортируют по относительным путям (`'../Modal'`); алиас `@components/*` в новом коде не используется (помечен на удаление).

### Канал взаимодействия: только программный вызов

**Канал управления — только программный вызов; data-API — лишь для кнопок закрытия** (KTD21, ревизия 2026-12-13). Открытие и конфиг передаются исключительно через один и тот же хук `useModalDialog(id)` (`show`/`prompt`/`close(result?)`) и `controller.attach(element, config)`. Data-атрибуты Bootstrap как каналы управления **не поддерживаются**: `data-bs-toggle="modal"`, `data-bs-target="#id"`, `data-bs-backdrop`, `data-bs-keyboard` обходят контроллер — конфиг не проходит через reconcile, ожидающие промисы не резолвятся; корректная работа при этом не гарантируется.

Единственное исключение — кнопки пользовательского **закрытия**: крестик в `Modal.Header` и кнопки Cancel в футерах бизнес-диалогов делаются обычными Bootstrap-кнопками с `data-bs-dismiss="modal"` **без обработчиков**. Делегат документа, зарегистрированный при импорте модуля `bootstrap`, вызывает `hide()` того же инстанса, что создал контроллер (инстанс найден через `Data`), поэтому закрытие идёт штатными событиями: `hide.bs.modal` (`reason: 'dismiss'` — динамическое вето `onHide` работает) и `hidden.bs.modal` (результат в промисе `prompt()`, восстановление фокуса). Программное закрытие из содержимого диалога (например, после submit) — через `close(result?)`.

Controlled-режима нет: пропа `isOpen` у `<Modal>` не существует (R19); коллбэки смены состояния заменяют зеркала bootstrap-событий `onShown/onHidden`.

## Компонент `<Modal>`

```tsx
export interface ModalProps extends React.HTMLAttributes<HTMLDivElement> {
  id: string;                        // ключ реестра и DOM-id корня (голый id без решётки)
  canClose?: boolean;                // по умолчанию true — статическая отменяемость
  onShow?: (event: CustomEvent) => void;
  onShown?: (event: CustomEvent) => void;
  onHide?: (event: ModalHideEvent) => void;   // { reason, preventDefault() }
  onHidden?: (event: CustomEvent) => void;
}
```

Сборка — присоединением секций: `Object.assign(ModalRoot, { Header, Body, Footer })`. Секции читают контекст (`id`, `titleId`, `canClose`, `data`); отдельного пропа закрытия нет — крестик шапки представляет собой обычную кнопку `data-bs-dismiss="modal"` (KTD21 рев. 2026-12-13), кнопки футера собирает бизнес-диалог.

### Props

| Проле | Тип | По умолчанию | Назначение |
|---|---|---|---|
| `id` | `string` | — | Голый id без решётки: ключ реестра контроллеров и DOM-id корневого `.modal`. Формат CSS-селектора не используется (KTD21) |
| `canClose` | `boolean?` | `true` | Статическая отменяемость. При `false`: экземпляр Bootstrap создаётся с `{ backdrop: 'static', keyboard: false }`, крестик в шапке не рендерится, Esc/backdrop блокируются. Программный `close(result?)` **не** блокируется (Q13) |
| `onShow`/`onShown`/`onHide`/`onHidden` | функции? | — | Зеркала bootstrap-событий; коллбэки обновляются на каждом рендере (latest-ref), подписки не пересоздаются. Синхронный `preventDefault()` в `onShow` отменяет показ; в `onHide` — **любое** закрытие, включая программное (KTD16) |
| `className` | `string?` | — | Классы Bootstrap диалога: сливаются через `classnames` с обязательным `modal-dialog` и уходят **только** на `.modal-dialog` (R17/KTD20) |
| *(остальные)* | из `HTMLAttributes<HTMLDivElement>` | — | Rest-спред на корневой `.modal`: aria-* (`aria-describedby` и др.) передаются как есть, в JSX kebab-case (KTD25/R18) |

Исключения из rest-спада: `className` (только `.modal-dialog`) и собственный `aria-labelledby={titleId}` — проставляется **после** `{...rest}`, поэтому сгенерированный id всегда выигрывает у случайно переданного извне (KTD25).

### Структура DOM и классы

```
div.modal.fade              ← корень; классы закреплены за компонентом + Bootstrap, внешнего канала классов нет
  div.modal-dialog (+ className)   ← единственный канал классов вариантов (R17/KTD20)
    div.modal-content        ← базовый класс добавляется самой `Modal`
      Modal.Header → .modal-header > h1.modal-title#titleId (+ крестик при canClose)
      Modal.Body   → .modal-body
      Modal.Footer → .modal-footer
```

- Корневой элемент статичен (KTD6): React не перезаписывает `class`/`style`, которые правит Bootstrap; рендер через **портал** в `document.body` — снимается зависимость от предков с `transform`/`overflow`.
- `role="dialog"` и `aria-modal` вручную **не** проставляются — их добавляет сам Bootstrap (R18).
- Содержимое монтируется **лениво**: между `show` и `hidden` (KTD7). Побочно: естественный сброс неуправляемых полей между показами и ленивый рендер тяжёлых диалогов.

### Данные: поток через контекст

Данные в диалог идут **параметром вызова** `show(data)`/`prompt(data)`, а не пропами (KTD2/R9): контроллер перед показом запрашивает синхронный коммит (`flushSync`) React-state, содержимое получает `data` из контекста — первый кадр отрисуется уже с ними. Пропов для данных у `<Modal>` нет.

### Доступность (R18/KTD25)

- При наличии `Modal.Header` на `.modal` проставляется `aria-labelledby`, ведущий на `titleId`: id рождается один раз в `Modal`, ставится на `.modal-title` и передаётся секциям через контекст — связка не может разойтись. Шапки нет вообще — атрибут не проставляется (даже если бы заголовок был пуст); пустой текст заголовка значения не меняет (Q17).
- `aria-describedby` вызывающий код передаёт rest-спредом прямо на `<Modal>` (например, `aria-describedby={`${id}-desc`}`, id — у элемента внутри `Modal.Body`).

### Фокус

Ловушка фокуса Bootstrap (`FocusTrap`) только **удерживает** фокус внутри диалога и НЕ возвращает его триггеру при закрытии. Поэтому `<Modal>` запоминает `document.activeElement` на событии `show.bs.modal` (синхронно до активации ловушки) и восстанавливает фокус на `hidden`, если элемент ещё в DOM — работает и для программных вызовов (недостаток 7 плана).

## Контроллер: жизненный цикл вызова

Контроллер (`ModalController`) — безреактивный класс, создаётся при первом рендере `<Modal>` и подключается к его DOM-узлу. Ключевые гарантии:

- `show(data?)` резолвится на событии `shown`; `prompt(data?)` — на `hidden` результатом; `close(result?)` — лишь **попытка** закрытия: не ждёт завершения и не даёт обратной связи о нём (R8/KTD3), наблюдение за закрытием — через подписку на `onHidden` или промис `prompt()`. Отдельного `hide()` нет.
- Результат `close(result?)`: без параметров → `{ ok: false, reason: 'dismiss' }`; форма ошибки `{ ok: false, reason, error? }` проходит как есть; иначе оборачивается в `{ ok: true, data }` (Q2/Q3). Инициатор закрытия различается на `hide.bs.modal`: программный вызов даёт `reason: 'programmatic'`, пользовательский (крестик/Cancel через `data-bs-dismiss`, Esc, фон) — `'dismiss'`.
- Результат `close(result?)` доходит до ожидающего `prompt()`, **только если закрытие реально состоялось**: вето `onHide` откатывает его; вызов до события `shown` (окно анимации открытия, когда Bootstrap сам сделал бы `hide()` no-op) игнорируется без следа — устаревший результат не утекает между показами (ревью 2026-12-13, замечание 2).
- **Политика единственного открытого диалога** (KTD23/Q14): слот проверяется среди всех записей реестра по маркеру «открыт» (`show` → `hidden`); повторный in-flight вызов того же контроллера возвращает **тот же промис**; занятый чужим диалогом слот — реджект исключением. Очередь вызовов не поддерживается намеренно.
- Размонтирование до завершения вызова: ожидающий `prompt()` резолвится `{ ok: false, reason: 'unmount' }`, ожидающий `show()` реджектится; ни один наблюдаемый промис не остаётся висящим (KTD24).
- Вызовы до подключения контроллера к `<Modal>` реджектятся ошибкой «not attached» — хук отвечает тем же исключением с id диалога.
- Согласование конфига (KTD17/KTD18): пересоздать инстанс во время показа нельзя; новый конфиг запоминается и применяется **после** `hidden`. При `detach()` слушатели снимаются, инстанс уничтожается, стили body восстанавливаются вручную.

### Реестр (KTD10/Q12)

Обычный `Map` уровня модуля: регистрация не вызывает ререндеры; у каждого `BrowserWindow` свой renderer и свой реестр (осознанно приемлемо). Дубликат ключа игнорируется — «первый выигрывает», на проигравшую регистрацию печатается `console.warn`; отмена регистрации удаляет запись **только при совпадении идентичности** контроллера (защита от гонки размонтирования).

## Хук `useModalDialog<D, R>(id)`

```ts
const dialog = useModalDialog<boolean>('modal-set-pin');

await dialog.show();                       // Promise<void> — на shown
const result = await dialog.prompt(data);  // ModalResult<boolean> — на hidden
dialog.close(true);                        // попытка закрытия; обратной связи о нём нет
```

Хук — чистый прокси по id: ничего не хранит, ни на что не подписывается; поиск контроллера в реестре происходит **в момент вызова**. Стабильный объект через `useMemo` по id. Ключи — голые id без решётки (`modal-set-pin`, а не `#modal-set-pin`).

Типизация результата — четырёхвариантный союз (R8):

```ts
type ModalResult<R> =
  | { ok: true; data: R }
  | { ok: false; reason: 'dismiss' }        // пользователь закрыл / close() без результата
  | { ok: false; reason: 'error'; error?: Error }  // сбой операции — значение, не исключение (Q3)
  | { ok: false; reason: 'unmount' };       // диалог размонтирован во время ожидания
```

Реджект промиса `show`/`prompt` возможен только в исключительных случаях (занятый слот, вызов до монтирования, отмена показа) — вызывающий код обычно ловит их пустым `catch`.

> **Важно для TypeScript-кода:** сужение союза по `result.ok` требует флага `strictNullChecks`, который в текущем `tsconfig.json` проекта **отключён**. Без него TS не сужает союзы по булевым литералам-дискриминантам; рабочий паттерн — проверка присутствия свойства: `if ('data' in result) … else if (result.reason === 'error') …`.

## Бизнес-диалоги и пример сборки

Эталон вызывающего кода — [`components/panels/PinCodePanel.tsx`](../../src/renderer/components/panels/PinCodePanel.tsx):

```tsx
const setPinDialog = useModalDialog<boolean>(SET_PIN_MODAL_ID);   // 'modal-set-pin'

async function handleSetPin() {
  try {
    const result = await setPinDialog.prompt();
    if ('data' in result) handleSuccessPinSet();       // close(true) внутри диалога
    else if (result.reason === 'error') handleFailPinSet();
  } catch { /* реджект возможен только в исключительных случаях */ }
}

// В JSX: триггер — обычная кнопка без data-атрибутов; диалог смонтирован рядом.
<Button className="btn-outline-dark" onClick={handleSetPin}>Set PIN</Button>
<SetPinModal />
```

Правила бизнес-диалога ([`components/modals/SetPinModal.tsx`](../../src/renderer/components/modals/SetPinModal.tsx), [`DeletePinModal.tsx`](../../src/renderer/components/modals/DeletePinModal.tsx)):

- id экспортируются константами (`SET_PIN_MODAL_ID`, `DELETE_PIN_MODAL_ID`) — вызывающий код и содержимое диалога ссылаются на один ключ;
- форма размещается **внутри** `Modal.Body` как `<form id={useId()} onSubmit noValidate>`; submit-кнопка в футере связана нативным атрибутом `form={formId}` (KTD13) — Enter в полях тоже отправляет; встроенной формы и кнопок в базовой `Modal` больше нет;
- busy-состояние асинхронной операции блокирует **пользовательские** закрытия через динамическое вето: `onHide={(e) => { if (busy && e.reason === 'dismiss') e.preventDefault(); }}`. Крестик и Cancel — кнопки с `data-bs-dismiss="modal"` без обработчиков (KTD21 рев. 2026-12-13): их закрытие приходит как `reason: 'dismiss'` и этим вето блокируется; **программный** close из submit проходит (`close(true)` при успехе, `close({ ok: false, reason: 'error', error })` при сбое), чтобы вызывающий код обработал результат из промиса;
- сброс полей формы — на `hidden` (побочный эффект ленивого монтирования содержимого);
- полноэкранный диалог задаётся тем же механизмом: `className="modal-fullscreen"` + `canClose={false}` (R6/Q6).

## Тесты

Спецификации лежат рядом с исходниками (`<имя>.spec.tsx`, R15): [`Modal.spec.tsx`](../../src/renderer/components/Modal/Modal.spec.tsx), [`ModalController.spec.ts`](../../src/renderer/components/Modal/ModalController.spec.ts), [`hooks.spec.tsx`](../../src/renderer/components/Modal/hooks.spec.tsx), [`registry.spec.ts`](../../src/renderer/components/Modal/registry.spec.ts). Импорты — относительные внутри подкаталога; алиасы `@components`/`@api` в тестах не используются (jest их не резолвит — `moduleNameMapper` знает только `@shared`/`@main`).

Bootstrap в jsdom не выполняет CSS-переходы, поэтому реальные события `shown`/`hidden` никогда не приходят. Спецификации мокнут `'bootstrap'` синхронным двойником [`BootstrapModalMock.ts`](../../src/renderer/components/Modal/BootstrapModalMock.ts) (события диспатчатся на элемент; флаг `deferShown` моделирует окно «открыт, но show ещё не завершился»). Реестр — модульный синглтон: каждый тест снимает созданные записи (`afterEach`).

## Поддерживаемые классы `.modal-dialog` (R17)

Все значения задаются только CSS-классами Bootstrap через проп `className`. **Правило:** базовый класс `modal-dialog` всегда добавляет сама `Modal`, вызывающий код передаёт только модификаторы — они **сливаются** через `classnames`, а не перезаписывают базовый. Классы корню `.modal` передать нельзя (KTD20): его классы (`modal`, `fade`, `show`) закреплены за компонентом и Bootstrap.

| Группа | Класс | Что даёт |
|---|---|---|
| Поведение | `modal-dialog-centered` | Вертикальное центрирование диалога |
| Поведение | `modal-dialog-scrollable` | Прокручивается только `.modal-body`, шапка/подвал неподвижны |
| Размеры | `modal-sm` | max-width 300px |
| Размеры | (без модификатора) | Стандартный «medium», max-width 500px |
| Размеры | `modal-lg` | max-width 800px |
| Размеры | `modal-xl` | max-width 1140px |
| Размеры | `modal-xxl` | max-width 1320px |
| Полноэкранные | `modal-fullscreen` | Во все брейкпоинты: на весь viewport |
| Полноэкранные | `modal-fullscreen-{sm,md,lg,xl,xxl}-down` | На весь viewport ниже/равно указанному брейкпоинту (576/768/992/1200/1400px) |

Набор извлечен из [`doc/lib/bootstrap-modal-5.3.md`](../lib/bootstrap-modal-5.3.md); типизированных вариантов (`ModalTypes.Centered/Scrollable/FullScreen` и битовых флагов) в API больше нет.

## Сводка рекомендуемых практик

- Открывать диалоги **только** через `useModalDialog(id)`; data-атрибуты для открытия и конфига (`data-bs-toggle`, `data-bs-target`, `data-bs-backdrop`, `data-bs-keyboard`) не использовать — они не поддерживаются (KTD21). Кнопки закрытия (крестик, Cancel) делать обычными кнопками с `data-bs-dismiss="modal"` без обработчиков: контроллер получает такое закрытие штатными событиями hide/hidden (KTD21 рев. 2026-12-13).
- Id диалога экспортировать константой из бизнес-диалога; ключи — голые id без решётки.
- Не передавать базовый класс `modal-dialog` вручную; варианты оформления — только через `className`.
- Блокирующим диалогам задавать `canClose={false}`; во время асинхронных операций в бизнес-кода использовать динамическое вето `onHide`, а не статический проп.
- Результат операции оформлять значением промиса `prompt()`: успех → `close(data)`, сбой запроса → `close({ ok: false, reason: 'error', error })`, пользовательская отмена ничего не меняет.
- Для недоступных сужений типов по `result.ok` (см. выше о `strictNullChecks`) использовать проверку `'data' in result`.
- Не рендерить `<Modal>` вне места вызова: хук ищет контроллер в момент вызова, до монтирования диалога вызовы реджектятся.