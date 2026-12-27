import { jest } from '@jest/globals';
import type { FailedResult, ImportResult } from '@shared/types/ipc';
import * as importService from '../services/workflow/import-service';
import { ImportController } from './ImportController';

jest.mock('../services/workflow/import-service');

const mockImportFromFile = jest.mocked(importService.importFromFile);

describe('ImportController', () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('should read the export file and return its content', async () => {
    const content = '{"type":"WCE","version":"0.2.4-alpha","data":{"2026-12-19":["red"]}}';
    mockImportFromFile.mockResolvedValue(content);

    await expect(new ImportController().handle(undefined))
      .resolves.toEqual<ImportResult>({ success: true, data: content });
    expect(mockImportFromFile).toHaveBeenCalledTimes(1);
  });

  it('should catch operational errors and return them as a failed result', async () => {
    mockImportFromFile.mockRejectedValue(new Error('ENOENT: no such file'));

    await expect(new ImportController().handle(undefined))
      .resolves.toEqual<FailedResult>({ success: false, message: 'ENOENT: no such file' });
  });

  it('should stringify non-Error rejections into the message', async () => {
    mockImportFromFile.mockRejectedValue('weird failure');

    await expect(new ImportController().handle(undefined))
      .resolves.toEqual<FailedResult>({ success: false, message: 'weird failure' });
  });
});
