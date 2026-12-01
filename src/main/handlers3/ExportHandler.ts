import Handler from './Handler';
import { IpcRequest, IpcResponse, IpcResponseFor } from '@shared/ipc-types';

export class ExportHandler extends Handler<IpcRequest, IpcResponse> {
  async execute(request: IpcRequest): Promise<IpcResponse> {
    switch(request.endpoint) {
      case 'data:export':
        return this.export();
      case 'data:import':
        return this.import();
      default:
        if (this.next) {
          return this.next.execute(request);
        } else {
          return this.handleEndOfChain(request);
        }
    }
  }

  private export() {
    return Promise.resolve({
      endpoint: 'data:export',
      status: 'success',
      payload: undefined,
    } as IpcResponseFor<'data:export'>);
  }

  private import() {
    return Promise.resolve({
      endpoint: 'data:import',
      status: 'success',
      payload: { content: '{}' },
    } as IpcResponseFor<'data:import'>);
  }

  protected handleEndOfChain(request: IpcRequest): Promise<IpcResponse> {
    return Promise.reject(new Error(`No handler found for ${request.endpoint}`));
  }
}
