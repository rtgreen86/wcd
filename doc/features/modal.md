# Модальные окна

Документация по реализации модальных окон в renderer-процессе. Все пути указаны относительно `src/renderer/`.

## Общая архитектура

Модальные окна построены поверх нативного JS-компонента **Bootstrap Modal** (`import { Modal as BootstrapModal } from 'bootstrap'`) и обёрнуты в React. React-слой отвечает за:

- жизненный цикл инстанса Bootstrap (`getOrCreateInstance` / `dispose`);
- подписку на стандартные bootstrap-события;
- declarative API (проп `isOpen`) либо императивный API (`ref.show()` / `ref.hide()`);
- конфигурацию внешнего вида и поведения через props.

Сами модалки не являются порталами/оверлеями, которые рисуются «из состояния» — это обычные DOM-узлы в дереве компонента с `aria-hidden="true"`. Bootstrap находит их по id (`data-bs-target="#id"`) и показывает/скрывает через собственный JS.

## Два поколения компонентов

В проекте сосуществуют две реализации:

| | Новая: `components/Modal/` | Старая: `components/modals/` |
|---|---|---|
| Базовый компонент | `Modal.tsx` (controlled, проп `isOpen`) | `Modal.tsx` (imperative, `forwardRef` + `useImperativeHandle`) |
| Конфигурация | битовые флаги: `ModalTypes`, `ModalButtons` | единственный проп `canClose` |
| Header/Footer/кнопки | рендерятся внутри самого `Modal` | вынесены в `components/controls/` и собираются снаружи (см. `FormModal`) |
| Отправка данных | нативный `<form onSubmit={onSubmit}>` | `FormData` + кастомное событие `apply.modal` |
| Триггеры | `ModalToggleButton` из своего индекса | `components/controls/ModalToggleButton` |

Новая реализация — целевая; старая используется существующими бизнес-модалками (PIN и др.) и помечена как легаси. См. также разделы «История» и «WIP».

---

## Новая реализация: `components/Modal/`

Файлы:

- `Modal.tsx` — базовый компонент;
- `types.ts` — типы пропсов (`ModalProps`, `ModalEvent`);
- `enums.ts` — флаги `ModalTypes`, `ModalButtons`;
- `index.ts` — публичный API модуля (используется как `@components/Modal`);
- `ModalToggleButton.tsx` — кнопка-триггер.

### Жизненный цикл инстанса Bootstrap

```tsx
useEffect(() => {
  if (modalRef.current) BootstrapModal.getOrCreateInstance(modalRef.current);
  return () => {
    if (modalRef.current) BootstrapModal.getInstance(modalRef.current).dispose();
  };
}, []);
```

Инстанс создаётся один раз при монтировании и уничтожается при размонтировании. React никогда не «рассинхронизирует» DOM с состоянием модалки напрямую — всё делает bootstrap.

### Подписка на события

Отдельный `useEffect` вешает нативные обработчики на 5 стандартных событий Bootstrap:

| Событие | Коллбэк | Что делает компонент дополнительно |
|---|---|---|
| `show.bs.modal` | `onShow` | — |
| `shown.bs.modal` | `handleShown` → `onShown` | вызывает `onStateChanged(true)` |
| `hide.bs.modal` | `onHide` | — |
| `hidden.bs.modal` | `handleHidden` → `onHidden` | вызывает `onStateChanged(false)` |
| `hidePrevented.bs.modal` | `onHidePrevented` | — |

Обработчики переприсоединяются при изменении соответствующих пропсов (в том числе стабильных обёрток, заботливо созданных через `useCallback`). Имена событий продублированы в константы [`components/ModalEventTypes.ts`](../components/ModalEventTypes.ts), но пока не используются — в коде применяются строковые литералы.

### Управление открытием

Проп `isOpen` — единственный источник истины о видимости:

```tsx
useEffect(() => { if (isOpen) show(); else hide(); }, [isOpen]);
```

Где `show()` / `hide()` вызывают `.show()` / `.hide()` bootstrap-инстанса. Родитель хранит состояние «модалка открыта» сам; компонент лишь синхронизирует его с Bootstrap. Событие `onStateChanged(isOpen)` позволяет подписаться на фактическое (а не ожидаемое) состояние — например, если модалку закрыли по Esc.

### Конфигурация через флаги (`enums.ts`)

```ts
export enum ModalTypes {
  None = 0,
  Scrollable = 1 << 0,   // класс modal-dialog-scrollable
  Centered = 1 << 1,     // класс modal-dialog-centered
  FullScreen = 1 << 2,   // класс modal-fullscreen
  BlockingModal = 1 << 3,
};

export enum ModalButtons {
  None = 0,
  ButtonCancel = 1 << 1,
  ButtonOK = 1 << 2,
};
```

Флаги комбинируются побитовым ИЛИ: `ModalTypes.Centered | ModalTypes.Scrollable`.

- **`BlockingModal`** — модалку нельзя закрыть крестиком, Esc и кликом по фону. Реализуется через `data-bs-backdrop="static"` и `data-bs-keyboard="false"`; в header не рендерится кнопка `.btn-close`.
- **`modalButtons`** — какой набор кнопок показывать в футере (по умолчанию обе). У кнопки OK стоит `type="submit"`, поэтому она отправляет enclosing-форму `<form onSubmit={onSubmit}>` внутри `.modal-content`.
- Подписи кнопок настраиваются пропсами `captionOK` / `captionCancel`; блокировка — проп `disabled`.

