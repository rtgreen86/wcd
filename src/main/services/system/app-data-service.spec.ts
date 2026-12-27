import { jest } from '@jest/globals';
import { app } from 'electron';
import path, { join } from 'node:path';
import * as CONST from '@main/CONST';
import * as TextFileService from './text-file-service';
import * as EncryptedFileService from './encrypted-file-service';
import {
  getAppDataTextFile,
  putAppDataTextFile,
  getAppDataEncryptedFile,
  putAppDataEncryptedFile,
  buildAppDataPath,
} from './app-data-service';

jest.mock('electron');
jest.mock('./text-file-service');
jest.mock('./encrypted-file-service');

describe('app-data-service', () => {
  const testContent = 'Hello, world!';
  const hexKey = '0'.repeat(CONST.FS_ENCRYPTION_KEY_SIZE / 2);

  beforeEach(() => {
    jest.resetAllMocks();
    jest.mocked(app.getPath).mockReturnValue('test-app-data');
  });

  describe('text file', () => {
    it('should save and load test content from file', async () => {
      const testFile = 'test.json';
      const expectedPath = path.join('test-app-data', `wcd-${testFile}`);

      await putAppDataTextFile(testFile, testContent);
      expect(TextFileService.putTextFile).toHaveBeenCalledWith(
        expectedPath,
        testContent,
      );

      jest.mocked(TextFileService.getTextFile).mockResolvedValue(testContent);
      const actual = await getAppDataTextFile(testFile);
      expect(actual).toBe(testContent);
      expect(TextFileService.getTextFile).toHaveBeenCalledWith(expectedPath);
    });
  });

  describe('encrypted file', () => {
    it('should save and load test content from file', async () => {
      const testFile = 'test.json.enc';
      const expectedPath = path.join('test-app-data', `wcd-${testFile}`);

      await putAppDataEncryptedFile(testFile, hexKey, testContent);
      expect(EncryptedFileService.putEncryptedFile).toHaveBeenCalledWith(
        expectedPath,
        hexKey,
        testContent,
      );

      jest
        .mocked(EncryptedFileService.getEncryptedFile)
        .mockResolvedValue(testContent);
      const actual = await getAppDataEncryptedFile(testFile, hexKey);
      expect(actual).toBe(testContent);
      expect(EncryptedFileService.getEncryptedFile).toHaveBeenCalledWith(
        expectedPath,
        hexKey,
      );
    });
  });

  describe('buildAppDataPath', () => {
    it.each([
      ['test-file.json', join('test-app-data', 'wcd-test-file.json')],
      ['./test-file.json', join('test-app-data', 'wcd-test-file.json')],
      [
        'test-folder/test-file.json',
        join('test-app-data', 'wcd-test-file.json'),
      ],
      [
        'test-folder/../test-file.json',
        join('test-app-data', 'wcd-test-file.json'),
      ],
    ])('should resolve %s', (input, expected) => {
      expect(buildAppDataPath(input)).toEqual(expected);
    });
  });
});
