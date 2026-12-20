import { app, ipcMain, IpcMainInvokeEvent } from 'electron';
import Model from '../models/Model';
import { subscribeHandlers } from '../handlers/subscription';
import { subscribe } from '../handlers3/subscribe';
import type { InvokeChannels } from '@shared/types/ipc';

import { Handler } from './Handler';
import { ProtectionController } from './ProtectionController';
import { ExportController } from './ExportController';
import { ImportController } from './ImportController';

function handle<K extends keyof InvokeChannels>(
  channel: K,
  fn: (
    event: IpcMainInvokeEvent,
    ...args: InvokeChannels[K]['args']
  ) => Promise<InvokeChannels[K]['result']>) {
  ipcMain.handle(channel, (e, ...args) => fn(e, ...(args as InvokeChannels[K]['args'])));
}

const exportChain = Handler.chain([
  new ProtectionController(),
  new ExportController(),
]);


const importChain = Handler.chain([
  new ImportController(),
]);

export function init(model: Model) {
  ipcMain.handle('show-about', () => app.showAboutPanel());
  ipcMain.handle('get-system-locale', () => app.getLocale());
  handle('data:export', (e, payload) => exportChain.handle(payload));
  handle('data:import', (e) => importChain.handle());
  subscribeHandlers(model);
  subscribe(model);
}
