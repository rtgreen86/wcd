# Кнопки (`Button`)

Документация по реализации кнопок в renderer-процессе. Все пути указаны относительно `src/renderer/`.

## Общая архитектура

`Button` — тонкая React-обёртка над нативным `<button>` для построения UI на классах **Bootstrap**. Стилей компонент не хранит: он только добавляет базовый класс `btn` и объединяет его с классами, переданными вызывающим кодом через проп `className` (через библиотеку `classnames`). Само оформление (цвета, отступы, состояния hover/focus/disabled) берётся из `bootstrap/dist/css/bootstrap.css`, который подключается глобально в [`index.tsx`](../../src/renderer/index.tsx):

```ts
import 'bootstrap/dist/css/bootstrap.css';
```

Подход: **делегирование оформления CSS-фреймворку + единственный канал классов — `className`**. Типизированных вариантов (`buttonStyle`), размера (`buttonSize`) и DOM-id (`id`) в API больше нет; классы Bootstrap передаются сырыми строками. Это осознанный компромисс: опечатка в имени класса компилируется без ошибки и не даёт оформления в рантайме.

## Файлы модуля

| Файл | Назначение |
|---|---|
| [`Button.tsx`](../../src/renderer/components/Button.tsx) | Единственная реализация кнопки + экспортирует `ButtonProps` и хелпер `getClassName` |
| [`controls/ModalButtonClose.tsx`](../../src/renderer/components/controls/ModalButtonClose.tsx) | Кнопка отмены в футере модалки (использует тот же хелпер `getClassName`) |

Компонент живёт в корне `components/` как корневой элемент UI-кита. Реэкспорт из барреля `index.ts` и публичного API не сделано — импорт выполняется по относительному пути (`'../Button'`, `'./Button'`). Алиас `@components/*` для этого не используется (помечен на удаление).

Раньше в проекте существовали `controls/ButtonStyles.tsx` (константы вариантов) и `controls/ModalToggleButton.tsx` (триггер модалки) — оба удалены: варианты перенесены в справочник ниже, а триггеры мигрировали на `Button` с явной передачей bootstrap-атрибутов.

## Компонент `Button`

```tsx
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {}

export const getClassName = (className?: string) => classNames('btn', className);

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(({
  type = 'button',
  children,
  className,
  ...restProps
}: ButtonProps, ref) => {
  return <button ref={ref} type={type} className={getClassName(className)} {...restProps}>{children}</button>;
});
```

Компонент — **чистая функциональная обёртка без состояния**:

- принимает `forwardRef`, чтобы родитель мог программно получить DOM-узел кнопки (например, `.focus()` submit-кнопки в [`FormModal`](../../src/renderer/components/modals/FormModal.tsx));
- вычисляет итоговый `className`: базовый `btn` **сливается** с переданными классами, а не перезаписывает их (`className` деструктурируется отдельно от spread — это исправляет известный баг со старым `{ ...restProps }`, затиралимым вычисленный класс);
- остальные проп (`disabled`, `onClick`, `data-*`, `aria-*` и любые другие HTML-атрибуты кнопки) пробрасываются на `<button>` без изменений.

### Props (`ButtonProps`)

Интерфейс расширяет `React.ButtonHTMLAttributes<HTMLButtonElement>`, поэтому принимает **все стандартные атрибуты нативной кнопки** (включая `aria-*`, `data-bs-*`, `title`, `form` и т.д.) — TypeScript не отклоняет легитимные HTML-атрибуты.

| Проле | Тип | По умолчанию | Назначение |
|---|---|---|---|
| `type` | `'button' \| 'submit' \| 'reset'` | `'button'` | Тип кнопки. Дефолт задан явно, чтобы `<Button>` внутри формы случайно не отправлял её; для отправки нужно намеренно передать `type="submit"` |
| `className` | `string?` | — | Классы Bootstrap (оформление и размер: `btn-primary`, `btn-danger`, `btn-outline-dark`, `btn-sm`…). Сливается с базовым `btn` |
| `disabled` | `boolean?` | — | Блокировка кнопки (для нативных кнопок достаточно самого атрибута) |
| `onClick` | `(e: MouseEvent<HTMLButtonElement>) => void` | — | Обработчик клика |
| `children` | `ReactNode?` | — | Содержимое (текст или иконка) |
| *(остальные)* | из `ButtonHTMLAttributes` | — | Любые прочие HTML-атрибуты кнопки, включая `aria-label`, `data-bs-toggle`, `data-bs-target` |

Пропов `id`, `buttonStyle`, `buttonSize` в API **нет** (удалены как неиспользуемые).

### Базовый класс `btn`

Базовый класс `btn` добавляется компонентом автоматически и **не передаётся в `className`**: вызывающий код описывает только оформление/размер (`className="btn-primary btn-sm"`), итог — `btn btn-primary btn-sm`.

### Иконки и доступность

Иконочные кнопки строятся штатными средствами Bootstrap 5: иконка передаётся через children как элемент material-иконки:

```tsx
<Button className="btn-outline-dark" data-bs-toggle="modal" data-bs-target="#modal-set-pin">
  <i className="material-icons">lock</i>
</Button>
```

Классы Bootstrap 6 вида `.btn-icon` не применяются — их нет в установленной версии проекта (5.3.9).

**Требование доступности:** icon-only кнопка (без текстовой метки) обязана иметь `aria-label`. Обязательности проверки внутри компонента нет (ни обязательного пропа, ни предупреждения) — требование действует на уровне вызывающего кода и этой документации; `aria-*` передаются через spread.

### Поддержка ref / фокуса

