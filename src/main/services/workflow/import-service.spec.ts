import { jest } from '@jest/globals';
import { app } from 'electron';
import { join } from 'node:path';
import { getTextFile } from '../system/text-file-service';
import { importFromFile } from './import-service';

jest.mock('electron');
jest.mock('../system/text-file-service');

const mockGetTextFile = jest.mocked(getTextFile);

describe('import-service', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    jest.mocked(app.getPath).mockReturnValue('test-documents');
  });

  it('should read wc-export.json from the documents directory', async () => {
    const content = '{"type":"WCE","version":"0.2.4-alpha","data":{}}';
    mockGetTextFile.mockResolvedValue(content);

    await expect(importFromFile()).resolves.toEqual(content);

    expect(mockGetTextFile).toHaveBeenCalledWith(join('test-documents', 'wc-export.json'));
  });
});
