import { Command } from '@shared/infrastructure';
import { buildExportPath } from '@main/services/system/helpers';
import * as TextFileService from '@main/services/system/TextFileService';
import Model from '../Model';

export default class Export implements Command<Promise<void>> {
  readonly model;

  constructor(model: Model) {
    this.model = model;
  }

  async execute() {
    if (!this.model || !this.model.fsKey) {
      throw new Error('Export Error: There is no encryption key in the model.');
    }
    if (!this.model || !this.model.data) {
      throw new Error('Export Error: The model does not contain data.')
    }
    const exportPath = buildExportPath('Calendar.json');
    TextFileService.putTextFile(exportPath, this.model.data);
  }
}
