import { ModalController } from './ModalController';
import type { ModalConfig, ModalHideEvent, ModalResult } from './types';
import { BootstrapModalMock } from './BootstrapModalMock';
import { register } from './registry';

// Анимации Bootstrap в jsdom не выполняются (недостаток 13): реальные `shown`/`hidden`
// никогда не приходят и промисы контроллера висят. Подменяем инстанс синхронным двойником,
// который диспатчит события Bootstrap на элемент — семантика show/hide/dispose сохранена.
// Фабрика мока хоистится до импортов — двойник берётся через require внутри неё.
jest.mock('bootstrap', () => ({
  Modal: require('./BootstrapModalMock').BootstrapModalMock,
}));

interface Harness {
  controller: ModalController;
  element: HTMLElement;
  undoRegister: () => void;
}

const harnessUndos: Array<() => void> = [];

const makeHarness = (
  config: ModalConfig = { backdrop: true, focus: true, keyboard: true },
): Harness => {
  const controller = new ModalController();
  const element = document.createElement('div');
  document.body.appendChild(element);
  // Ключ реестра нужен для проверки слот-политики (KTD23) — контроллер ищет занятость среди entries().
  const undoRegister = register(
    `ctrl-spec-${Math.random().toString(36).slice(2)}`,
    controller,
  );
  harnessUndos.push(undoRegister);
  controller.attach(element, config);
  return { controller, element, undoRegister };
};

beforeEach(() => {
  BootstrapModalMock.reset();
});

afterEach(() => {
  // Страховка от протечек: даже если тест упал на таймауте до finally, записи реестра
  // и элементы DOM снимаются — иначе оставленные открытыми контроллеры ломают слот-политику
  // остальных спецификаций (KTD23 проверяет занятость среди ВСЕХ записей).
  while (harnessUndos.length > 0) {
    harnessUndos.pop()?.();
  }
  document.body.innerHTML = '';
});

