import { jest } from '@jest/globals';
import { app } from 'electron';
import { join } from 'node:path';
import { buildExportPath } from './helpers';

jest.mock('electron');

describe('helpers', () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  describe('buildExportPath', () => {
    beforeEach(() => {
      jest.mocked(app.getPath).mockReturnValue('test-documents');
    });

    it.each([
      ['Calendar.json', join('test-documents', 'Calendar.json')],
      ['./Calendar.json', join('test-documents', 'Calendar.json')],
      ['test-folder/Calendar.json', join('test-documents', 'Calendar.json')],
      ['test-folder/../Calendar.json', join('test-documents', 'Calendar.json')],
    ])('should resolve %s', (input, expected) => {
      expect(buildExportPath(input)).toEqual(expected);
    });
  });
});
