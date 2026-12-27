import { jest } from '@jest/globals';
import type { ExportDataPayload, FailedResult, ImportResult, SuccessResult } from '@shared/types/ipc';
import { exportData, importData } from './data-service';

type ExportDataFn = (payload: ExportDataPayload) => Promise<SuccessResult | FailedResult>;
type ImportDataFn = () => Promise<ImportResult>;

const electronAPIMock: {
  exportData: jest.Mock<ExportDataFn>;
  importData: jest.Mock<ImportDataFn>;
} = {
  exportData: jest.fn(),
  importData: jest.fn(),
};

describe('data-service', () => {
  beforeAll(() => {
    // Типизация `window.electronAPI` приходит из d.ts preload-слоя; в тесте подменяем
    // реализацию объекта целиком.
    Object.defineProperty(window, 'electronAPI', {
      value: electronAPIMock,
      configurable: true,
      writable: true,
    });
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('exportData', () => {
    it('should pass the payload through to window.electronAPI.exportData', async () => {
      const payload: ExportDataPayload = { token: 'token', data: '{"type":"WCE"}' };
      electronAPIMock.exportData.mockResolvedValue({ success: true } as SuccessResult);

      await expect(exportData(payload)).resolves.toEqual({ success: true });
      expect(electronAPIMock.exportData).toHaveBeenCalledWith(payload);
    });

    it('should propagate a failed result', async () => {
      const payload: ExportDataPayload = { token: null, data: '{}' };
      electronAPIMock.exportData.mockResolvedValue({ success: false, message: 'Invalid Token' } as FailedResult);

      await expect(exportData(payload)).resolves.toEqual({ success: false, message: 'Invalid Token' });
    });
  });

  describe('importData', () => {
    it('should call window.electronAPI.importData and return its result', async () => {
      const content = '{"type":"WCE","version":"0.2.4-alpha","data":{}}';
      electronAPIMock.importData.mockResolvedValue({ success: true, data: content } as ImportResult);

      await expect(importData()).resolves.toEqual({ success: true, data: content });
      expect(electronAPIMock.importData).toHaveBeenCalledTimes(1);
    });
  });
});
