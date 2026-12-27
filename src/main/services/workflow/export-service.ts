import path from 'node:path';
import { app } from 'electron';
import { putTextFile } from '../system/text-file-service';

/**
 * Экспорт данных приложения в файл (план `doc/planes/done/2026-12-19-export.md`).
 *
 * Путь вызывающей стороне задать нельзя: имя файла — константа внутри сервиса,
 * базовая директория (`Documents`) берётся из Electron API (`app.getPath('documents')`),
 * а не из переменной окружения. Возможность выбора пути пользователем —
 * отдельная задача (см. «Follow Ups» плана). Константа намеренно дублируется
 * в `import-service.ts` (решение Q6). Операции с файловой системой делегируются
 * системному сервису `text-file-service.ts`.
 */
const EXPORT_FILE_NAME = 'wc-export.json';

function buildExportPath(): string {
  return path.join(app.getPath('documents'), EXPORT_FILE_NAME);
}

/** Записывает сериализованный JSON-контент в файл экспорта. */
export async function exportToFile(content: string): Promise<void> {
  await putTextFile(buildExportPath(), content);
}
