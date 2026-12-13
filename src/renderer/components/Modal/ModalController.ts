/**
 * Контроллер диалога — ядро без React (U3; KTD5/KTD9/KTD12).
 *
 * Отвечает за: жизненный цикл Bootstrap-инстанса (создаётся/уничтожается только через
 * `attach()`/`detach()`, KTD17); подписки на пять событий, навешанные один раз на элемент
 * с latest-ref-коллбэками (KTD5); ожидающие промисы (`pendingShown`/`pendingClosed`) и
 * маркер «открыт» (KTD23/Q18); политику единственного открытого диалога без очереди
 * (KTD23/Q14). Конструктор чист — побочных эффектов не имеет (KTD9).
 *
 * Файл намеренно без React-импортов: связка с React живёт в `Modal.tsx`/`hooks.ts`.
 * Общие контракты (`ModalResult`, `ModalConfig`, `ModalHideEvent`, `ModalHandlers`) — в `types.ts`;
 * здесь остаются только производные от класса типы и внутренняя механика.
 */

import { Modal as BootstrapModal } from 'bootstrap';
import { entries, type RegistryDialog } from './registry';
import type { ModalConfig, ModalHandlers, ModalHideEvent, ModalResult } from './types';

/**
 * Ровно три метода — публичная поверхность вызова диалога (R8, KTD3): `show` резолвится
 * на `shown`, `prompt` — на `hidden`; `close(result?)` — лишь попытка закрытия: не ждёт его
 * завершения и не даёт обратной связи о нём, наблюдение за закрытием — через подписку на
 * `onHidden` или промис `prompt()`. Отдельного `hide()` нет: закрытие — это `close()`.
 *
 * Оставлен в файле контроллера, а не в `types.ts`: это `Pick` по членам класса, вынос создал бы
 * циклическую зависимость типов. Отдельно экспортируемого именованного типа ошибки нет —
 * форму сбоя сужает приватный алиас `CloseFailure` (ревью 2026-12-13, замечание 5).
 */
export type ModalApi<D = unknown, R = unknown> = Pick<ModalController<D, R>, 'show' | 'prompt' | 'close'>;

