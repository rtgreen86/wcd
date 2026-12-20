import { Handler } from './Handler';

export class ProtectionController<
  REQUEST extends { token: string | null },
> extends Handler<REQUEST, Promise<{ success: false, message: string }>> {
  handle(request: REQUEST): Promise<{ success: false, message: string }> {
    if (!request.token) {
      return Promise.resolve({ success: false as const, message: "Invalid Token"});
    }

    return this.next(request);
  }
}
