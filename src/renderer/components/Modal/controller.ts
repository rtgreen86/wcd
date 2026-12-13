/**
 * Контроллер диалога — ядро без React (U3; KTD5/KTD9/KTD12).
 *
 * Отвечает за: жизненный цикл Bootstrap-инстанса (создаётся/уничтожается только через
 * `attach()`/`detach()`, KTD17); подписки на пять событий, навешанные один раз на элемент
 * с latest-ref-коллбэками (KTD5); ожидающие промисы (`pendingShown`/`pendingClosed`) и
 * маркер «открыт» (KTD23/Q18); политику единственного открытого диалога без очереди
 * (KTD23/Q14). Конструктор чист — побочных эффектов не имеет (KTD9).
 *
 * Файл намеренно без React-импортов: связка с React живёт в `Modal.tsx`/`useModalDialog.ts`.
 */

import { Modal as BootstrapModal } from 'bootstrap';
import { entries, type RegistryDialog } from './registry';

// ── Типы контракта императивного вызова (без React; R8, KTD2–KTD4) ───────────

/** Форма сбоя отправки в результате `prompt()` (Q3/R8): сбой — значение результата, а не исключение. */
export type ModalError = { ok: false; reason: 'error'; error?: Error };

/** Четырёхвариантный результат `prompt()` (R8): успех / отмена / сбой / размонтирование. */
export type ModalResult<R> =
  | { ok: true; data: R }
  | { ok: false; reason: 'dismiss' | 'unmount' }
  | ModalError;

/**
 * Конфиг Bootstrap-инстанса (KTD17). Выводится внутри `Modal` из пропа `canClose`
 * (`false` → `backdrop: 'static'`, `keyboard: false`); отдельных пропов `backdrop`/`keyboard` нет.
 */
export interface ModalConfig {
  backdrop: boolean | 'static';
  focus: boolean;
  keyboard: boolean;
}

/**
 * Собственный объект события `onHide` (KTD16/R10) — не нативное DOM-событие.
 * Синхронный `preventDefault()` отклоняет закрытие; вето действует на **все** закрытия,
 * включая программное `close(result?)` (Q13 решён).
 */
export interface ModalHideEvent {
  /** Инициатор закрытия: пользователь (`dismiss`) либо программный вызов `close()` (`programmatic`). */
  reason: 'dismiss' | 'programmatic';
  preventDefault(): void;
}

/**
 * Коллбэки контроллера — зеркала событий Bootstrap, именуются строго `onX` (R10).
 * Актуальные значения подставляются извне через `setHandlers`, поэтому подписки
 * не пересоздаются (KTD5, latest-ref). Проп `hidePrevented` наружу не создан — ровно
 * четыре канала подписок по R10 (Q10 решён).
 */
export interface ModalHandlers {
  onShow?: (event: CustomEvent) => void;
  onShown?: (event: CustomEvent) => void;
  onHide?: (event: ModalHideEvent) => void;
  onHidden?: (event: CustomEvent) => void;
}

/**
 * Ровно три метода — публичная поверхность вызова диалога (R8, KTD3): `show` резолвится
 * на `shown`, `prompt` — на `hidden`; `close(result?)` только стартует закрытие и не ждёт
 * его завершения. Отдельного `hide()` нет: закрытие — это `close()`.
 */
export type ModalApi<D = unknown, R = unknown> = Pick<ModalController<D, R>, 'show' | 'prompt' | 'close'>;

// ── Внутренние хелперы ───────────────────────────────────────────────────────

interface Deferred<T> {
  promise: Promise<T>;
  resolve(value: T): void;
  reject(reason: unknown): void;
}

