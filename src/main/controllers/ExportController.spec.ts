import { jest } from '@jest/globals';
import type { ExportDataPayload, FailedResult, SuccessResult } from '@shared/types/ipc';
import * as exportService from '../services/workflow/export-service';
import { Handler } from './Handler';
import { ProtectionController } from './ProtectionController';
import { ExportController } from './ExportController';

jest.mock('../services/workflow/export-service');

const mockExportToFile = jest.mocked(exportService.exportToFile);

describe('ExportController', () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('should write payload data to the export file and report success', async () => {
    const payload: ExportDataPayload = { token: 'token', data: '{"type":"WCE"}' };
    mockExportToFile.mockResolvedValue(undefined);

    await expect(new ExportController().handle(payload)).resolves.toEqual({ success: true });
    expect(mockExportToFile).toHaveBeenCalledWith('{"type":"WCE"}');
  });

  it('should catch operational errors and return them as a failed result', async () => {
    mockExportToFile.mockRejectedValue(new Error('disk full'));

    await expect(new ExportController().handle({ token: 'token', data: '{}' }))
      .resolves.toEqual<FailedResult>({ success: false, message: 'disk full' });
  });

  it('should stringify non-Error rejections into the message', async () => {
    mockExportToFile.mockRejectedValue('weird failure');

    await expect(new ExportController().handle({ token: 'token', data: '{}' }))
      .resolves.toEqual<FailedResult>({ success: false, message: 'weird failure' });
  });

  describe('within the export chain', () => {
    const handlers: Handler<ExportDataPayload, Promise<SuccessResult | FailedResult>>[] = [
      new ProtectionController(),
      new ExportController(),
    ];

    it('should reject a null token before touching the file', async () => {
      const chain = Handler.chain(handlers);

      await expect(chain.handle({ token: null, data: '{}' }))
        .resolves.toEqual<FailedResult>({ success: false, message: 'Invalid Token' });
      expect(mockExportToFile).not.toHaveBeenCalled();
    });

    it('should export when the token is present', async () => {
      const chain = Handler.chain(handlers);

      await expect(chain.handle({ token: 'token', data: '{"type":"WCE","data":{}}' }))
        .resolves.toEqual<SuccessResult>({ success: true });
      expect(mockExportToFile).toHaveBeenCalledWith('{"type":"WCE","data":{}}');
    });
  });
});
