import type { ImportResult, FailedResult } from '@shared/types/ipc';
import { importFromFile } from '../services/workflow/import-service';
import { Handler } from './Handler';

/**
 * Контроллер канала `data:import`: читает файл экспорта и возвращает его содержимое
 * в `{ success: true, data }`. Разбор и минимальная валидация JSON — на стороне renderer
 * (`ImportContainer`); контроллер отвечает только за чтение файла.
 *
 * Соглашение об ошибках (план `doc/planes/done/2026-12-19-export.md`, см. также комментарий
 * в `src/shared/types/ipc.ts`): контроллер ловит ожидаемые исключения операционного слоя
 * и возвращает `{ success: false, message }`; бросить исключение наружу — только ошибка
 * программиста (например, запрос не в свою цепочку).
 */
export class ImportController<
  REQUEST extends void,
> extends Handler<REQUEST, Promise<ImportResult | FailedResult>> {
  async handle(request: REQUEST): Promise<ImportResult | FailedResult> {
    try {
      const data = await importFromFile();
      return { success: true, data };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return { success: false, message };
    }
  }
}
