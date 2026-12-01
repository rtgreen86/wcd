import keytar from 'keytar';
import * as CONST from './LegacyConst';


export async function getSecret(key: string): Promise<string> {
  const secret = await keytar.getPassword(CONST.SECURE_STORAGE_SERVICE, key);
  if (secret === null) {
    throw new Error(`Secret not found for key: ${key}`);
  }
  return secret;
}

export async function putSecret(key: string, content: string) {
  await keytar.setPassword(CONST.SECURE_STORAGE_SERVICE, key, content);
}

export async function removeSecret(key: string) {
  await keytar.deletePassword(CONST.SECURE_STORAGE_SERVICE, key);
}
