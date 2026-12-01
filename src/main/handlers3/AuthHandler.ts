import Handler from './Handler';
import { IpcRequest, IpcResponse, IpcResponseFor } from '@shared/ipc-types';

export class AuthHandler extends Handler<IpcRequest, IpcResponse> {
  async execute(request: IpcRequest): Promise<IpcResponse> {
    if (request.endpoint === 'auth:sign-in' || request.endpoint === 'auth:sign-out') {
      return this.handleAuth(request);
    }

    if (this.next) {
      return this.next.execute(request);
    } else {
      return this.handleEndOfChain(request);
    }
  }

  private async handleAuth(request: IpcRequest): Promise<IpcResponse> {
    switch (request.endpoint) {
      case 'auth:sign-in':
        return this.signIn();
      case 'auth:sign-out':
        return this.signOut();
      default:
        throw new Error(`Unhandled request: ${request.endpoint}`);
    }
  }

  private async signIn(): Promise<IpcResponseFor<'auth:sign-in'>> {
    return Promise.resolve({
      endpoint: 'auth:sign-in',
      status: 'success',
      payload: { token: 'token' },
    } as IpcResponseFor<'auth:sign-in'>);
  }

  private async signOut(): Promise<IpcResponseFor<'auth:sign-out'>> {
    return Promise.resolve({
      endpoint: 'auth:sign-out',
      status: 'success',
    } as IpcResponseFor<'auth:sign-out'>);
  }

  protected handleEndOfChain(request: IpcRequest): Promise<IpcResponse> {
    throw new Error(`No handler found for ${request.endpoint}`);
  }
}
