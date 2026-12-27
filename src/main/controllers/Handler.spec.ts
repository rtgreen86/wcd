import { Handler } from './Handler';

class AddHandler extends Handler<number, number> {
  handle(request: number): number {
    return this.next(request + 1);
  }
}

class LastHandler extends Handler<number, number> {
  handle(request: number): number {
    return request;
  }
}

/** Отмечает свой вызов в общем журнале; в конце цепочки гасит 'Unsupported Request.'. */
class TrackerHandler extends Handler<number, number> {
  constructor(private readonly id: string, private readonly log: string[]) {
    super();
  }

  handle(request: number): number {
    this.log.push(this.id);
    try {
      return this.next(request);
    } catch {
      return request;
    }
  }
}

describe('Handler', () => {
  describe('chain', () => {
    it('should throw on empty list', () => {
      expect(() => Handler.chain([])).toThrow(TypeError);
      expect(() => Handler.chain([])).toThrow('Controller list should not be empty.');
    });

    it('should return the same handler for a single-element list', () => {
      const handler = new LastHandler();
      expect(Handler.chain([handler])).toBe(handler);
    });

    it('should link handlers in order and pass the request through', () => {
      const first = new AddHandler();
      const second = new AddHandler();
      const last = new LastHandler();

      const chain = Handler.chain([first, second, last]);

      expect(chain).toBe(first);
      expect(chain.handle(0)).toEqual(2);
    });
  });

  describe('setNext', () => {
    it('should ignore self-linking', () => {
      const handler = new LastHandler();
      expect(handler.setNext(handler)).toBe(handler);
    });

    it('should append to the end of an existing chain', () => {
      const log: string[] = [];
      const first = new TrackerHandler('first', log);
      const second = new TrackerHandler('second', log);
      Handler.chain([first, second]);

      // setNext на неконечном звене должен дописать после текущего конца цепочки,
      // а не затереть его.
      first.setNext(new TrackerHandler('third', log));

      first.handle(0);
      expect(log).toEqual(['first', 'second', 'third']);
    });
  });

  describe('next', () => {
    it('should throw when there is no next handler', () => {
      const handler = new LastHandler();
      // Вызов protected-метода обходим через приведение типа.
      expect(() => (handler as unknown as { next: (request: number) => number }).next(1))
        .toThrow('Unsupported Request.');
    });
  });
});
