import type {
  IpcRequestMap,
  IpcRequestType,
  IpcResponseFor,
  V1IpcRequest,
  V1IpcResponse,
  ExportDataPayload,
  InvokeChannels
} from '@shared/types/ipc';

const { contextBridge, ipcRenderer } = require('electron');

function invoke<K extends keyof InvokeChannels>(
  channel: K,
  ...args: InvokeChannels[K]['args']
): Promise<InvokeChannels[K]['result']> {
  return ipcRenderer.invoke(channel, ...args);
}

/**
 * Единая IPC-поверхность (R2/KTD1): единственный экспонируемый объект — `window.electronAPI`.
 * Явные сигнатуры из контракта `src/shared/types/ipc.ts` (R4a); производный тип поверхности
 * `ElectronAPI` экспортируется для Window-расширения в `electron-api.d.ts` (KTD5).
 */
const electronAPI = {
  async dispatch<T extends IpcRequestType>(request: {
    type: T;
    payload: IpcRequestMap[T];
  }): Promise<IpcResponseFor<T>> {
    try {
      return await ipcRenderer.invoke('ipc-dispatch', request);
    } catch (error) {
      // KTD7: resolved-fail передаёт только `message`; объект ошибки, дошедший как rejection,
      // в fail-payload не оборачивается. У остальных методов catch нет — их rejection'ы
      // уходят в renderer как есть (Electron восстанавливает `Error`, message/stack сохраняются).
      const message = error instanceof Error ? error.message : String(error);
      return {
        type: request.type,
        status: 'fail',
        payload: { message },
      } as IpcResponseFor<T>;
    }
  },

  getSystemLocale(): Promise<string> {
    return ipcRenderer.invoke('get-system-locale');
  },

  /** @deprecated Не используется renderer (KTD8/U6); канал `show-about` и его регистрация в main не меняются — удаление отдельным решением, см. doc/infrastructure/electron-api.md. */
  showAbout(): Promise<void> {
    return ipcRenderer.invoke('show-about');
  },

  exportData(payload: ExportDataPayload) {
    return invoke('data:export', payload);
  },

  importData() {
    return invoke('data:import');
  },

  // v1-контракт включён как есть (KTD4); миграция на типизированные запросы v3 — отдельная задача (Q2).
  ipcRequest(request: V1IpcRequest): Promise<V1IpcResponse> {
    return ipcRenderer.invoke('ipc-request', request);
  },
};

export type ElectronAPI = typeof electronAPI;

contextBridge.exposeInMainWorld('electronAPI', electronAPI);
