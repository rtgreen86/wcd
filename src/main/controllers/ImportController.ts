import type { ImportResult, FailedResult } from '@shared/types/ipc';
import { Handler } from './Handler';

export class ImportController<
  REQUEST extends void,
> extends Handler<REQUEST, Promise<ImportResult> | Promise<FailedResult>> {
  handle(request: REQUEST): Promise<ImportResult> | Promise<FailedResult> {
    console.log('Import was called');
    return Promise.resolve({ success: true, data: "{}" });
  }
}