### Структура DOM

```
div.modal.fade            ← bootstrap init здесь, id для data-bs-target
  div.modal-dialog(-centered|-scrollable|-fullscreen)
    form.modal-content     ← onSubmit = onShow→onSubmit
      .modal-header        h1.modal-title + (кнопка закрытия, если не BlockingModal)
      .modal-body          children
      .modal-footer        Cancel / OK
```

### `ModalToggleButton` (новая версия)

```tsx
<button type="button" className={`btn ${className}`}
  data-bs-toggle="modal" data-bs-target={target}>
  {children}
</button>
```

Чисто декларативный триггер: не хранит состояния и ничего не слушает. Клик обрабатывает сам Bootstrap — важно лишь, чтобы элемент с указанным `id` (`#modal-set-pin`) уже существовал в DOM.

---

## Старая реализация: `components/modals/` и `components/controls/`

### Базовый `modals/Modal.tsx`

Отличия от нового:

- это `forwardRef`, наружу через `useImperativeHandle` торчат только **`show()`** и **`hide()`** (`ModalRef`). Никакого пропа `isOpen` — открытие/закрытие строго императивное;
- вместо флагов один проп **`canClose`** (по умолчанию `true`): управляет тем же, что `BlockingModal`;
- нет заголовка/футера/формы внутри — разметка `.modal-content` пустая, всё содержимое собирает вызывающий код.

Жизненный цикл инстанса и подписка на bootstrap-события идентичны новой версии.

### `FormModal` + control-компоненты

[`modals/FormModal.tsx`](../../src/renderer/components/modals/FormModal.tsx) — надстройка для форм: собирает заголовок, тело, футер и кнопки из [`components/controls/`](../../src/renderer/components/controls/) (`ModalHeader`, `ModalBody`, `ModalFooter`, `ModalButtonClose`, `Button`).

Ключевая механика — **обратный вызов через кастомное событие `apply.modal`**:

1. В обработчике `show.bs.modal` (`handleShow`) `FormModal` запоминает кнопку-триггер из `event.relatedTarget` в `toggleBtnRef`.
2. При submit формы вызывается `apply()`:
   - собирается `new FormData(formRef.current)`;
   - событие `'apply.modal'` (`{ detail: formData, bubbles: true, cancelable: true }`) сначала диспатчится на саму модалку — обработчик `onApply` может вызвать `event.preventDefault()` и **отменить закрытие** (например, показать ошибку валидации и оставить модалку открытой);
   - затем то же событие всплывает до кнопки-триггеря (`dispatchApplyToButton`) — её обработчик `onApply` в [`controls/ModalToggleButton.tsx`](../../src/renderer/components/controls/ModalToggleButton.tsx) тоже может его intercept'ить.
3. Если событие нигде не отменено — модалка скрывается (`hide()`).

Так возникает паттерн «модалка + триггер общаются через DOM-событие»: бизнес-код, рендерящий кнопку, может обработать результат формы, не зная internals модалки.

`FormModalRef` дополнительно exposes `apply()`, `reset()`, `focusSubmit()` — например, `DeletePinModal` программно вызывает `hide()` после успешной/неуспешной операции.

### Бизнес-модалки

- [`SetPinModal`](../../src/renderer/components/modals/SetPinModal.tsx), `DeletePinModal` — настраивают `disabled`, фокус, блокировку закрытия (`blockClosingRef`) во время асинхронных операций `setPin` / удаление кода;
- [`ModalRequestPIN`](../../src/renderer/components/modals/ModalRequestPIN.tsx) — тонкая обёртка над `Modal`, добавляющая вертикальные отступы (css-класс `modal-request-pin`);

### Пример сборки: `components/panels/PinCodePanel.tsx`

```tsx
{ isSetPinVisible && <ModalToggleButton buttonStyle="outline-dark" target="#modal-set-pin">Set PIN</ModalToggleButton> }
<DeletePinModal id="modal-delete-pin" onSuccess={handleSuccessPinRemoved} />
<SetPinModal    id="modal-set-pin"   onSuccess={handleSuccessPinSet} onFail={handleFailPinSet} />
```

Модалка рендерится в том же дереве, что и кнопка; клик по `data-bs-toggle` находит элемент по `id` и показывает его. Коллбэки (`onShown`, `onApply`) используются для фокуса первого поля PIN, блокировки Esc/fond во время запроса к API и обработки результата.

---

## WIP: `containers/modals/ModalChangePIN.tsx`

Многошаговая мастер-модалка смены PIN (Initial → EnterCurrentPin → EnterNewPin → RepeatNewPin → Done) на `useReducer`. Помечена как `// TODO: delete` — незаконченная, в процессе миграции на новый API (`@components/Modal`). Использовать как референс текущей работы не следует.

## Сводка рекомендуемых практик

- Новая кодовая база использует `@components/Modal`: controlled (`isOpen`) + флаги `ModalTypes` / `ModalButtons`.
- Для блокирующего диалога — `ModalTypes.BlockingModal`, чтобы пользователь не закрыл его крестиком/Esc/fond.
- Триггер: `data-bs-toggle="modal"` + `data-bs-target="#id"`; модалка должна существовать в DOM до клика.
- Следить за фактическим состоянием через `onStateChanged`, а не по проп `isOpen`.
- Легаси-код с `ref.show()/hide()` и событием `apply.modal` мигрирует на новый API постепенно.