const deferred = <T,>(): Deferred<T> => {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

const configsEqual = (a: ModalConfig | null, b: ModalConfig): boolean =>
  !!a && a.backdrop === b.backdrop && a.focus === b.focus && a.keyboard === b.keyboard;

/**
 * Нормализация аргумента `close(result?)` (Q2/Q3): без параметров — `{ ok: false, reason: 'dismiss' }`;
 * форма ошибки (`{ ok: false, ... }`) проходит как есть; иначе результат оборачивается в успех.
 */
const normalizeCloseResult = <R>(result?: R | ModalError): ModalResult<R> => {
  if (result === undefined) {
    return { ok: false, reason: 'dismiss' };
  }
  // Runtime-проверка формы ошибки: значение с `ok: false` — ошибка и проходит как есть.
  // Generic `R` теоретически тоже может содержать поле `ok`, поэтому различие делаем
  // только по значению флага, а не по структуре типа (Q2/Q3).
  if (typeof result === 'object' && result !== null && (result as ModalError).ok === false) {
    return result as ModalError; // совместимо с веткой ошибки `ModalResult<R>`
  }
  return { ok: true, data: result as R };
};

// ── Контроллер ───────────────────────────────────────────────────────────────

export class ModalController<D = unknown, R = unknown> implements RegistryDialog {
  // Состояние подключения
  private element: HTMLElement | null = null;
  private instance: BootstrapModal | null = null;
  /** Конфиг, реально применённый к инстансу (KTD17). */
  private config: ModalConfig | null = null;
  /** Конфиг, принятый при открытом диалоге — применяется после `hidden` (KTD18/Q5). */
  private pendingConfig: ModalConfig | null = null;
  /** Флаг «слушатели навешены»: за один цикл подключения добавляются один раз (KTD5/KTD18). */
  private listening = false;

  /** Значение `canClose`, читаемое обработчиками из поля; runtime-проверка только для пользовательских попыток (R3/KTD8). */
  private canClose = true;

  /** Последние коллбэки (KTD5): обновляются через `setHandlers`, подписки не пересоздаются. */
  private handlers: ModalHandlers = {};

  /**
   * Запрос коммита данных в React-state перед показом (KTD2 «Поток данных»): `Modal`
   * устанавливает функцию, которая синхронно записывает данные через `flushSync`, чтобы
   * первый кадр отрисуется уже с ними. Не задан — показ без ожидания коммита.
   */
  private commitRequester: ((data?: D) => void) | null = null;

  /** Маркер «открыт»: ставится событием `show`, снимается событием `hidden` (KTD23/Q18). */
  private open = false;
  /** In-flight: от вызова `show()`/`prompt()` до события `hidden` — окно повторных вызовов (KTD23). */
  private inFlight = false;
  /** Промис текущего вызова: повторный in-flight вызов возвращает тот же промис (KTD23). */
  private activeCall: Promise<unknown> | null = null;

  /** Ожидание события `shown`: резолвится в `show()`. */
  private pendingShown: Deferred<void> | null = null;
  /** Ожидание события `hidden`: создаётся только вызовом `prompt()`. */
  private pendingClosed: Deferred<ModalResult<R>> | null = null;
  /** Результат, переданный в `close(result?)`, — уходит в промис `prompt()` на `hidden` (KTD2). */
  private pendingResult: ModalResult<R> | null = null;

  /** Флаг программного закрытия: различает инициатора события `hide.bs.modal` (KTD16). */
  private programmaticClose = false;
  /** Показ отменён через `preventDefault()` в `onShow`: слот не занят, вызов реджектится. */
  private showCancelled = false;

  // ── Подписки на пять событий Bootstrap (KTD5/KTD16) ────────────────────────
  // Стрелочные свойства — стабильные ссылки для add/removeEventListener. События приходят
  // на тот же элемент и не зависят от пересоздания инстанса, поэтому слушатели переживают
  // `detach`/`attach` без утечек (KTD18).

  private handleShow = (event: CustomEvent): void => {
    this.handlers.onShow?.(event);
    if (event.defaultPrevented) {
      // Показ отменён бизнес-кодом — диалог не откроется, слот не занимаем.
      this.showCancelled = true;
      return;
    }
    this.open = true; // KTD23/Q18: слот занят с события `show`.
  };

  private handleShown = (event: CustomEvent): void => {
    this.pendingShown?.resolve(undefined);
    this.pendingShown = null;
    this.handlers.onShown?.(event);
  };

  private handleHide = (event: CustomEvent): void => {
    const reason: ModalHideEvent['reason'] = this.programmaticClose ? 'programmatic' : 'dismiss';
    // R3/KTD8: runtime-проверка `canClose` применяется только к пользовательским попыткам;
    // программный `close()` статическим `canClose` не блокируется — его отклоняет лишь
    // динамическое вето `onHide` (Q13 решён).
    if (!this.canClose && reason === 'dismiss') {
      event.preventDefault();
    }
    this.handlers.onHide?.({ reason, preventDefault: () => event.preventDefault() });
  };

  private handleHidden = (event: CustomEvent): void => {
    this.open = false; // KTD23/Q18: слот освобождён.
    this.inFlight = false;
    this.activeCall = null;

    const result: ModalResult<R> = this.pendingResult ?? { ok: false, reason: 'dismiss' };
    this.pendingResult = null;
    this.pendingClosed?.resolve(result);
    this.pendingClosed = null;

    this.handlers.onHidden?.(event);

    // KTD18: конфиг, принятый во время показа, применяется только после `hidden` —
    // до этого момента пересоздавать инстанс нельзя.
    this.applyPendingConfig();
  };

  /** Подписка на `hidePrevented.bs.modal` оставлена по KTD5; публичного канала нет (R10). */
  private handleHidePrevented = (): void => {};

  // ── Публичный API вызова (ModalApi; R8) ────────────────────────────────────

  /** Показывает диалог; промис резолвится на событии `shown` (R8). Повторный in-flight вызов — тот же промис, данные игнорируются (KTD23). */
  show(data?: D): Promise<void> {
    if (this.inFlight) {
      return this.activeCall as Promise<void>; // KTD23 правило 1: новая точка ожидания не создаётся.
    }
    const waiter = deferred<void>();
    try {
      this.assertSlotFree();
      this.pendingShown = waiter;
      this.inFlight = true;
      this.activeCall = waiter.promise;

      // KTD2: данные фиксируются в React-state до показа (коммит ждёт `flushSync` внутри запросчика).
      this.commitRequester?.(data);
      this.requireInstance().show();

      if (this.showCancelled) {
        throw new Error('Show was prevented via preventDefault() in onShow.');
      }
      return waiter.promise;
    } catch (error) {
      this.resetCallState();
      waiter.reject(error); // промис не остаётся висящим и реджектится ровно один раз
      return waiter.promise; // вызывающий код наблюдает отказ через тот же объект
    }
  }

  /** Показывает диалог и ждёт закрытия; промис резолвится на `hidden` результатом (R8/KTD2). */
  prompt(data?: D): Promise<ModalResult<R>> {
    if (this.inFlight) {
      return this.activeCall as Promise<ModalResult<R>>; // KTD23 правило 1.
    }
    const closed = deferred<ModalResult<R>>();
    try {
      this.assertSlotFree();
      this.pendingClosed = closed;
      this.inFlight = true;
      this.activeCall = closed.promise;

      this.commitRequester?.(data);
      this.requireInstance().show();

      if (this.showCancelled) {
        throw new Error('Show was prevented via preventDefault() in onShow.');
      }
      return closed.promise;
    } catch (error) {
      this.resetCallState();
      closed.reject(error); // вызывающий код наблюдает отказ через возвращённый промис
      return closed.promise;
    }
  }

  /**
   * Запускает закрытие и не ждёт его завершения (R8/KTD3). Результат: данные успеха, форма
   * ошибки или ничего (тогда `{ ok: false; reason: 'dismiss' }`, Q2/Q3); при открытии через
   * `prompt()` результат уходит в промис этого вызова. Статическое `canClose` программное
   * закрытие не блокирует; динамическое вето `onHide` отклоняет любое закрытие (Q13).
   */
  close(result?: R | ModalError): void {
    if (!this.instance || !this.open) {
      return; // диалог не открыт — закрывать нечего
    }

    this.pendingResult = normalizeCloseResult<R>(result);

    // KTD16/Q13: программное закрытие проходит через тот же путь `hide.bs.modal`; при отклонении
    // вето диалог остаётся открытым, а ожидающий `prompt()` ждёт фактического `hidden`.
    this.programmaticClose = true;
    try {
      this.instance.hide();
    } finally {
      this.programmaticClose = false;
    }
  }

  /** Маркер «открыт» для реестра и политики единственного диалога (KTD23). */
  isOpen(): boolean {
    return this.open;
  }

  // ── Жизненный цикл инстанса (KTD9/KTD17–KTD18/KTD24) ───────────────────────

  /**
   * Подключает элемент и конфиг. Экземпляр Bootstrap создаётся только здесь (KTD17): нет
   * инстанса — создаём; есть — при смене конфига запоминаем новый и применяем после `hidden`
   * (reconcile, пока диалог открыт), а если диалог закрыт — пересоздаём сразу.
   */
  attach(element: HTMLElement, config: ModalConfig): void {
    this.element = element;

    if (!this.listening) {
      // KTD5/KTD18: слушатели навешиваются один раз и снимаются при `detach()`; они зависят
      // от элемента, а не от инстанса, поэтому пересоздание инстанса их не трогает.
      element.addEventListener('show.bs.modal', this.handleShow);
      element.addEventListener('shown.bs.modal', this.handleShown);
      element.addEventListener('hide.bs.modal', this.handleHide);
      element.addEventListener('hidden.bs.modal', this.handleHidden);
      element.addEventListener('hidePrevented.bs.modal', this.handleHidePrevented);
      this.listening = true;
    }

    if (!this.instance) {
      this.createInstance(config);
      return;
    }

    // Инстанс есть: пока диалог не получил `hidden`, пересоздавать его нельзя (KTD18).
    if (configsEqual(this.config, config) && !this.pendingConfig) {
      return; // конфиг не менялся — делать нечего
    }
    this.pendingConfig = config;
    if (!this.open) {
      this.applyPendingConfig();
    }
  }

  /**
   * Отключает контроллер: снимает слушатели, уничтожает инстанс и завершает промисы (KTD12/KTD24).
   * Мягкое закрытие с анимацией не выполняется — при размонтировании во время показа стили body
   * восстанавливаются вручную. Состояние сбрасывается: контроллер пригоден к повторному `attach`
   * (StrictMode-безопасность, KTD9/KTD18).
   */
  detach(): void {
    const element = this.element;
    if (element && this.listening) {
      element.removeEventListener('show.bs.modal', this.handleShow);
      element.removeEventListener('shown.bs.modal', this.handleShown);
      element.removeEventListener('hide.bs.modal', this.handleHide);
      element.removeEventListener('hidden.bs.modal', this.handleHidden);
      element.removeEventListener('hidePrevented.bs.modal', this.handleHidePrevented);
      this.listening = false;
    }

    if (this.instance) {
      if (this.open) {
        this.restoreBodyStyles(); // KTD24/R13: dispose() во время показа не снимает `modal-open`.
      }
      this.instance.dispose();
      this.instance = null;
    }

    // KTD24: ни один наблюдаемый промис не остаётся висящим — ожидающий `prompt()` резолвится
    // веткой результата `'unmount'`, ожидающий `show()` реджектится исключением.
    const closed = this.pendingClosed;
    const shown = this.pendingShown;
    this.pendingClosed = null;
    this.pendingShown = null;
    closed?.resolve({ ok: false, reason: 'unmount' });
    shown?.reject(new Error('Modal was unmounted before the "shown" event.'));

    // Сброс состояния (KTD18): объект остаётся пригодным к повторному attach.
    this.open = false;
    this.inFlight = false;
    this.activeCall = null;
    this.pendingResult = null;
    this.showCancelled = false;
    this.programmaticClose = false;
    this.config = null;
    this.pendingConfig = null;
    this.element = null;
  }

  /** Устанавливает актуальное `canClose`, читаемое обработчиками из поля (R3/KTD8). */
  setCanClose(canClose: boolean): void {
    this.canClose = canClose;
  }

  /** Обновляет коллбэки без пересоздания подписок (KTD5, latest-ref). */
  setHandlers(handlers: ModalHandlers): void {
    this.handlers = handlers;
  }

  /** Задаёт/снимает функцию коммита данных в React-state перед показом (KTD2). */
  setCommitRequester(requester: ((data?: D) => void) | null): void {
    this.commitRequester = requester;
  }

  // ── Приватные шаги ─────────────────────────────────────────────────────────

  /** Проверяет политику единственного открытого диалога (KTD23/Q14/Q18). */
  private assertSlotFree(): void {
    for (const [, controller] of entries()) {
      if (controller !== this && controller.isOpen()) {
        throw new Error('Another modal dialog is already open; queueing is not supported (KTD23).');
      }
    }
  }

  private requireInstance(): BootstrapModal {
    if (!this.instance) {
      throw new Error('ModalController instance is not attached.');
    }
    return this.instance;
  }

  /** Сбрасывает состояние вызова после ошибки — без «висящих» маркеров и промисов (KTD5). */
  private resetCallState(): void {
    this.pendingShown = null;
    this.pendingClosed = null;
    this.inFlight = false;
    this.activeCall = null;
    this.showCancelled = false;
  }

  private createInstance(config: ModalConfig): void {
    if (!this.element) {
      return;
    }
    this.config = config;
    this.pendingConfig = null;
    this.instance = new BootstrapModal(this.element, config);
  }

  /** Применяет конфиг, принятый во время показа, после события `hidden` (KTD17–KTD18). */
  private applyPendingConfig(): void {
    const next = this.pendingConfig;
    if (!next || !this.element) {
      return;
    }
    this.pendingConfig = null;
    if (configsEqual(this.config, next)) {
      return; // конфиг уже применён или не менялся
    }
    this.instance?.dispose();
    this.config = next;
    this.instance = new BootstrapModal(this.element, next);
  }

  /**
   * Восстановление стилей body после `dispose()` во время показа (KTD24/R13). Bootstrap
   * восстанавливает их через внутренний ScrollBarHelper, сохраняющий исходные значения в
   * data-атрибутах; модуль недоступен из публичного API, поэтому — best effort: снимаем
   * `modal-open` и инлайновые `overflow`/`padding-right` с body.
   */
  private restoreBodyStyles(): void {
    const body = document.body;
    body.classList.remove('modal-open');
    body.style.removeProperty('overflow');
    body.style.removeProperty('padding-right');
  }
}