describe('ModalController — жизненный цикл вызова (R8, KTD2–KTD4)', () => {
  test('show(): промис резолвится после shown; маркер «открыт» выставлен', async () => {
    const { controller, undoRegister } = makeHarness();
    try {
      await controller.show(); // двойник диспатчит show+shown синхронно
      expect(controller.isOpen()).toBe(true); // KTD23/Q18: слот занят с события show до hidden
      expect(BootstrapModalMock.last?.config).toEqual({
        backdrop: true,
        focus: true,
        keyboard: true,
      });
    } finally {
      undoRegister();
      controller.detach();
    }
  });

  test('prompt(): close() без параметров резолвится { ok: false, reason: "dismiss" }', async () => {
    const { controller, undoRegister } = makeHarness();
    try {
      const closing = controller.prompt();
      controller.close(); // программный вызов; вето нет — закрытие проходит
      await expect(closing).resolves.toEqual({ ok: false, reason: 'dismiss' });
      expect(controller.isOpen()).toBe(false); // слот освобождён на hidden (KTD23/Q18)
    } finally {
      undoRegister();
      controller.detach();
    }
  });

  test('prompt(): результат close(data?) уходит в промис как успех', async () => {
    const { controller, undoRegister } = makeHarness();
    try {
      const closing = controller.prompt(); // промис без дженерика достаточно для проверки формы результата
      controller.close('done');
      await expect(closing).resolves.toEqual({ ok: true, data: 'done' });
    } finally {
      undoRegister();
      controller.detach();
    }
  });

  test('prompt(): форма ошибки close({ok:false,...}) проходит как есть (Q3)', async () => {
    const { controller, undoRegister } = makeHarness();
    try {
      const closing = controller.prompt();
      const error = new Error('network down');
      controller.close({ ok: false, reason: 'error', error });
      await expect(closing).resolves.toEqual({
        ok: false,
        reason: 'error',
        error,
      });
    } finally {
      undoRegister();
      controller.detach();
    }
  });

  test('in-flight повторный вызов возвращает тот же промис (KTD23 правило 1)', async () => {
    const { controller, undoRegister } = makeHarness();
    try {
      const first = controller.prompt(); // диалог открыт, закрытия ещё нет — окно in-flight
      const second = controller.show(); // другой метод, тот же занятый слот
      expect(second).toBe(first); // повтор in-flight не создаёт новую точку ожидания

      // Закрываем и наблюдаем один и тот же исход у обеих точек ожидания.
      controller.close();
      await expect(first).resolves.toEqual({ ok: false, reason: 'dismiss' });
      await expect(second).resolves.toEqual({ ok: false, reason: 'dismiss' });
    } finally {
      undoRegister();
      controller.detach();
    }
  });

  test('занятый слот другого диалога: show() реджектится (KTD23/Q14)', async () => {
    const open = makeHarness();
    const busy = makeHarness();
    try {
      await open.controller.show(); // первый диалог открыт (маркер isOpen)
      await expect(busy.controller.show()).rejects.toThrow(
        /Another modal dialog is already open/,
      );
      expect(busy.controller.isOpen()).toBe(false); // слот не занят ошибочным вызовом
    } finally {
      busy.controller.detach();
      busy.undoRegister();
      open.controller.detach();
      open.undoRegister();
    }
  });

  test('вызов до attach: show()/prompt() реджектятся, без «висящих» промисов (KTD24)', async () => {
    const controller = new ModalController();
    await expect(controller.show()).rejects.toThrow(/not attached/);
    await expect(controller.prompt()).rejects.toThrow(/not attached/);
  });

  test('размонтирование во время prompt(): промис резолвится { ok: false, reason: "unmount" } (KTD24)', async () => {
    const { controller, undoRegister } = makeHarness();
    try {
      const closing = controller.prompt();
      controller.detach(); // имитирует cleanup эффекта <Modal> при размонтировании
      await expect(closing).resolves.toEqual({ ok: false, reason: 'unmount' });
      expect(controller.isOpen()).toBe(false);
    } finally {
      undoRegister();
    }
  });

  test('размонтирование во время show(): промис реджектится исключением (KTD24)', async () => {
    // Отложенный режим двойника: между `show.bs.modal` и `shown.bs.modal` в реальном Bootstrap
    // идёт анимация — именно это окно «открыт, но shown ещё не пришёл» и моделируем.
    BootstrapModalMock.deferShown = true;
    const { controller, undoRegister } = makeHarness();
    try {
      const showing = controller.show(); // диалог открыт, `shown` ещё не диспатчился
      controller.detach(); // имитирует cleanup эффекта <Modal> до завершения показа
      await expect(showing).rejects.toThrow(
        /unmounted before the "shown" event/,
      );
    } finally {
      undoRegister();
    }
  });

  test('конфиг с keyboard: false блокирует только пользовательские попытки закрытия (R3/KTD8/Q13)', async () => {
    // <Modal> выводит конфиг из пропа `canClose` (R3/KTD17): `false` → `{ backdrop: 'static', focus: true, keyboard: false }`.
    // Контроллер флаг `canClose` не хранит — читает фактически действующий конфиг (ревью 2026-12-13, замечание 13).
    const { controller, element, undoRegister } = makeHarness({
      backdrop: 'static',
      focus: true,
      keyboard: false,
    });
    try {
      // Диалог открывается через prompt(): до `hidden` контроллер остаётся in-flight (KTD23),
      // поэтому отдельный show()+prompt() вернул бы тот же промис — путь смешивать нельзя.
      const closing = controller.prompt();

      // Пользовательская попытка (backdrop/Esc) — событие hide с инициатором dismiss отклоняется.
      const userHide = new CustomEvent('hide.bs.modal', {
        bubbles: true,
        cancelable: true,
      });
      element.dispatchEvent(userHide);
      expect(userHide.defaultPrevented).toBe(true);

      // Программное закрытие статической конфигурацией не блокируется (Q13): вето отклоняет лишь dismiss.
      controller.close();
      await expect(closing).resolves.toEqual({ ok: false, reason: 'dismiss' });
    } finally {
      undoRegister();
      controller.detach();
    }
  });

  test('динамическое вето onHide(preventDefault) отклоняет ЛЮБОЕ закрытие, включая программное (KTD16/Q13)', async () => {
    const { controller, undoRegister } = makeHarness();
    try {
      let veto = false;
      controller.setHandlers({
        onHide: (event: ModalHideEvent) => {
          if (veto) event.preventDefault();
        },
      });
      const closing = controller.prompt(); // диалог открыт и ждёт hidden

      // Программный close под вето отклонён — диалог остаётся открытым, промис ждёт фактического hidden.
      veto = true;
      controller.close('late-result');
      expect(controller.isOpen()).toBe(true); // всё ещё открыт

      // Снимаем вето и закрываем по-настоящему — доходит результат последнего успешного close.
      veto = false;
      controller.close();
      const result: ModalResult<unknown> = await closing;
      expect(result).toEqual({ ok: false, reason: 'dismiss' });
    } finally {
      undoRegister();
      controller.detach();
    }
  });

  test('close() под вето откатывает результат: последующее пользовательское закрытие даёт чистый dismiss (ревью 2026-12-13, замечание 2)', async () => {
    const { controller, undoRegister } = makeHarness();
    try {
      let veto = false;
      controller.setHandlers({
        onHide: (event: ModalHideEvent) => {
          if (veto) event.preventDefault();
        },
      });
      const closing = controller.prompt();

      // Программный close под вето не состоялся: результат не должен ждать будущий hidden.
      veto = true;
      controller.close('stale-result');
      expect(controller.isOpen()).toBe(true);

      // Пользователь закрывает диалог (например, × через data-bs-dismiss — hide() инстанса):
      // промис резолвится фактическим исходом, а не откатанным 'stale-result'.
      veto = false;
      BootstrapModalMock.last!.hide();
      await expect(closing).resolves.toEqual({ ok: false, reason: 'dismiss' });
    } finally {
      undoRegister();
      controller.detach();
    }
  });

  test('close() до события shown игнорируется — без «висящего» результата из окна анимации открытия (ревью 2026-12-13, замечание 2)', async () => {
    BootstrapModalMock.deferShown = true; // окно «открыт, но show ещё не завершился»: hide() был бы no-op
    const { controller, undoRegister } = makeHarness();
    try {
      const closing = controller.prompt();
      expect(controller.isOpen()).toBe(true); // слот занят с события show

      controller.close('stale-result'); // проигнорирован: Bootstrap сам не закрыл бы диалог сейчас
      BootstrapModalMock.last!.flushShown(); // анимация открытия завершилась
      BootstrapModalMock.last!.hide(); // пользователь закрыл диалог (× через data-bs-dismiss)

      await expect(closing).resolves.toEqual({ ok: false, reason: 'dismiss' });
    } finally {
      undoRegister();
      controller.detach();
    }
  });

  test('preventDefault() в onShow отменяет показ: слот не занят, вызов реджектится (KTD16)', async () => {
    const { controller, undoRegister } = makeHarness();
    try {
      controller.setHandlers({
        onShow: (event: CustomEvent) => event.preventDefault(),
      });
      await expect(controller.show()).rejects.toThrow(
        /prevented via preventDefault\(\) in onShow/,
      );
      expect(controller.isOpen()).toBe(false); // слот не занимаетсся отменённым показом
    } finally {
      undoRegister();
      controller.detach();
    }
  });

  test('согласование конфига: смена во время показа применяется только после hidden (KTD17–KTD18)', async () => {
    const { controller, element, undoRegister } = makeHarness();
    try {
      await controller.show(); // открыт с { backdrop: true }

      // Во время показа приходит новый конфиг — пересоздавать инстанс нельзя (KTD18).
      controller.attach(element, {
        backdrop: 'static',
        focus: true,
        keyboard: false,
      });
      expect(controller.isOpen()).toBe(true);
      expect(BootstrapModalMock.last?.config).toEqual({
        backdrop: true,
        focus: true,
        keyboard: true,
      }); // инстанс не тронут

      const closing = controller.prompt();
      controller.close();
      await closing; // на hidden применяется отложенный конфиг — старый инстанс уничтожен, создан новый
      expect(BootstrapModalMock.last?.config).toEqual({
        backdrop: 'static',
        focus: true,
        keyboard: false,
      });
      expect(
        BootstrapModalMock.instances.filter((i) => !i.disposed),
      ).toHaveLength(1); // ровно один живой
    } finally {
      undoRegister();
      controller.detach();
    }
  });

  test('detach(): инстанс уничтожен, последующие вызовы реджектятся; стили body восстановлены (KTD12/KTD24/R13)', async () => {
    const { controller, undoRegister } = makeHarness();
    try {
      await controller.show();
      document.body.classList.add('modal-open'); // имитация правки Bootstrap при показе
      document.body.style.overflow = 'hidden';

      controller.detach();

      expect(BootstrapModalMock.last?.disposed).toBe(true);
      expect(document.body.classList.contains('modal-open')).toBe(false);
      expect(document.body.style.overflow).toBe('');

      // Состояние сброшено: контроллер пригоден к повторному attach (KTD18), но до него вызовы падают.
      await expect(controller.show()).rejects.toThrow(/not attached/);
    } finally {
      undoRegister();
    }
  });
});
