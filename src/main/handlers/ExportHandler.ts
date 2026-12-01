import Handler from './Handler';
import Export from '@main/models/commands/Export';
import Import from '@main/models/commands/Import';
import Model from '@main/models/Model';
import { IpcRequest } from '@shared/ipc-types';

export default class ExportHandler extends Handler<IpcRequest, void> {
  private readonly model: Model;

  constructor(model: Model) {
    super();
    this.model = model;
  }

  protected async handleEndOfChain(request: IpcRequest): Promise<void> {
    if (request.endpoint === 'data:import') {
      return await new Import(this.model).execute();
    }
    if (request.endpoint === 'data:export') {
      return await new Export(this.model).execute();
    }
  }
}