/**
 * Тестовый двойник `bootstrap.Modal` для спецификаций подкаталога (U8).
 *
 * В jsdom CSS-переходы не выполняются, поэтому реальные события Bootstrap (`shown`/`hidden`)
 * никогда не приходят и промисы контроллера «висят» (недостаток 13 в плане). Двойник имитирует
 * семантику BS 5.3 без переходов: события диспатчатся синхронно, `defaultPrevented` на `hide`
 * прерывает закрытие (как в реальном `hide()`). Файл — тестовая утилита, не входит в публичную
 * поверхность компонента и в barrel не экспортируется.
 */
export class FakeBootstrapModal {
  static instances: FakeBootstrapModal[] = [];

  /**
   * Отложенный режим `shown`: в реальном Bootstrap между `show.bs.modal` и `shown.bs.modal`
   * идёт анимация; jsdom её не performs. Флаг позволяет смоделировать окно «открыт, но ещё
   * не shown» (сценарий размонтирования до `shown`, KTD24).
   */
  static deferShown = false;

  private element: HTMLElement;
  /** Сохранённый конфиг — для проверки согласования `attach` (backdrop 'static', keyboard). */
  config: Record<string, unknown>;
  shown = false;
  disposed = false;

  constructor(element: HTMLElement, config: Record<string, unknown>) {
    this.element = element;
    this.config = config;
    FakeBootstrapModal.instances.push(this);
  }

  /** Последний созданный инстанс — convenient-assert для конфигов и dispose. */
  static get last(): FakeBootstrapModal | undefined {
    return FakeBootstrapModal.instances[
      FakeBootstrapModal.instances.length - 1
    ];
  }

  static reset(): void {
    FakeBootstrapModal.instances = [];
    FakeBootstrapModal.deferShown = false;
  }

  show(): void {
    const showEvent = new CustomEvent('show.bs.modal', {
      bubbles: true,
      cancelable: true,
    });
    this.element.dispatchEvent(showEvent);
    if (showEvent.defaultPrevented) {
      return; // показ отменён бизнес-кодом — как в реальном BS
    }
    if (FakeBootstrapModal.deferShown) {
      this.shown = false; // «открыт, но show ещё не завершился» — shown ждёт flushShown()
      return;
    }
    this.flushShown();
  }

  /** Диспатчит `shown.bs.modal` — используется в отложенном режиме. */
  flushShown(): void {
    if (this.shown || this.disposed) {
      return;
    }
    this.shown = true;
    this.element.dispatchEvent(
      new CustomEvent('shown.bs.modal', { bubbles: true }),
    );
  }

  hide(): void {
    if (!this.shown) {
      return;
    }
    const hideEvent = new CustomEvent('hide.bs.modal', {
      bubbles: true,
      cancelable: true,
    });
    this.element.dispatchEvent(hideEvent);
    if (hideEvent.defaultPrevented) {
      return; // вето через preventDefault() отклоняет закрытие
    }
    this.shown = false;
    this.element.dispatchEvent(
      new CustomEvent('hidden.bs.modal', { bubbles: true }),
    );
  }

  dispose(): void {
    this.disposed = true;
    this.shown = false;
  }
}
