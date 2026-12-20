export {}; // делает файл модулем (KTD5)

declare global {
  interface Window {
    electronAPI: import('./preload').ElectronAPI,
  }
}
