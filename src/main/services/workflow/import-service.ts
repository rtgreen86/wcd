import path from 'node:path';
import { app } from 'electron';
import { getTextFile } from '../system/text-file-service';

/**
 * Импорт данных приложения из файла (план `doc/planes/done/2026-12-19-export.md`).
 *
 * Путь вызывающей стороне задать нельзя: имя файла — константа внутри сервиса,
 * базовая директория (`Documents`) берётся из Electron API (`app.getPath('documents')`),
 * а не из переменной окружения. Возможность выбора пути пользователем —
 * отдельная задача (см. «Follow Ups» плана). Константа намеренно дублируется
 * из `export-service.ts` (решение Q6). Операции с файловой системой делегируются
 * системному сервису `text-file-service.ts`.
 */
const EXPORT_FILE_NAME = 'wc-export.json';

function buildImportPath(): string {
  return path.join(app.getPath('documents'), EXPORT_FILE_NAME);
}

/** Читает содержимое файла экспорта и возвращает его как строку. */
export async function importFromFile(): Promise<string> {
  return getTextFile(buildImportPath());
}
