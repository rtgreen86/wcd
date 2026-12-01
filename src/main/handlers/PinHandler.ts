import PinGuard from '@main/services/PinGuard';
import IpcHandler from './IpcHandler';
import { IpcRequest, IpcResponse, IpcRequestFor, IpcResponseFor } from '@shared/ipc-types';

export default class PinHandler extends IpcHandler {
  override async execute(request: IpcRequest): Promise<IpcResponse> {
    if (request.endpoint === 'auth:put:pin') {
      return setPin(request);
    }

    if (request.endpoint === 'auth:put:remove-pin') {
      return removePin(request);
    }

    return super.execute(request);
  }
}

async function setPin(request: IpcRequestFor<'auth:put:pin'>): Promise<IpcResponseFor<'auth:put:pin'>> {
  const pin = request.payload.pin ?? null;
  const newPin = request.payload.newPin ?? null;

  if (!newPin) {
    return {
      endpoint: 'auth:put:pin',
      status: 'fail',
      payload: { message: 'New PIN is not set.' }
    } as any;
  }

  const success = await PinGuard.getInstance().setPin(pin, newPin);

  if (!success) {
    return {
      endpoint: 'auth:put:pin',
      status: 'fail',
      payload: { message: 'Incorrect PIN.' }
    } as any;
  }

  return {
    endpoint: 'auth:put:pin',
    status: 'success',
    payload: { success },
  } as any;
}

async function removePin(request: IpcRequestFor<'auth:put:remove-pin'>): Promise<IpcResponseFor<'auth:put:remove-pin'>> {
  const pin = request.payload.pin ?? null;

  const success = await PinGuard.getInstance().removePin(pin);

  if (!success) {
    return {
      endpoint: 'auth:put:remove-pin',
      status: 'fail',
      payload: { message: 'Incorrect PIN.' }
    } as any;
  }

  return {
    endpoint: 'auth:put:remove-pin',
    status: 'success',
    payload: { success },
  } as any;
}
