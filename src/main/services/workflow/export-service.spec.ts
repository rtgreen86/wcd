import { jest } from '@jest/globals';
import { app } from 'electron';
import { join } from 'node:path';
import { putTextFile } from '../system/text-file-service';
import { exportToFile } from './export-service';

jest.mock('electron');
jest.mock('../system/text-file-service');

const mockPutTextFile = jest.mocked(putTextFile);

describe('export-service', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    jest.mocked(app.getPath).mockReturnValue('test-documents');
  });

  it('should write content to wc-export.json in the documents directory', async () => {
    mockPutTextFile.mockResolvedValue(undefined);

    await exportToFile('{"type":"WCE","version":"0.2.4-alpha","data":{}}');

    expect(mockPutTextFile).toHaveBeenCalledWith(
      join('test-documents', 'wc-export.json'),
      '{"type":"WCE","version":"0.2.4-alpha","data":{}}',
    );
  });
});
