const { contextBridge, ipcRenderer } = require('electron');

const electronApi = {
  dispatch: (request: any) => ipcRenderer.invoke('ipc-dispatch', request),
  getSystemLocale: () => ipcRenderer.invoke('get-system-locale'),

  // @ts-ignore
  ipcRequest: (request: any) => ipcRenderer.invoke('ipc-request', request), // @ts-ignore
  showAbout: () => ipcRenderer.invoke('show-about'),
};

const electronApi2 = {
  dispatch: (request: any) => ipcRenderer.invoke('ipc-dispatch', request),
  export: () => ipcRenderer.invoke('ipc-request', { endpoint: 'data:export' }),
};

const electronApi3 = {
  dispatch: (request: any) => ipcRenderer.invoke('ipc-dispatch', request),
};

contextBridge.exposeInMainWorld('electronAPI', electronApi);
contextBridge.exposeInMainWorld('electronAPI2', electronApi2);
contextBridge.exposeInMainWorld('electronAPI3', electronApi3);
