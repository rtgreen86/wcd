export type IpcPayload = {
  strings?: Record<string, string>,
  numbers?: Record<string, number>,
  flags?: Record<string, boolean>,
  data?: Record<string, unknown>
}

export type IpcRequest = {
  endpoint: string,
  payload?: IpcPayload,
};

export type IpcResponse = {
  endpoint: string,
  status: 'success' | 'fail',
  payload?: any,
}

declare global {
  namespace electronAPI {
    export type IpcPayload = typeof IpcPayload;
    export type IpcRequest = typeof IpcRequest;
    export type IpcResponse = typeof IpcResponse;
  }

  interface Window {
    electronAPI: {
      ipcRequest: (request: IpcRequest) => Promise<IpcResponse>;
      dispatch: (request: any) => Promise<any>;
      getSystemLocale: () => Promise<string>;
    };
    electronAPI2: any;
    electronAPI3: any;
  }
}