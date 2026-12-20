import type { ExportDataPayload, SuccessResult, FailedResult } from '@shared/types/ipc';
import { Handler } from './Handler';

export class ExportController<
  REQUEST extends ExportDataPayload,
> extends Handler<REQUEST, Promise<SuccessResult> | Promise<FailedResult>> {
  handle(request: REQUEST): Promise<SuccessResult> | Promise<FailedResult> {
    console.log('Export was called with ', request.data);
    return Promise.resolve({ success: true as const });
  }
}
