import Handler from './Handler';
import PinGuard from '@main/services/PinGuard';
import { IpcRequest, IpcResponse } from '@shared/ipc-types';

export class CheckHasPinHandler extends Handler<IpcRequest, IpcResponse> {
  async execute(request: IpcRequest): Promise<IpcResponse> {
    if (request.endpoint === 'auth:get:check-has-pin') {
      const hasPin = await PinGuard.getInstance().isSettedPin();

      return {
        endpoint: 'auth:get:check-has-pin',
        status: 'success',
        payload: {
          hasPin,
        },
      } as any;
    }

    if (this.next) {
      return this.next.execute(request);
    } else {
      return this.handleEndOfChain(request);
    }
  }

  protected handleEndOfChain(request: IpcRequest): Promise<IpcResponse> {
    return Promise.reject(new Error(`No handler found for ${request.endpoint}`));
  }
}