Компонент поддерживает `ref` на `HTMLButtonElement`: потребителям нужен доступ к DOM-узлу (например, `submitBtnRef.current.focus()` при открытии формы в `FormModal`). Управление фокусом остаётся функциональностью Button.

## Справочник вариантов кнопки

Все значения задаются только классами Bootstrap через `className` (сопоставление: имя варианта → CSS-класс; список восстановлен из удалённого `ButtonStyles.tsx`):

| Вариант | Класс |
|---|---|
| `primary` | `btn-primary` |
| `secondary` | `btn-secondary` |
| `success` | `btn-success` |
| `danger` | `btn-danger` |
| `warning` | `btn-warning` |
| `info` | `btn-info` |
| `light` | `btn-light` |
| `dark` | `btn-dark` |
| `link` | `btn-link` |
| `outline-primary` | `btn-outline-primary` |
| `outline-secondary` | `btn-outline-secondary` |
| `outline-success` | `btn-outline-success` |
| `outline-danger` | `btn-outline-danger` |
| `outline-warning` | `btn-outline-warning` |
| `outline-info` | `btn-outline-info` |
| `outline-light` | `btn-outline-light` |
| `outline-dark` | `btn-outline-dark` |

Размер: обычный (без класса), малый — `btn-sm`, большой — `btn-lg`.

## Родственные компоненты и места использования

### `ModalButtonClose` — кнопка отмены в футере модалки

Не использует сам компонент `Button`, а переиспользует только его экспорт `getClassName`:

```tsx
<button className={getClassName(className)} type={type} data-bs-dismiss="modal" {...restProps}>
  {children}
</button>
```

Логика та же (базовый `btn` + слитый `className`), но жёстко добавлены `data-bs-dismiss="modal"` и `type` (по умолчанию `'button'`). Применяется в [`FormModal`](../../src/renderer/components/modals/FormModal.tsx) (кнопка «Cancel») и [`MessageBox`](../../src/renderer/components/modals/MessageBox.tsx) (кнопка «OK»). Функционально компонент не менялся при унификации Button — правки были только технические.

### Кнопки-триггеры модалок (`PinCodePanel`)

`ModalToggleButton` удалён; триггеры передают bootstrap-атрибуты напрямую через spread:

```tsx
<Button className="btn-outline-dark" data-bs-toggle="modal" data-bs-target="#modal-set-pin">Set PIN</Button>
<Button className="btn-danger" data-bs-toggle="modal" data-bs-target="#modal-delete-pin">Delete PIN</Button>
```

Модалка должна существовать в DOM до клика.

### Кнопки в `FormModal` и legacy-модалке `components/Modal/Modal.tsx`

Кнопки футера с текстовой меткой (отправка/отмена) — элемент бизнес-логики, рендерятся через `Button`:

```tsx
<Button ref={submitBtnRef} type="submit" className={submitButtonStyle} disabled={disabled}>{submitCaption}</Button>
<ModalButtonClose className='btn-secondary' data-bs-dismiss="modal">{cancelCaption}</ModalButtonClose>
```

В [`components/Modal/Modal.tsx`](../../src/renderer/components/Modal/Modal.tsx) (старая модалка) кнопки Cancel/OK также переведены на `Button` с сохранением атрибутов (`data-bs-dismiss`, `type="submit"`, `disabled`). Крестик закрытия `.btn-close` в шапке — не трогается: он часть вёрстки другого компонента (исключение).

### Примеры использования в проекте

- [`components/modals/FormModal.tsx`](../../src/renderer/components/modals/FormModal.tsx) — submit-кнопка формы + ref/фокус;
- [`components/modals/DeletePinModal.tsx`](../../src/renderer/components/modals/DeletePinModal.tsx) — задаёт `btn-danger` для кнопки удаления;
- [`components/panels/PinCodePanel.tsx`](../../src/renderer/components/panels/PinCodePanel.tsx) — кнопки-триггеры модалок;
- [`components/Modal/Modal.tsx`](../../src/renderer/components/Modal/Modal.tsx), [`MessageBox.tsx`](../../src/renderer/components/modals/MessageBox.tsx) — кнопки футера в модалках;
- `components/Button.spec.tsx` — unit-тесты (рендер, слияние `className`, дефолт `type`, `disabled`, `onClick`, ref/фокус, иконка и произвольные атрибуты).

## Что осталось вне задачи Button

Согласно «Границам задачи» ([`doc/planes/done/improve-buttons.md`](../planes/done/improve-buttons.md)):

- [`components/LockButton.tsx`](../../src/renderer/components/LockButton.tsx), [`main-panel.tsx`](../../src/renderer/components/main-panel.tsx), [`back-panel.jsx`](../../src/renderer/components/back-panel.jsx) — кнопки панелей остаются частью вёрстки (исключение); перевод на `Button` — отдельная задача;
- [`components/screens/SettingsScreen.tsx`](../../src/renderer/components/screens/SettingsScreen.tsx) — Export / Import / Wipe помечены как временные плейсхолдеры, не переведены на `Button`.

## Сводка рекомендуемых практик

- Использовать `Button` для всех интерактивных кнопок приложения; параллельные реализации не допускаются.
- Оформление и размер задавать Bootstrap-классами через `className`; не добавлять inline-стили — оформление живёт в Bootstrap CSS.
- Не передавать базовый класс `btn` вручную — компонент добавляет его сам.
- Для icon-only кнопок всегда указывать `aria-label`.
- Для открытия модалки передавать `data-bs-toggle="modal"` + `data-bs-target="#id"` через spread; модалка должна существовать в DOM до клика.
- Кнопки, являющиеся частью вёрстки (крестик `.btn-close`, элементы панелей), реализуются просто HTML без компонента `Button`.
