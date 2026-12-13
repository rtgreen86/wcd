import { register, get, entries } from './registry';

interface StubController {
  isOpen(): boolean;
  show(): Promise<void>;
  prompt(): Promise<unknown>;
  close(): void;
}

const stub = (): StubController => ({
  isOpen: () => false,
  show: async () => undefined,
  prompt: async () => undefined,
  close: () => undefined,
});

describe('registry (реестр контроллеров диалогов)', () => {
  test('register/get: запись доступна по ключу после регистрации', () => {
    const controller = stub();
    const unregister = register('reg-spec-a', controller);
    expect(get('reg-spec-a')).toBe(controller);
    expect([...entries()].map(([id]) => id)).toContain('reg-spec-a');

    unregister(); // самодисциплина: каждый тест снимает созданные записи
    expect(get('reg-spec-a')).toBeUndefined();
  });

  test('дубликат ключа игнорируется — «первый выигрывает» (Q12/KTD10)', () => {
    const warn = jest
      .spyOn(console, 'warn')
      .mockImplementation(() => undefined);
    try {
      const first = stub();
      const second = stub();
      const undoFirst = register('reg-spec-dup', first);
      const undoSecond = register('reg-spec-dup', second); // проигравшая регистрация

      expect(warn).toHaveBeenCalledTimes(1);
      expect(get('reg-spec-dup')).toBe(first); // запись не подменена

      // Отмена «проигравшего» контроллера — no-op: запись принадлежит победителю.
      undoSecond();
      expect(get('reg-spec-dup')).toBe(first);

      undoFirst();
      expect(get('reg-spec-dup')).toBeUndefined();
    } finally {
      warn.mockRestore();
    }
  });

  test('отмена регистрации удаляет запись только при совпадении идентичности (KTD10)', () => {
    const controller = stub();
    const other = stub();
    // Повторная регистрация того же контроллера под тем же ключом вернёт его же
    // функцию отмены — так obtain unregister в тесте без приватного доступа.
    const undoController = register('reg-spec-ident', controller);
    const undoOther = register('reg-spec-ident-other', other);

    undoController();
    expect(get('reg-spec-ident')).toBeUndefined();

    // Чужой ключ не задет: отмена одной записи не трогает остальные.
    expect(get('reg-spec-ident-other')).toBe(other);
    undoOther();
    expect(get('reg-spec-ident-other')).toBeUndefined();
  });

  test('entries(): обход всех записей для проверки занятости слота (KTD23)', () => {
    const count = [...entries()].length;
    const undo = register('reg-spec-counted', stub());
    expect([...entries()].length).toBe(count + 1);
    undo();
    expect([...entries()].length).toBe(count);
  });
});
