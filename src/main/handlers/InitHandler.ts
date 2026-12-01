import { Handler } from '@shared/infra/Handler';
import i18n from '@shared/translations';
import Model from '../models/Model';
import InitEncryptionCmd from '../commands/InitEncryptionCmd';
import InitTranslationsCmd from '../commands/InitTranslationsCmd';
import { BackwardFacade } from '../services/backward-converters';
import { IpcRequest, IpcResponse } from '@shared/ipc-types';

export class InitHandler extends Handler<IpcRequest, IpcResponse> {
  private readonly model;

  constructor(model: Model) {
    super();
    this.model = model;
  }

  async handle(request: IpcRequest): Promise<IpcResponse> {
    if (request.endpoint !== 'app:init') return this.next(request);

    const payload = request.payload;
    if (!payload || !('locale' in payload)) {
      return {
        endpoint: 'app:init',
        status: 'fail',
        payload: { message: 'Invalid payload' }
      } as any;
    }

    await new InitTranslationsCmd(payload.locale).execute();
    await new InitEncryptionCmd(this.model).execute();

    return {
        endpoint: 'app:init',
        status: 'success',
        payload: {
          encryptionsSupported: this.model.encryptionSupported,
          protected: this.model.encryptionKey !== null,
        },
      } as any;
  }
}