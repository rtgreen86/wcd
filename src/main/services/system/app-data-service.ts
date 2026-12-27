import { app } from 'electron';
import path from 'node:path';
import * as TextFileService from './text-file-service';
import * as EncryptedFileService from './encrypted-file-service';

export function getAppDataTextFile(filename: string): Promise<string> {
  return TextFileService.getTextFile(buildAppDataPath(filename));
}

export function putAppDataTextFile(filename: string, content: string) {
  return TextFileService.putTextFile(buildAppDataPath(filename), content);
}

export function getAppDataEncryptedFile(
  filename: string,
  hexKey: string,
): Promise<string> {
  return EncryptedFileService.getEncryptedFile(
    buildAppDataPath(filename),
    hexKey,
  );
}

export function putAppDataEncryptedFile(
  filename: string,
  hexKey: string,
  content: string,
) {
  return EncryptedFileService.putEncryptedFile(
    buildAppDataPath(filename),
    hexKey,
    content,
  );
}

export function buildAppDataPath(filename: string) {
  return path.join(app.getPath('userData'), `wcd-${path.basename(filename)}`);
}
