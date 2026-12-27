import type { ExportDataPayload, SuccessResult, FailedResult } from '@shared/types/ipc';
import { exportToFile } from '../services/workflow/export-service';
import { Handler } from './Handler';

/**
 * Контроллер канала `data:export`: принимает `{ token, data }` (`data` — готовая
 * сериализованная строка JSON-конверта) и записывает её в файл экспорта.
 *
 * Соглашение об ошибках (план `doc/planes/done/2026-12-19-export.md`, см. также комментарий
 * в `src/shared/types/ipc.ts`): контроллер ловит ожидаемые исключения операционного слоя
 * и возвращает `{ success: false, message }`; бросить исключение наружу — только ошибка
 * программиста (например, запрос не в свою цепочку).
 */
export class ExportController<
  REQUEST extends ExportDataPayload,
> extends Handler<REQUEST, Promise<SuccessResult | FailedResult>> {
  async handle(request: REQUEST): Promise<SuccessResult | FailedResult> {
    try {
      await exportToFile(request.data);
      return { success: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return { success: false, message };
    }
  }
}
