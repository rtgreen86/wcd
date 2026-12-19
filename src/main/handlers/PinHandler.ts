import PinGuard from '@main/services/PinGuard';
import IpcHandler from './IpcHandler';
import type { V1IpcRequest, V1IpcResponse } from '@shared/types/ipc';

type Request = V1IpcRequest;
type Response = V1IpcResponse;

export default class PinHandler extends IpcHandler {
  override async execute(request: Request): Promise<Response> {
    if (request.endpoint === 'put:pin') {
      return setPin(request);
    }

    if (request.endpoint === 'put:remove-pin') {
      return removePin(request);
    }

    return super.execute(request);
  }
}

async function setPin(request: Request): Promise<Response> {
  const pin = request.payload?.strings?.pin || null;
  const newPin = request.payload?.strings?.newPin || null;

  if (!newPin)
    return {
      success: false,
      message: 'New PIN is not set.',
    };

  const success = await PinGuard.getInstance().setPin(pin, newPin);

  if (!success)
    return {
      success: false,
      message: 'Incorrect PIN.',
    };

  return { success };
}

async function removePin(request: Request): Promise<Response> {
  const pin = request.payload?.strings?.pin || null;

  const success = await PinGuard.getInstance().removePin(pin);

  if (!success)
    return {
      success: false,
      message: 'Incorrect PIN.',
    };

  return { success };
}
