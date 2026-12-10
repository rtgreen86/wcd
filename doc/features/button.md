# Кнопки (`Button`)

Документация по реализации кнопок в renderer-процессе. Все пути указаны относительно `src/renderer/`.

## Общая архитектура

`Button` — тонкая React-обёртка над нативным `<button>` для построения UI на классами **Bootstrap**. Styles не хранятся в компоненте: он только собирает набор классов (`btn`, `btn-{style}`, `btn-lg` / `btn-sm`) через библиотеку `classnames`, а само оформление (цвета, отступы, состояния hover/focus/disabled) берётся из `bootstrap/dist/css/bootstrap.css`, который подключается глобально в [`index.tsx`](../../src/renderer/index.tsx):

```ts
import 'bootstrap/dist/css/bootstrap.css';
```

Подход: **типизированные стили + делегирование Classes CSS-фреймворку**. Это даёт строгую типизацию вариантов в TypeScript (union вместо строковых литералов) и единое место для генерации классов (`getClassName`), которое переиспользуется другими control-компонентами.

## Файлы модуля `components/controls/`

| Файл | Назначение |
|---|---|
| [`Button.tsx`](../../src/renderer/components/controls/Button.tsx) | Базовый компонент + экспортирует типы и `getClassName` |
| [`ButtonStyles.tsx`](../../src/renderer/components/controls/ButtonStyles.tsx) | Константы стилей-строк, из которых выводится тип `ButtonStyle` |
| [`ModalToggleButton.tsx`](../../src/renderer/components/controls/ModalToggleButton.tsx) | Расширяет `ButtonProps`, добавляя атрибуты для открытия модалки |
| [`ModalButtonClose.tsx`](../../src/renderer/components/controls/ModalButtonClose.tsx) | Кнопка закрытия в футере модалки (использует общий `getClassName`) |

Обратите внимание: `index.ts` модуля controls реэкспортит **только** `ModalToggleButton`. Остальные импортируются по относительному пути (`../controls/Button`), отдельного публичного API у `Button` нет.

## Компонент `Button`

```tsx
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(({
  buttonStyle, buttonSize, children,
  ...restProps
}: ButtonProps, ref) => (
  <button ref={ref} className={getClassName({ buttonStyle, buttonSize })} {...restProps}>
    { children }
  </button>
));
```

Компонент — **чистая функциональная обёртка без состояния**:

- принимает `forwardRef`, чтобы родитель мог программно получить DOM-узел кнопки (например, для `.focus()` после открытия модалки или для управления фокусом submit-кнопки в `FormModal`);
- вычисляет только один класс через `getClassName`;
- все остальные проп (`type`, `disabled`, `onClick`, `id`, а также любые `data-*`) пробрасываются на `<button>` без изменений благодаря `{ ...restProps }`.

Такой spread — ключевой механизм расширяемости: дочерние компоненты (`ModalToggleButton`, будущие триггеры) добавляют свои bootstrap-атрибуты, не переопределяя сам компонент.

### Props (`ButtonProps`)

| Проле | Тип | По умолчанию | Назначение |
|---|---|---|---|
| `id` | `string?` | — | DOM id (используется как `data-bs-target="#id"` для модалок) |
| `buttonStyle` | `ButtonStyle?` | `'secondary'` | Вариант оформления Bootstrap (`btn-secondary`, `btn-danger`…) |
| `buttonSize` | `'large' \| 'small'?` | — (обычный размер) | Размер: `btn-lg` / `btn-sm` |
| `type` | `'button' \| 'submit' \| 'reset'?` | нативное значение (`"submit"`) | Тип кнопки; для отправки формы внутри `<form>` нужен `"submit"` |
| `disabled` | `boolean?` | — | Блокировка кнопки |
| `children` | `ReactNode?` | — | Содержимое (текст или иконка) |
| `onClick` | `(e: MouseEvent<HTMLButtonElement>) => void` | — | Обработчик клика |

## Стили: `ButtonStyles.tsx` и тип `ButtonStyle`

Список стилей задаётся простыми строковыми константами:

```ts
export const Primary = 'primary';
export const Secondary = 'secondary';
// … Success, Danger, Warning, Info, Light, Dark, Link
// + outline-варианты: OutlinePrimary … OutlineDark
```

Тип выводится автоматически из значений модуля:

```ts
export type ButtonStyle = typeof ButtonStyles[keyof typeof ButtonStyles];
```

Итого `ButtonStyle` — union из 17 строковых литералов: `'primary' | 'secondary' | … | 'outline-dark'`. Это даёт два преимущества перед ручным перечислением юниона:

- добавление нового стиля в `ButtonStyles.tsx` сразу становится доступно везде;
- компилятор отклонит опечатку вроде `buttonStyle="dangre"`.

Поскольку значения — это обычные строки, их можно передавать в проп без кастов. Касты вида `'danger' as ButtonStyle` (встречаются в бизнес-модалках, например в [`DeletePinModal`](../../src/renderer/components/modals/DeletePinModal.tsx)) исторически появились до того, как типы стали автоматически выводиться; сейчас они избыточны.

## Генерация классов: `getClassName`

Функция экспортируется отдельно и используется самими control-компонентами, чтобы не дублировать логику:

```ts
export const getClassName = ({ buttonStyle = 'secondary', buttonSize }) => classNames(
  'btn',
  `btn-${buttonStyle}`,
  {
    'btn-lg': buttonSize === 'large',
    'btn-sm': buttonSize === 'small'
  }
);
```

Результат для примеров:

| Props | Итоговый className |
|---|---|
| `{}` | `btn btn-secondary` |
| `{ buttonStyle: 'danger' }` | `btn btn-danger` |
| `{ buttonStyle: 'outline-dark', buttonSize: 'small' }` | `btn btn-outline-dark btn-sm` |

