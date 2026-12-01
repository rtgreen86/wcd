import Handler from './Handler';
import { IpcRequest, IpcResponse } from '@shared/ipc-types';

export default class IpcHandler extends Handler<IpcRequest, IpcResponse> {
  protected handleEndOfChain(request: IpcRequest): Promise<IpcResponse> {
    return Promise.resolve({
      endpoint: 'app:init', // Default fallback
      status: 'fail',
      payload: { message: 'No handler for this request' }
    } as any);
  }
}
