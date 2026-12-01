import Model from '../models/Model';
import Handler from './Handler';
import * as FileSystem from '../services/FileSystemCrypto';
import { IpcRequest, IpcResponse, IpcRequestFor, IpcResponseFor } from '@shared/ipc-types';

export class DataHandler extends Handler<IpcRequest, IpcResponse> {
  private readonly model;

  constructor(model: Model) {
    super();
    this.model = model;
  }

  async execute(request: IpcRequest): Promise<IpcResponse> {
    if (request.endpoint === 'data:get') {
      return this.getData(request);
    } else if (request.endpoint === 'data:put') {
      return this.putData(request);
    } else if (request.endpoint === 'data:wipe') {
      return this.wipeData(request);
    } else if (this.next) {
      return this.next.execute(request);
    } else {
      return this.handleEndOfChain(request);
    }
  }

  protected handleEndOfChain(request: IpcRequest): Promise<IpcResponse> {
    return Promise.reject(new Error(`No handler found for ${request.endpoint}`));
  }

  private async getData(request: IpcRequestFor<'data:get'>): Promise<IpcResponseFor<'data:get'>> {
    const payload = request.payload;
    const { key: storageKey } = payload;
    const { fsKey } = this.model;

    if (!storageKey) return {
      endpoint: 'data:get',
      status: 'fail',
      payload: { message: 'Invalid key.' }
    } as any;

    if (!fsKey) return {
      endpoint: 'data:get',
      status: 'fail',
      payload: { message: 'No FS key.' }
    } as any;

    const filename = `${storageKey}.enc`;

    try {
      const content = await FileSystem.getEncryptedFile(filename, fsKey);
      return {
        endpoint: 'data:get',
        status: 'success',
        payload: { content }
      } as IpcResponseFor<'data:get'>;
    } catch (error: any) {
      if (error.code === 'ENOENT') return {
        endpoint: 'data:get',
        status: 'success',
        payload: { content: '' }
      } as IpcResponseFor<'data:get'>;

      return {
        endpoint: 'data:get',
        status: 'fail',
        payload: { message: 'data:get error.', error: error instanceof Error ? error : new Error(String(error)) }
      } as any;
    }
  }

  private async putData(request: IpcRequestFor<'data:put'>): Promise<IpcResponseFor<'data:put'>> {
    const payload = request.payload;
    const { key: storageKey, content } = payload;
    const { fsKey } = this.model;

    if (!storageKey) {
      return {
        endpoint: 'data:put',
        status: 'fail',
        payload: { message: 'Invalid key.' },
      } as any;
    }

    if (!fsKey) {
      return {
        endpoint: 'data:put',
        status: 'fail',
        payload: { message: 'No FS key.' },
      } as any;
    }

    const filename = `${storageKey}.enc`;

    try {
      await FileSystem.putEncryptedFile(filename, fsKey, content);
      return {
        endpoint: 'data:put',
        status: 'success',
        payload: undefined,
      } as IpcResponseFor<'data:put'>;
    } catch (error: any) {
      return {
        endpoint: 'data:put',
        status: 'fail',
        payload: { message: 'data:put error.', error: error instanceof Error ? error : new Error(String(error)) }
      } as any;
    }
  }

  private async wipeData(request: IpcRequestFor<'data:wipe'>): Promise<IpcResponseFor<'data:wipe'>> {
    const payload = request.payload;
    const { key: storageKey } = payload;
    const { fsKey } = this.model;

    if (!storageKey) {
      return {
        endpoint: 'data:wipe',
        status: 'fail',
        payload: { message: 'Invalid key.' }
      } as any;
    }

    if (!fsKey) {
      return {
        endpoint: 'data:wipe',
        status: 'fail',
        payload: { message: 'No FS key.' }
      } as any;
    }

    const filename = `${storageKey}.enc`;

    try {
      await FileSystem.putEncryptedFile(filename, fsKey, '');
      return {
        endpoint: 'data:wipe',
        status: 'success',
        payload: undefined,
      } as any;
    } catch (error: any) {
      return {
        endpoint: 'data:wipe',
        status: 'fail',
        payload: { message: 'data:wipe error.', error: error instanceof Error ? error : new Error(String(error)) }
      } as any;
    }
  }
}