/** Форма ошибки результата `close(result?)` — сужение варианта `'error'` из `ModalResult<R>` (Q3/R8). */
type CloseFailure<R> = Extract<ModalResult<R>, { ok: false; reason: 'error' }>;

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
const normalizeCloseResult = <R>(result?: R | CloseFailure<R>): ModalResult<R> => {
  if (result === undefined) {
    return { ok: false, reason: 'dismiss' };
  }
  // Runtime-проверка формы ошибки: значение с `ok: false` — ошибка и проходит как есть.
  // Generic `R` теоретически тоже может содержать поле `ok`, поэтому различие делаем
  // только по значению флага, а не по структуре типа (Q2/Q3).
  if (typeof result === 'object' && result !== null && (result as CloseFailure<R>).ok === false) {
    return result as CloseFailure<R>; // совместимо с веткой ошибки `ModalResult<R>`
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
  /**
   * Событие `shown` наступило. Только с этого момента Bootstrap позволяет `hide()`: во время
   * анимации открытия он — no-op (`_isTransitioning`), и записывать ради такого вызова
   * `close()` результат означало бы утечку (ревью 2026-12-13, замечание 2). Снимается на `hidden`.
   */
  private shown = false;
  /**
   * Промис текущего вызова — источник истины о состоянии in-flight (KTD23): повторный вызов
   * возвращает тот же промис; `null` — вызова нет. Все переходы состояния обнуляют его вместе
   * с маркерами ожидания, поэтому производный от него флаг эквивалентен прежнему полю.
   */
  private activeCall: Promise<unknown> | null = null;

  /**
   * In-flight: от вызова `show()`/`prompt()` до события `hidden` — окно повторных вызовов (KTD23).
   * Производный маркер (ревью 2026-12-13, замечание 8): отдельное поле не нужно. Обратный вывод
   * (`activeCall` из `pendingShown`/`pendingClosed`) неэквивалентен: после события `shown` вызов
   * `prompt()` ещё в полёте до `hidden`, а `pendingShown` уже обнулён.
   */
  private get inFlight(): boolean {
    return this.activeCall !== null;
  }

  /** Ожидание события `shown`: резолвится в `show()`. */
  private pendingShown: Deferred<void> | null = null;
  /** Ожидание события `hidden`: создаётся только вызовом `prompt()`. */
  private pendingClosed: Deferred<ModalResult<R>> | null = null;
  /**
   * Бизнес-результат из `close(result?)`: уходит в промис `prompt()` на `hidden`, только если
   * закрытие реально состоялось — вето `onHide` откатывает его, а вызов до события `shown`
   * ничего не записывает (ревью 2026-12-13, замечание 2).
   */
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
    this.shown = true; // диалог полностью открыт: с этого момента hide() разрешён (замечание 2)
    this.pendingShown?.resolve(undefined);
    this.pendingShown = null;
    this.handlers.onShown?.(event);
  };

  private handleHide = (event: CustomEvent): void => {
    const reason: ModalHideEvent['reason'] = this.programmaticClose ? 'programmatic' : 'dismiss';
    // R3/KTD8: статическая отменяемость проверяется по фактически действующему конфигу
    // (`pendingConfig ?? config` — самый актуальный; пока диалог открыт, новый конфиг живёт
    // в `pendingConfig`, KTD18/Q5), и только к пользовательским попыткам. Флага `canClose`
    // контроллер не хранит (ревью 2026-12-13, замечание 13): `Modal` выводит конфиг из пропа,
    // а обработчику достаточно `keyboard: false`. Программный `close()` статикой не блокируется —
    // его отклоняет лишь динамическое вето `onHide` (Q13 решён).
    const effective = this.pendingConfig ?? this.config;
    if (effective && !effective.keyboard && reason === 'dismiss') {
      event.preventDefault();
    }
    this.handlers.onHide?.({ reason, preventDefault: () => event.preventDefault() });
    // Ревью 2026-12-13 (замечание 2): если закрытие отклонено — вето `onHide` или внешним
    // слушателем на `hide.bs.modal` — оно не состоялось: откатываем результат из `close()`,
    // чтобы устаревшие данные не утекли в следующее фактическое `hidden`.
    if (reason === 'programmatic' && event.defaultPrevented) {
      this.pendingResult = null;
    }
  };

  private handleHidden = (event: CustomEvent): void => {
    this.open = false; // KTD23/Q18: слот освобождён.
    this.shown = false;
    this.activeCall = null; // in-flight снят тем же переходом (getter выше)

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
   * Попытка закрытия — fire-and-forget (R8/KTD3): не ждёт завершения и не даёт обратной связи
   * о нём; наблюдение за закрытием — через подписку на `onHidden` или промис `prompt()`.
   * Аргумент `result` (данные успеха, форма ошибки или ничего → `{ ok: false; reason: 'dismiss' }`,
   * Q2/Q3) доходит до ожидающего `prompt()`, только если закрытие реально состоялось: вето
   * `onHide` откатывает его, а вызов до события `shown` игнорируется — во время анимации открытия
   * Bootstrap сам сделал бы `hide()` no-op (ревью 2026-12-13, замечание 2). Статическая отменяемость
   * (конфиг с `keyboard: false`, выводится из `canClose={false}`) программное закрытие не блокирует;
   * динамическое вето `onHide` отклоняет любое закрытие (Q13).
   */
  close(result?: R | CloseFailure<R>): void {
    if (!this.instance || !this.open || !this.shown) {
      return; // диалог не открыт либо shown ещё не пришёл — закрывать пока нечем
    }

    this.pendingResult = normalizeCloseResult<R>(result);

    // KTD16/Q13: программное закрытие проходит через тот же путь `hide.bs.modal`; при отклонении
    // вето диалог остаётся открытым, а pendingResult откатывается в handleHide.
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
      // Касты к `EventListener`: обработчики типизированы конкретным `CustomEvent`, тогда как
      // DOM-подпись ожидает `Event`. Проектный tсconfig без `strict` принимает это бивариантно,
      // но IDE с stricter-настройками показывает TS2769 — касты делают запись корректной при
      // любой конфигурации (ревью 2026-12-13, замечание 6).
      element.addEventListener('show.bs.modal', this.handleShow as EventListener);
      element.addEventListener('shown.bs.modal', this.handleShown as EventListener);
      element.addEventListener('hide.bs.modal', this.handleHide as EventListener);
      element.addEventListener('hidden.bs.modal', this.handleHidden as EventListener);
      element.addEventListener('hidePrevented.bs.modal', this.handleHidePrevented as EventListener);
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
      // Касты зеркалят `attach()` (там — объяснение; ревью 2026-12-13, замечание 6).
      element.removeEventListener('show.bs.modal', this.handleShow as EventListener);
      element.removeEventListener('shown.bs.modal', this.handleShown as EventListener);
      element.removeEventListener('hide.bs.modal', this.handleHide as EventListener);
      element.removeEventListener('hidden.bs.modal', this.handleHidden as EventListener);
      element.removeEventListener('hidePrevented.bs.modal', this.handleHidePrevented as EventListener);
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
    this.shown = false;
    this.activeCall = null; // in-flight снят тем же переходом (getter выше)
    this.pendingResult = null;
    this.showCancelled = false;
    this.programmaticClose = false;
    this.config = null;
    this.pendingConfig = null;
    this.element = null;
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
    this.activeCall = null; // in-flight снят тем же переходом (getter выше)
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