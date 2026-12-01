import Handler from "../../main/handlers/Handler";
import { IpcRequest, IpcResponse } from "@shared/ipc-types";

export default class UnsupportedHandler extends Handler<IpcRequest, IpcResponse> {
  async handleEndOfChain(request: IpcRequest): Promise<IpcResponse> {
    throw new Error(`Unsupported request type ${request.endpoint}.`);
  }
}

