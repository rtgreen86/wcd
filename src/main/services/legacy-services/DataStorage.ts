import * as AppData from '../AppData';
import * as CONST from '@main/Const';

export default class DataStorage {
  private readonly hexKey: string;

  constructor(hexKey: string) {
    this.hexKey = hexKey;
  }

  async put(content: string) {
    await AppData.putEncryptedFile(CONST.DATA_ENCRYPTED_FILENAME, this.hexKey, content);
  }

  async get() {
    try {
      return await AppData.getEncryptedFile(CONST.DATA_ENCRYPTED_FILENAME, this.hexKey);
    } catch (error) {
      if ((error as any).code === 'ENOENT') return '';
      throw error;
    }
  }
}
