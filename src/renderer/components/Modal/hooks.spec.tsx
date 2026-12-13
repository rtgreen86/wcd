import { renderHook } from '@testing-library/react';

import { useModalDialog } from './hooks';
import type { ModalApi } from './ModalController';
import type { ModalResult } from './types';
import { register } from './registry';

interface StubController {
  isOpen(): boolean;
  show(data?: unknown): Promise<void>;
  prompt(data?: unknown): Promise<unknown>;
  close(result?: unknown): void;
}

const stub = (): StubController => ({
  isOpen: () => false,
  show: async () => undefined,
  prompt: async () => new Promise(() => undefined), // никогда не резолвится — не мешаем тесту
  close: () => undefined,
});

describe('useModalDialog (публичный хук вызова, R8/KTD3)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('show/prompt/close проксируются в контроллер реестра с передачей data', async () => {
    const controller = stub();
    const showSpy = jest.spyOn(controller, 'show');
    const promptSpy = jest.spyOn(controller, 'prompt');
    const closeSpy = jest.spyOn(controller, 'close');
    register('hook-spec-a', controller);

    const api: ModalApi<{ text: string }, boolean> = renderHook(() =>
      useModalDialog<{ text: string }, boolean>('hook-spec-a'),
    ).result.current;

    await api.show({ text: 'hello' });
    expect(showSpy).toHaveBeenCalledWith({ text: 'hello' });

    void api.prompt({ text: 'world' }); // не ждём закрытие — промис висит намеренно
    expect(promptSpy).toHaveBeenCalledWith({ text: 'world' });

    api.close(true);
    expect(closeSpy).toHaveBeenCalledWith(true);
  });

  test('close принимает форму ошибки без изменений (Q3)', () => {
    const controller = stub();
    register('hook-spec-error', controller);
    const closeSpy = jest.spyOn(controller, 'close');
    // Форма ошибки сужается из контракта результата — отдельного именованного типа нет
    // (ревью 2026-12-13, замечание 5).
    const error: Extract<ModalResult<boolean>, { ok: false; reason: 'error' }> = {
      ok: false,
      reason: 'error',
      error: new Error('boom'),
    };

    renderHook(() =>
      useModalDialog<string, boolean>('hook-spec-error'),
    ).result.current.close(error as unknown as boolean);

    // Форма уходит в контроллер как есть (реестр стирает типы — рантайм-гарантия).
    expect(closeSpy).toHaveBeenCalledWith(error);
  });

  test('вызов до монтирования диалога: show/prompt реджектятся, close бросает синхронно (KTD24)', async () => {
    const api = renderHook(() => useModalDialog('hook-spec-missing')).result
      .current;

    await expect(api.show()).rejects.toThrow(/not mounted/);
    await expect(api.prompt()).rejects.toThrow(/not mounted/);
    expect(() => api.close()).toThrow(/not mounted/);
  });

  test('сообщение об отсутствии включает id диалога (KTD24)', async () => {
    const api = renderHook(() => useModalDialog('hook-spec-unique-name')).result
      .current;
    await expect(api.show()).rejects.toThrow(/"hook-spec-unique-name"/);
  });

  test('возвращаемый объект стабилен между ререндерами (useMemo по id)', () => {
    const controller = stub();
    register('hook-spec-stable', controller);

    const { result, rerender } = renderHook(() =>
      useModalDialog('hook-spec-stable'),
    );
    const first = result.current;
    rerender(); // без изменения props — объект не должен пересоздаваться
    expect(result.current).toBe(first);
  });
});
