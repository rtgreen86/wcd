// Временна оставлен: тестирует @deprecated-модуль Export. Удалить вместе с ним.
import Export from './Export';
import * as helpers from '@main/services/system/helpers';
import * as TextFileService from '@main/services/system/TextFileService';

jest.mock('../../services/system/helpers');
jest.mock('../../services/system/TextFileService');

describe('Exprt', () => {
  beforeAll(() => {
    jest.resetAllMocks();
  });

  it('should throw an error if no fsKey', async () => {
    const command = new Export({
      data: null,
      fsKey: null,
      sessionTokens: new Set()
    });
    await expect(command.execute()).rejects.toThrow();
  });

  it('should throw and error if no data', async () => {
    const command = new Export({
      data: null,
      fsKey: 'fs-key',
      sessionTokens: new Set()
    });
    await expect(command.execute()).rejects.toThrow();
  });

  it('should save file', async () => {
    jest.mocked(helpers.buildExportPath).mockReturnValue('path/to/file.json');
    const command = new Export({
      data: 'data',
      fsKey: 'fs-key',
      sessionTokens: new Set()
    });
    await command.execute();
    expect(TextFileService.putTextFile).toHaveBeenCalledWith('path/to/file.json', 'data');
  });
});