## Родственные компоненты

### `ModalToggleButton` (controls) — триггер модалки

```tsx
interface ModalToggleButtonProps extends ButtonProps {
  target: `#${string}`,           // template-literal тип: строка обязательно начинается с '#'
  onApply?: (formData: CustomEvent<FormData>) => void;
}

export const ModalToggleButton = ({ target, children, onApply = () => undefined, ...restProps }: ModalToggleButtonProps) => {
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => { /* подписка на событие 'apply.modal' */ }, []);

  return <Button ref={buttonRef} data-bs-toggle="modal" data-bs-target={target} {...restProps}>{children}</Button>;
};
```

Не рендерит `<button>` сам — строит его через `Button`. Расширяет интерфейс `ButtonProps` двумя полями:

- `target` (шаблонный тип `` `#${string}` ``) — id модалки для `data-bs-target`; тип на уровне TypeScript заставляет указывать селектор, а не просто строку;
- `onApply` — обработчик кастомного DOM-события `apply.modal`, всплывающего от формы при её submit (механика описана в [modal.md](./modal.md), раздел «Старая реализация»). Обработчик добавляется на саму кнопку через `buttonRef.current.addEventListener` — то есть здесь снова используется `forwardRef` из `Button`.

Используется в бизнес-коде так:

```tsx
{ isSetPinVisible && <ModalToggleButton buttonStyle="outline-dark" target="#modal-set-pin">Set PIN</ModalToggleButton> }
{ isDeletePinVisible && <ModalToggleButton buttonStyle="danger" target="#modal-delete-pin">Delete PIN</ModalToggleButton> }
```

### `ModalButtonClose` — кнопка закрытия в футере модалки

Не использует сам компонент `Button`, а переиспользует только его экспорт `getClassName`:

```tsx
<button className={getClassName({ buttonStyle, buttonSize })} type={type} data-bs-dismiss="modal" {...restProps}>
  {children}
</button>
```

Логика та же (стиль/размер из тех же пропсов), но жёстко добавлены `data-bs-dismiss="modal"` и `type` (по умолчанию `'button'`). Применяется в [`FormModal`](../../src/renderer/components/modals/FormModal.tsx) и [`MessageBox`](../../src/renderer/components/modals/MessageBox.tsx) как «Отмена».

### Кнопка отправки в `FormModal`

Единственное прямое место использования `<Button>` внутри формы модалки:

```tsx
<Button ref={submitBtnRef} type="submit" buttonStyle={submitButtonStyle as ButtonStyle} disabled={disabled}>
  {submitCaption}
</Button>
<ModalButtonClose buttonStyle='secondary' data-bs-dismiss="modal">{cancelCaption}</ModalButtonClose>
```

Оба параметра — `type`, `disabled`, `buttonStyle` — управляются снаружи: бизнес-модалка (`DeletePinModal`) передаёт `submitButtonStyle = 'danger'`, а также включает/выключает `disabled` во время асинхронной операции (запрос set/remove PIN).

## Примеры использования в проекте

- [`components/modals/FormModal.tsx`](../../src/renderer/components/modals/FormModal.tsx) — submit-кнопка формы;
- [`components/modals/DeletePinModal.tsx`](../../src/renderer/components/modals/DeletePinModal.tsx) — задаёт `danger`-стиль кнопки удаления;
- [`components/panels/PinCodePanel.tsx`](../../src/renderer/components/panels/PinCodePanel.tsx) — триггеры через `ModalToggleButton`;
- [`components/controls/ModalButtonClose.tsx`](../../src/renderer/components/controls/ModalButtonClose.tsx), [`MessageBox.tsx`](../../src/renderer/components/modals/MessageBox.tsx) — кнопки закрытия/подтверждения в модалках.

## Пробелы и отличия от целевого подхода

В проекте не все кнопки используют `Button`/`getClassName`. Для унификации следует знать о текущем расхождении:

| Где | Что сейчас | Замечание |
|---|---|---|
| [`components/LockButton.tsx`](../../src/renderer/components/LockButton.tsx), [`main-panel.tsx`](../../src/renderer/components/main-panel.tsx), [`back-panel.jsx`](../../src/renderer/components/back-panel.jsx) | handwritten `<button className="btn">` с material-иконкой | Не проходит через `getClassName`; кандидат на миграцию |
| [`components/Modal/Modal.tsx`](../../src/renderer/components/Modal/Modal.tsx) (старая модалка) | Хардкод `className='btn btn-secondary'` / `'btn btn-primary'` в футере | Легаси, см. [modal.md](./modal.md) |
| [`components/screens/SettingsScreen.tsx`](../../src/renderer/components/screens/SettingsScreen.tsx) | Нативные `<button>` вообще без классов (Export/Import/Wipe, все `disabled`) | Не соответствует системе стилей; кнопки пока плейсхолдеры |

## Сводка рекомендуемых практик

- Использовать `Button` для всех интерактивных кнопок; вариант задавать через типизированный `buttonStyle`, а не сырой строкой.
- Не добавлять inline-стили: оформление живёт в Bootstrap CSS, компонент отвечает только за классы.
- Для открытия модалки — `ModalToggleButton` из `controls/` (`data-bs-toggle` + `target="#id"`); модалка должна существовать в DOM до клика.
- Для закрытия модалки внутри футера — `ModalButtonClose`, а не отдельная реализация с хардкодом классов.
- При добавлении нового стиля — экспортировать константу из [`ButtonStyles.tsx`](../../src/renderer/components/controls/ButtonStyles.tsx); тип `ButtonStyle` обновится автоматически.