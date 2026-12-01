import { Command } from '@shared/infrastructure';
import * as FileSystem from '../../services/file-system';
import { buildExportPath } from '../../services/FileSystemFolders';
import Model from '../Model';
import DataStorage from '../../services/legacy-services/DataStorage';

export default class Import implements Command<Promise<void>> {
  readonly model;

  constructor(model: Model) {
    this.model = model;
  }

  async execute() {
    if (!this.model || !this.model.fsKey) {
      throw new Error('Import Error: There is no encryption key in the model.');
    }
    const importPath = buildExportPath('Calendar.json');
    const data = await FileSystem.getTextFile(importPath);
    this.model.data = data;
    await new DataStorage(this.model.fsKey).put(data); // TODO: add debaunce
  }
}
