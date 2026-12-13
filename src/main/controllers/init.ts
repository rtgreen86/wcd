import { app, ipcMain } from 'electron';
import Model from '../models/Model';
import { subscribeHandlers } from '../handlers/subscription';
import { subscribe } from '../handlers3/subscribe';

export function init(model: Model) {
  ipcMain.handle('show-about', () => app.showAboutPanel());
  ipcMain.handle('get-system-locale', () => app.getLocale());
  subscribeHandlers(model);
  subscribe(model);
}
