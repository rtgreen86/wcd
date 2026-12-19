import { app } from 'electron';
import path from 'node:path';

export function buildExportPath(filename: string) {
  return path.join(app.getPath('documents'), path.basename(filename));
}
