import Handler from './Handler';
import { IpcRequest, IpcResponse, IpcResponseFor, IpcRequestFor } from '@shared/ipc-types';

export class ChangePinHandler extends Handler<IpcRequest, IpcResponse> {
  async execute(request: IpcRequest): Promise<IpcResponse> {
    if (request.endpoint === 'auth:change-pin') {
      return this.changePin(request);
    }

    if (this.next) {
      return this.next.execute(request);
    } else {
      return this.handleEndOfChain(request);
    }
  }

  private async changePin(request: IpcRequestFor<'auth:change-pin'>): Promise<IpcResponseFor<'auth:change-pin'>> {
    return Promise.resolve({
      endpoint: request.endpoint,
      status: 'success',
      payload: undefined,
    } as IpcResponseFor<'auth:change-pin'>);
  }

  protected handleEndOfChain(request: IpcRequest): Promise<IpcResponse> {
    throw new Error(`No handler found for ${request.endpoint}`);
  }
}
