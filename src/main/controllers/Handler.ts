export abstract class Handler<REQUEST, RESPONSE> {
  private nextHandler: Handler<REQUEST, RESPONSE> | null = null;

  static chain<T, K>(handlers: Handler<T, K>[]) {
    if (handlers.length === 0) throw new TypeError('Controller list should not be empty.');
    if (handlers.length === 1) return handlers[0];
    return handlers.reduce((chain, handler) => chain.setNext(handler));
  }

  abstract handle(request: REQUEST): RESPONSE;

  setNext(handler: Handler<REQUEST, RESPONSE>) {
    if (handler === this) {
      return this;
    }
    if (this.nextHandler === null) {
      this.nextHandler = handler;
      return this;
    }
    this.nextHandler.setNext(handler);
    return this;
  }

  protected next(request: REQUEST): RESPONSE {
    if (!this.nextHandler) throw new Error('Unsupported Request.', { cause: request });
    return this.nextHandler.handle(request);
  }
}
