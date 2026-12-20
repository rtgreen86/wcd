import { ipcMain } from 'electron';
import Model from '../models/Model';

import Handler from './Handler';
import CheckHasPinHandler from './CheckHasPinHandler';
import PinHandler from './PinHandler';
import ProtectionHandler from './ProtectionHandler';

export function subscribeHandlers(model: Model) {
  const handlers = Handler.CreateChain([
    new CheckHasPinHandler(),
    new ProtectionHandler(model),
    new PinHandler(),
  ]);

  ipcMain.handle('ipc-request', (event, request) => handlers.execute(request));
}
