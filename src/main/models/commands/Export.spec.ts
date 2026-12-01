import Export from './Export';
import * as FileSystem from '../../services/file-system';
import { buildExportPath } from '../../services/FileSystemFolders';
import Model from '../Model';

jest.mock('../../services/file-system');
jest.mock('../../services/FileSystemFolders');

describe('Export', () => {
  beforeAll(() => {
    jest.resetAllMocks();
  });

  it('should throw an error if no fsKey', async () => {
    const model = new Model();
    model.data = null;
    model.fsKey = null;
    model.sessionTokens = new Set();
    const command = new Export(model);
    await expect(command.execute()).rejects.toThrow();
  });

  it('should throw and error if no data', async () => {
    const model = new Model();
    model.data = null;
    model.fsKey = 'fs-key';
    model.sessionTokens = new Set();
    const command = new Export(model);
    await expect(command.execute()).rejects.toThrow();
  });

  it('should save file', async () => {
    (buildExportPath as jest.Mock).mockReturnValue('path/to/file.json');
    const model = new Model();
    model.data = 'data';
    model.fsKey = 'fs-key';
    model.sessionTokens = new Set();
    const command = new Export(model);
    await command.execute();
    expect(FileSystem.putTextFile).toHaveBeenCalledWith('path/to/file.json', 'data');
  });
});
