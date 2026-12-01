import Handler from './Handler';
import { IpcRequest, IpcResponse } from '@shared/ipc-types';

export class ProtectionHandler extends Handler<IpcRequest, IpcResponse> {
  async execute(request: IpcRequest): Promise<IpcResponse> {
    const payload = request.payload as any;
    const token = payload && payload.token
      ? payload.token
      : null;

    const isCorrect = token !== null && token !== '';

    if (isCorrect) {
      if (this.next) {
        return this.next.execute(request);
      } else {
        return this.handleEndOfChain(request);
      }
    }

    return {
      endpoint: request.endpoint,
      status: 'fail',
      payload: { message: 'Unauthorized' },
    } as any;
  }

  protected handleEndOfChain(request: IpcRequest): Promise<IpcResponse> {
    return Promise.reject(new Error('ProtectionHandler reached end of chain without authorization.'));
  }
}
