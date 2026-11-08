import { Encryption } from './encryption/Encryption';
import { MasterKeyStorage } from './encryption/MasterKeyStorage';
import { EncryptedTextFile } from './encryption/EncryptedTextFile';
import { KeyStorage } from './encryption/types';

export function isEncryptionSupported(): boolean {
  return Encryption.isEncryptionSupported();
}

export async function isKeyExists(): Promise<boolean> {
  return MasterKeyStorage.getStorage().isKeyExists();
}

export async function getKey(): Promise<string> {
  const storage = MasterKeyStorage.getStorage();
  try {
    return storage.get().toString('hex');
  } catch (e) {
    await storage.load();
    return storage.get().toString('hex');
  }
}

class SimpleKeyStorage implements KeyStorage {
  constructor(private key: Buffer) {}
  get() { return this.key; }
}

export async function getEncryptedFile(path: string, hexKey: string): Promise<string> {
  const key = Buffer.from(hexKey, 'hex');
  const storage = new SimpleKeyStorage(key);
  const file = new EncryptedTextFile(path, storage);
  return await file.read();
}

export async function putEncryptedFile(path: string, hexKey: string, content: string): Promise<void> {
  const key = Buffer.from(hexKey, 'hex');
  const storage = new SimpleKeyStorage(key);
  const file = new EncryptedTextFile(path, storage);
  await file.write(content);
}
