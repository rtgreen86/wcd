import Handler from './Handler';
import type { V1IpcRequest, V1IpcResponse } from '@shared/types/ipc';

type Request = V1IpcRequest;
type Response = V1IpcResponse;

export default class IpcHandler extends Handler<Request, Promise<Response>> {
  protected handleEndOfChain(request: Request): Promise<Response> {
    return Promise.resolve({
      success: false,
      message: 'No handler',
      payload: {
        strings: { endpoint: request.endpoint },
      },
    });
  }
}
