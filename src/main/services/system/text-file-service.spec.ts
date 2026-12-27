import { jest } from '@jest/globals';
import { readFile, writeFile } from 'node:fs/promises';
import { getTextFile, putTextFile } from './text-file-service';

jest.mock('node:fs/promises');

describe('text-file-service', () => {
  const file = 'wcd-test-file.json';
  const content = 'Hello, world!';

  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('should save text file with utf8 encoding', async () => {
    await putTextFile(file, content);
    expect(writeFile).toHaveBeenCalledWith(file, content, 'utf8');
  });

  it('should load text file with utf8 encoding', async () => {
    jest.mocked(readFile).mockResolvedValue(content);
    const actual = await getTextFile(file);
    expect(actual).toBe(content);
    expect(readFile).toHaveBeenCalledWith(file, 'utf8');
  });
});
