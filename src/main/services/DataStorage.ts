import * as AppDataService from './system/app-data-service';
import * as CONST from '@main/CONST';

export default class DataStorage {
  private readonly hexKey: string;

  constructor(hexKey: string) {
    this.hexKey = hexKey;
  }

  async put(content: string) {
    await AppDataService.putAppDataEncryptedFile(CONST.DATA_ENCRYPTED_FILENAME, this.hexKey, content);
  }

  async get() {
    try {
      return await AppDataService.getAppDataEncryptedFile(CONST.DATA_ENCRYPTED_FILENAME, this.hexKey);
    } catch (error) {
      if (error.code === 'ENOENT') return '';
      throw error;
    }
  }
}
