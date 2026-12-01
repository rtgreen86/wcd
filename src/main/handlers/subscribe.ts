import { ipcMain } from "electron";
import Model from "../models/Model";
import { IpcRequest } from "@shared/ipc-types";
import { Handler } from "@shared/infra/Handler";
import { InitHandler } from "../handlers/InitHandler";

export function subscribe(model: Model) {
  const handlers = Handler.chain([
    new InitHandler(model),
  ]);

  ipcMain.handle("ipc-dispatch", (event, request: IpcRequest) => {
    return handlers.handle(request);
  });
}

