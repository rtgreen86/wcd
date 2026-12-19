import { readFile, writeFile } from 'node:fs/promises';

export function getTextFile(filename: string): Promise<string> {
  return readFile(filename, 'utf8');
}

export async function putTextFile(filename: string, content: string) {
  await writeFile(filename, content, 'utf8');
}
