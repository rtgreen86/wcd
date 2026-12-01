import { ipcMain } from "electron";
import { Pipeline } from "@shared/infrastructure";

import Handler from "./Handler";
import { CheckHasPinHandler } from "./CheckHasPinHandler";
import { PinHandler } from "./PinHandler";
import { ProtectionHandler } from "./ProtectionHandler";
import { ExportHandler } from "./ExportHandler";
import { IpcRequest } from "@shared/ipc-types";

export function subscribe() {
  const handlers = Handler.CreateChain<IpcRequest, any>([
    new CheckHasPinHandler(),
    new ProtectionHandler(),
    new PinHandler(),
  ]);

  if (handlers) {
    ipcMain.handle("ipc-request", (event, request: IpcRequest) => handlers.execute(request));
  }

  const pipeline = new Pipeline<IpcRequest, void>([
    new ExportHandler(),
  ]);

  ipcMain.handle("ipc-request-2", (event, request: IpcRequest) => pipeline.execute(request));
}
