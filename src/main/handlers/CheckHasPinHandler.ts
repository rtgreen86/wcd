import PinGuard from '@main/services/PinGuard';
import IpcHandler from './IpcHandler';
import { IpcRequest, IpcResponse } from '@shared/ipc-types';

export default class CheckHasPinHandler extends IpcHandler {
  override async execute(request: IpcRequest): Promise<IpcResponse> {
    if (request.endpoint !== 'auth:get:check-has-pin') {
      return super.execute(request);
    }

    const hasPin = await PinGuard.getInstance().isSettedPin();

    return {
      endpoint: 'auth:get:check-has-pin',
      status: 'success',
      payload: {
        hasPin,
      },
    } as IpcResponse;
  }
}
