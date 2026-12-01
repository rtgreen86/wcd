export interface IpcRequestMap {
  'app:init': { locale: string };
  'auth:get-token': { pin: string | null };
  'auth:dispose-token': { token: string };
  'auth:change-pin': { oldPin: string | null; newPin: string | null };
  'auth:sign-in': { token: string };
  'auth:sign-out': {};
  'data:get': { token: string; key: string };
  'data:put': { token: string; key: string; content: string };
  'data:export': { token: string; key: string; content: string };
  'data:import': { token: string; key: string; content: string };
  'data:wipe': { token: string; key: string; pin: string | null };
  'auth:put:pin': { pin: string | null; newPin: string | null };
  'auth:put:remove-pin': { pin: string | null };
  'auth:get:check-has-pin': {};
}

export interface IpcResponseMap {
  'app:init': { protected: boolean; encryptionsSupported: boolean };
  'auth:get-token': { token: string };
  'auth:dispose-token': void;
  'auth:change-pin': void;
  'auth:sign-in': { token: string };
  'auth:sign-out': void;
  'data:get': { content: string };
  'data:put': void;
  'data:export': void;
  'data:import': { content: string };
  'data:wipe': void;
  'auth:put:pin': { success: boolean };
  'auth:put:remove-pin': { success: boolean };
  'auth:get:check-has-pin': { hasPin: boolean };
}

export type IpcRequestType = keyof IpcRequestMap;

export type IpcRequest = {
  [K in IpcRequestType]: { endpoint: K; payload: IpcRequestMap[K] };
}[IpcRequestType];

export type IpcResponse = {
  [K in IpcRequestType]:
    | { endpoint: K; status: 'success'; payload: IpcResponseMap[K] }
    | { endpoint: K; status: 'fail'; payload: { message: string; error?: Error } };
}[IpcRequestType];

export type IpcRequestFor<T extends IpcRequestType> = Extract<IpcRequest, { endpoint: T }>;

export type IpcResponseFor<T extends IpcRequestType> = Extract<IpcResponse, { endpoint: T }>;

export interface ElectronAPI {
  dispatch<T extends IpcRequestType>(request: IpcRequestFor<T>): Promise<IpcResponseFor<T>>;
  getSystemLocale(): string;
}

declare global {
  interface Window {
    electronAPI: ElectronAPI;
    electronAPI2: any;
    electronAPI3: any;
  }
}
