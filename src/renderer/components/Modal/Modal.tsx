import { Children, isValidElement, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { HTMLAttributes, ReactNode } from 'react';
import { createPortal, flushSync } from 'react-dom';
import classNames from 'classnames';
import { ModalController } from './ModalController';
import type { ModalHideEvent } from './types';
import { register } from './registry';
import { ModalContext } from './ModalContext';
import { ModalHeader } from './ModalHeader';
import { ModalBody } from './ModalBody';
import { ModalFooter } from './ModalFooter';

/**
 * Проверка наличия `Modal.Header` среди children (R18/KTD25): если шапки нет вообще,
 * на корневом `.modal` не проставляется `aria-labelledby`. `Children.toArray` разворачивает
 * массивы и фрагменты и отбрасывает `null`/`false`, поэтому условный рендер вида
 * `{cond && <Modal.Header />}` покрыт; компоненты, вложенные внутрь кастомных обёрток, —
 * не обнаруживаются (ограничение базового компонента).
 */
const hasHeaderSection = (children: ReactNode): boolean => {
  let found = false;
  Children.toArray(children).forEach((node) => {
    if (isValidElement(node) && node.type === ModalHeader) {
      found = true;
    }
  });
  return found;
};

/**
 * Публичные пропы базовой `<Modal>`.
 *
 * React-тип пропов живёт в файле компонента (ревью 2026-12-13, замечание 4); общие контракты
 * без React — в `types.ts`. Собственная публичная поверхность минимальна (R3/R10): id диалога,
 * статическая отменяемость `canClose` и ровно четыре зеркала событий Bootstrap, именуемых
 * строго `onX`. Всё остальное приходит rest-спредом на корневой `.modal` (KTD25/R18) — включая
 * aria-атрибуты доступности. Контролируемого режима (`isOpen`) нет: открытие/закрытие выполняется
 * только программно через хук `useModalDialog(id)` (R19).
 */
export interface ModalProps extends HTMLAttributes<HTMLDivElement> {
  /**
   * Id диалога: ключ реестра контроллеров и DOM-id корневого `.modal` (R8, KTD10).
   * Формат — голый id без решётки; как CSS-селектор не используется.
   */
  id: string;

  /**
   * Статическая отменяемость, значение по умолчанию `true` (R3, Q5 решён): при `false`
   * блокируются все пользовательские попытки закрытия (Esc, backdrop, крестик), а экземпляр
   * Bootstrap создаётся с конфигом `{ backdrop: 'static', keyboard: false }`. Программный
   * `close(result?)` этим пропом не блокируется; отклонить его может только динамическое
   * вето через `onHide` (KTD16, Q13 решён). Контроллеру сам флаг не передаётся — ему
   * достаточно вычисленного конфига (ревью 2026-12-13, замечание 13).
   */
  canClose?: boolean;

  /** Зеркала событий Bootstrap (R10/KTD5); актуальные значения подставляются контроллеру на каждом рендере. */
  onShow?: (event: CustomEvent) => void;
  onShown?: (event: CustomEvent) => void;
  /**
   * Событие закрытия — собственный объект `{ reason: 'dismiss' | 'programmatic', preventDefault() }`,
   * а не нативное DOM-событие Bootstrap (KTD16): синхронный `preventDefault()` отклоняет
   * любое закрытие, включая программное.
   */
  onHide?: (event: ModalHideEvent) => void;
  onHidden?: (event: CustomEvent) => void;
}

const ModalRoot = ({ id, className, canClose = true, onShow, onShown, onHide, onHidden, children, ...rest }: ModalProps) => {
  // Контроллер создаётся при первом рендере: конструктор без побочных эффектов, поэтому
  // лишняя копия при двойном рендере StrictMode просто отбрасывается (KTD9).
  const controllerRef = useRef<ModalController | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = new ModalController();
  }
  const controller = controllerRef.current;

  const elementRef = useRef<HTMLDivElement | null>(null);
  // Один id на экземпляр компонента: ставится и на `.modal-title`, и в `aria-labelledby` корня (R18/KTD15).
  const titleId = useId();

  // Данные в диалог идут параметром вызова через React state (KTD2/R9): содержимое получает их
  // из контекста; коммит ждётся синхронно до показа, иначе первый кадр отрисуется со старыми данными.
  const [data, setData] = useState<unknown>(undefined);

  // Запрос коммита данных контроллером перед показом: flushSync гарантирует, что к моменту вызова
  // Bootstrap.show() React уже зафиксировал состояние. Вызовы `show`/`prompt` приходят из обработчиков
  // событий и async-кода, вне рендера, поэтому синхронный коммит здесь безопасен.
  useEffect(() => {
    const requestCommit = (nextData?: unknown): void => {
      flushSync(() => setData(nextData));
    };
    controller.setCommitRequester(requestCommit);
    return () => controller.setCommitRequester(null); // размонтирование: запросчик больше не нужен (KTD12)
  }, [controller]);

  // Ленивое монтирование содержимого между `show` и `hidden` (KTD7, недостаток 6): размонтирование
  // на `hidden`, а не на `hide`, — иначе пропадёт анимация закрытия; побочно даёт естественный сброс
  // неуправляемых полей между показами и ленивый рендер тяжёлых диалогов.
  const [contentVisible, setContentVisible] = useState(false);

  // Конфиг выводится из `canClose` (R3/KTD17); контроллеру флаг не передаётся — он хранит только
  // вычисленные значения и читает отменяемость из действующего конфига (ревью 2026-12-13, замечание 13).
  // Зависимости эффектов — примитивы, не объект конфига (KTD17).
  const backdrop = canClose ? true : 'static';
  const keyboard = canClose;
  const focus = true; // поведение фокуса от `canClose` не зависит — сохраняется дефолт Bootstrap.

  // Фокус при программном вызове (недостаток 7): FocusTrap Bootstrap только удерживает фокус внутри
  // диалога и НЕ возвращает его триггеру (восстановление делает лишь data-api). Поэтому
  // запоминаем `document.activeElement` до активации ловушки — событие `show.bs.modal`
  // синхронно срабатывает ещё до перемещения фокуса, — и восстанавливаем на `hidden`.
  const lastFocusedRef = useRef<HTMLElement | null>(null);

  // Обработчики контроллера обновляются на каждом рендере свежими замыканиями (latest-ref, KTD5):
  // подписки живут внутри контроллера и не пересоздаются. Присваивание простого объекта во время
  // рендера безопасно: это не React state, а DOM-события способны сработать только между рендерами.
  // Обёртки — только там, где есть React-логика (ревью 2026-12-13, замечание 12): пропы-прокси
  // `onShown`/`onHide` передаются в `setHandlers()` напрямую, внутренние обработчики контроллера
  // вызывают коллбэки через `?.`. Содержимое держится до `hidden` — анимация закрытия не ломается
  // (KTD7), поэтому в `onHide` React-логи нет.
  const handleShow = (event: CustomEvent): void => {
    onShow?.(event);
    if (!event.defaultPrevented) {
      lastFocusedRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setContentVisible(true); // содержимое монтируется на `show`, до окончания анимации
    }
  };
  const handleHidden = (event: CustomEvent): void => {
    onHidden?.(event);
    setContentVisible(false);

    // Восстановление фокуса передатчика (недостаток 7). Ловушка Bootstrap фокус не возвращает,
    // поэтому — best effort на сохранённый элемент; если он уже вне DOM (триггер размонтирован),
    // опустить. Событие `hidden` синхронно после `dispose()`/размонтирования диалога не приходит.
    const target = lastFocusedRef.current;
    lastFocusedRef.current = null;
    if (target && target.isConnected) {
      target.focus();
    }
  };
  controller.setHandlers({ onShow: handleShow, onShown, onHide, onHidden: handleHidden });

  // Эффект A — подключение экземпляра Bootstrap и конфига (KTD17/KTD18). Cleanup намеренно нет
  // (ревью 2026-12-13, замечание 14): `attach()` идемпотентен и работает как согласование — при
  // том же конфиге ничего не делает; при смене `canClose` во время показа новый конфиг запоминается
  // (`pendingConfig`) и вводится после `hidden`, уничтожив старый инстанс только в этот момент
  // (KTD18). Единственное полное отключение контроллера — cleanup эффекта B.
  useEffect(() => {
    const element = elementRef.current;
    if (!element) {
      return;
    }
    controller.attach(element, { backdrop, focus, keyboard });
  }, [controller, backdrop, focus, keyboard]);

  // Эффект B — регистрация в реестре; cleanup отсоединяет контроллер и разрегистрирует запись
  // (KTD10/KTD18/KTD24): снимает listeners, уничтожает экземпляр без мягкой анимации, восстанавливает
  // стили body, завершает ожидающие промисы. Это единственное место `detach()` (ревью 2026-12-13, замечание 14).
  useEffect(() => {
    const unregister = register(id, controller);
    return () => {
      controller.detach();
      unregister();
    };
  }, [controller, id]);

  // Значение контекста для секций и содержимого; проходит через портал, поэтому дети получают его
  // с первого кадра, не дожидаясь эффектов (KTD19).
  const contextValue = useMemo(() => ({ id, titleId, canClose, data }), [id, titleId, canClose, data]);

  // Корневой элемент статичен (KTD6, недостаток 4): React не перезаписывает `class`/`style`/`aria-*`,
  // которые правит Bootstrap. Портал в `document.body` снимает зависимость от предков с
  // `transform`/`overflow` (KTD6, недостаток 5). Рендер через createPortal.
  return createPortal(
    <ModalContext.Provider value={contextValue}>
      <div
        ref={elementRef}
        className="modal fade"
        id={id}
        tabIndex={-1}
        {...rest}
        // Собственный `aria-labelledby` — ПОСЛЕ rest-спада: сгенерированный id всегда выигрывает
        // у случайно переданного извне (KTD25); role="dialog"/aria-modal вручную не проставляются —
        // их добавляет сам Bootstrap (R18).
        aria-labelledby={hasHeaderSection(children) ? titleId : undefined}
      >
        {/* Все классы компонента идут только в `.modal-dialog`: обязательный базовый класс всегда
            добавляется самой `Modal`, пользовательские сливаются через classnames (R17/KTD20). */}
        <div className={classNames('modal-dialog', className)}>
          <div className="modal-content">
            {contentVisible && children}
          </div>
        </div>
      </div>
    </ModalContext.Provider>,
    document.body,
  );
};

/** Сборка модальности присоединением секций; свойства статичны на уровне модуля (KTD15). */
export const Modal = Object.assign(ModalRoot, {
  Header: ModalHeader,
  Body: ModalBody,
  Footer: ModalFooter,
});