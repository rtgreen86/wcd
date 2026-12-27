import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import * as CONST from '@main/CONST';
import { getEncryptedFile, putEncryptedFile } from './encrypted-file-service';

describe('encrypted-file-service', () => {
  const encryptedFile = 'encrypted-file.enc';
  const hexKey = '0'.repeat(CONST.FS_ENCRYPTION_KEY_SIZE / 2);

  let tempDir: string;

  beforeAll(async () => {
    tempDir = await mkdtemp(path.join(os.tmpdir(), 'wcd-'));
  });

  afterAll(async () => {
    await rm(tempDir, { recursive: true });
  });

  it('should save and load encrypted content', async () => {
    const testContent = 'Hello, world!';
    const file = path.join(tempDir, encryptedFile);
    await putEncryptedFile(file, hexKey, testContent);
    const actual = await getEncryptedFile(file, hexKey);
    expect(actual).toBe(testContent);
  });

  it('should save and load long encrypted content', async () => {
    // длиннее размера буфера потоков: проверка чтения несколькими чанками
    const testContent = 'Lorem ipsum dolor sit amet. '.repeat(5_000);
    const file = path.join(tempDir, 'long-encrypted-file.enc');
    await putEncryptedFile(file, hexKey, testContent);
    const actual = await getEncryptedFile(file, hexKey);
    expect(actual).toBe(testContent);
  });
});
