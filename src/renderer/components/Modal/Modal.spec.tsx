import React from 'react';
import { render, screen, act, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom';

import { Modal } from './Modal';
import { useModalContext } from './hooks';
import { get, entries } from './registry';
import { BootstrapModalMock } from './BootstrapModalMock';

// Анимации Bootstrap в jsdom не выполняются (недостаток 13): реальные `shown`/`hidden`
// никогда не приходят. Синхронный двойник имитирует их события — см. BootstrapModalMock.ts.
// Фабрика мока хоистится до импортов — двойник берётся через require внутри неё.
jest.mock('bootstrap', () => ({
  Modal: require('./BootstrapModalMock').BootstrapModalMock,
}));

const DataConsumer = () => {
  const { data } = useModalContext();
  return (
    <span data-testid="data">
      data:{String((data as { text?: string })?.text ?? 'none')}
    </span>
  );
};

/** Открытие→закрытие через контроллер из реестра: двойник диспатчит события синхронно. */
const openAndClose = async (id: string, data?: unknown): Promise<void> => {
  const controller = get(id);
  if (!controller) throw new Error(`Modal "${id}" is not registered`);
  await act(async () => {
    const closing = controller.prompt(data);
    controller.close();
    await closing;
  });
};

afterEach(() => {
  cleanup(); // размонтирует компоненты и снимает записи реестра (cleanup-эффект <Modal>)
  document.body.innerHTML = '';
  BootstrapModalMock.reset();
});

describe('<Modal> — базовый компонент (R2, R17, KTD6–KTD15)', () => {
  test('рендерит .modal/.modal-dialog/.modal-content через портал в body; id проставляется', () => {
    render(<Modal id="spec-modal-basic">Content</Modal>);

    const root = document.getElementById('spec-modal-basic');
    expect(root).toBeTruthy();
    expect(root?.parentElement).toBe(document.body); // портал (KTD6/недостаток 5)
    expect(root).toHaveClass('modal', 'fade'); // корневой элемент статичен

    const dialog = root!.querySelector('.modal-dialog');
    const content = dialog?.querySelector('.modal-content');
    expect(content).toBeTruthy();
  });

  test('className пользователя сливается с «modal-dialog», базовый класс сохраняется (R17/KTD20)', () => {
    render(
      <Modal id="spec-modal-class" className="my-size">
        C
      </Modal>,
    );

    const dialog = document
      .getElementById('spec-modal-class')!
      .querySelector('.modal-dialog');
    expect(dialog).toHaveClass('modal-dialog', 'my-size');
  });

  test('содержимое монтируется лениво: только между show и hidden (KTD7/недостаток 6)', async () => {
    render(<Modal id="spec-modal-lazy">Lazy content</Modal>);

    expect(screen.queryByText('Lazy content')).toBeNull(); // до открытия содержимого нет

    await openAndClose('spec-modal-lazy');
    expect(screen.queryByText('Lazy content')).toBeNull(); // после hidden содержимое снова снято

    // Открытие и проверка внутри показа.
    await act(async () => {
      const closing = get('spec-modal-lazy')!.prompt();
      void closing.catch((): void => undefined);
    });
    expect(screen.getByText('Lazy content')).toBeInTheDocument();
  });

  test('данные prompt(data) доходят до содержимого через контекст (KTD2/R9)', async () => {
    render(
      <Modal id="spec-modal-data">
        <DataConsumer />
      </Modal>,
    );

    await act(async () => {
      const closing = get('spec-modal-data')!.prompt({ text: 'payload-42' });
      void closing.catch((): void => undefined);
    });
    expect(screen.getByTestId('data')).toHaveTextContent('data:payload-42'); // данные к первому кадру (flushSync)

    await act(async () => {
      get('spec-modal-data')!.close();
    });
  });

  test('aria-labelledby проставляется при наличии Modal.Header и отсутствует без него (R18/KTD25)', () => {
    const { unmount } = render(
      <Modal id="spec-modal-aria" aria-labelledby="external-label">
        <Modal.Header>Dialog title</Modal.Header>
        Body
      </Modal>,
    );

    const root = document.getElementById('spec-modal-aria')!;
    expect(root).toHaveAttribute('aria-labelledby');
    // Сгенерированный id выигрывает у внешнего через rest-спред (KTD25: свойство после спада).
    expect(root.getAttribute('aria-labelledby')).not.toBe('external-label');

    unmount();
    render(<Modal id="spec-modal-no-header">Body only</Modal>);
    const bare = document.getElementById('spec-modal-no-header')!;
    expect(bare).not.toHaveAttribute('aria-labelledby'); // нет шапки — нет связки (R18)
  });

  test('rest-спред пробрасывается на корень (KTD25/R18)', () => {
    render(
      <Modal id="spec-modal-rest" data-testid="modal-root">
        A
      </Modal>,
    );

    expect(document.getElementById('spec-modal-rest')).toHaveAttribute(
      'data-testid',
      'modal-root',
    );
  });

  test('canClose=false: конфиг static/keyboard-false и крестик не рендерится (R3/KTD8/KTD14)', async () => {
    render(
      <Modal id="spec-modal-static" canClose={false}>
        <Modal.Header>Title</Modal.Header>
        Body
      </Modal>,
    );

    await act(async () => {
      const closing = get('spec-modal-static')!.prompt();
      void closing.catch((): void => undefined);
    });

    expect(BootstrapModalMock.last?.config).toMatchObject({
      backdrop: 'static',
      keyboard: false,
    });
    expect(screen.queryByRole('button', { name: /close/i })).toBeNull(); // крестик скрыт (KTD14)

    // Программное закрытие статическим canClose не блокируется (Q13).
    await act(async () => {
      get('spec-modal-static')!.close();
    });
  });

  test('крестик в шапке — кнопка data-bs-dismiss без обработчика; закрытие приходит как dismiss (KTD8/KTD21 рев. 2026-12-13)', async () => {
    render(
      <Modal id="spec-modal-closebtn">
        <Modal.Header>Title</Modal.Header>
        Body
      </Modal>,
    );

    // Открываем и ЖДЁМ flush содержимого: крестик доступен только после монтирования.
    let closing!: Promise<unknown>;
    await act(async () => {
      closing = get('spec-modal-closebtn')!.prompt();
      void closing.catch((): void => undefined);
    });

    const cross = screen.getByRole('button', { name: /close/i });
    expect(cross).toHaveAttribute('data-bs-dismiss', 'modal'); // обычная Bootstrap-кнопка, onClick нет

    // Клик по самой кнопке ничего не закрывает: в проде делегат документа Bootstrap вызывает
    // hide() найденного инстанса; в jsdom делегирования нет — эмулируем именно этот вызов.
    act(() => {
      cross.click();
    });
    expect(screen.queryByText('Body')).toBeInTheDocument(); // диалог ещё открыт

    act(() => {
      BootstrapModalMock.last!.hide(); // что делает делегат data-bs-dismiss в проде
    });

    await expect(closing).resolves.toEqual({ ok: false, reason: 'dismiss' });
    expect(screen.queryByText('Body')).toBeNull(); // содержимое снято на hidden (KTD7)
  });

  test('onShow/onShown/onHide/onHidden вызываются по событиям Bootstrap (R10/KTD5)', async () => {
    const onShow = jest.fn();
    const onShown = jest.fn();
    const onHide = jest.fn();
    const onHidden = jest.fn();

    render(
      <Modal
        id="spec-modal-events"
        onShow={onShow}
        onShown={onShown}
        onHide={onHide}
        onHidden={onHidden}
      >
        Body
      </Modal>,
    );

    await openAndClose('spec-modal-events');

    expect(onShow).toHaveBeenCalledTimes(1);
    expect(onShown).toHaveBeenCalledTimes(1);
    expect(onHide).toHaveBeenCalledTimes(1);
    expect(onHidden).toHaveBeenCalledTimes(1);
  });

  test('восстановление фокуса передатчика при программном вызове (недостаток 7)', async () => {
    const trigger = document.createElement('button');
    trigger.textContent = 'Trigger';
    document.body.appendChild(trigger);
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    render(<Modal id="spec-modal-focus">Body</Modal>);

    await openAndClose('spec-modal-focus');

    // Ловушка Bootstrap фокус не возвращает; компонент восстанавливает сам на hidden.
    expect(document.activeElement).toBe(trigger);
  });

  test('размонтирование: запись реестра снимается, инстанс уничтожен (KTD24/KTD18)', () => {
    const { unmount } = render(<Modal id="spec-modal-unmount">Body</Modal>);
    expect(get('spec-modal-unmount')).toBeDefined();

    unmount();

    expect(get('spec-modal-unmount')).toBeUndefined(); // unregister() сработал
    expect(BootstrapModalMock.instances.some((i) => !i.disposed)).toBe(false); // detach() уничтожил инстанс
    expect(document.body.classList.contains('modal-open')).toBe(false); // стили body восстановлены
  });

  test('реестр: на каждый смонтированный <Modal> — запись под голым id (KTD10)', () => {
    const countBefore = [...entries()].length;
    render(<Modal id="spec-modal-registry">A</Modal>);
    render(<Modal id="spec-modal-registry-b">B</Modal>);

    expect(get('spec-modal-registry')).toBeDefined();
    expect(get('spec-modal-registry-b')).toBeDefined();
    expect([...entries()].length).toBeGreaterThanOrEqual(countBefore + 2);
  });
});
