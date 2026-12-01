import { unlink, access, constants } from 'node:fs/promises';
import { BinaryFile } from './BinaryFile';
import { File } from './File';
import { TextFile } from './TextFile';

export * from './BinaryFile';
export * from './Directories';
export * from './File';
export * from './TextFile';
export type { ReadonlyFile, WriteableFile } from './types';

export const canRead = async (path: string) => {
  try {
    await access(path, constants.R_OK);
    return true;
  } catch {
    return false;
  }
};

export const canWrite = async (path: string) => {
  try {
    await access(path, constants.W_OK);
    return true;
  } catch {
    return false;
  }
};

export const getBinnaryFile = async (path: string) => new BinaryFile(path).read();
export const getTextFile = async (path: string) => new TextFile(path).read();
export const putBinnaryFile = async (path: string, content: Buffer) => new BinaryFile(path).write(content);
export const putTextFile = async (path: string, content: string) => new TextFile(path).write(content);
export const removeFile = async (path: string) => unlink(path);
