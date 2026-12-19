export {}; // делает файл модулем (KTD5)

declare global {
  interface Window {
    electronAPI: import('./preload').ElectronAPI;
    /** @deprecated удалить после миграции renderer (план `2026-12-16-renderer-services-layer.md`); Q10 правило 2. */
    electronAPI2: import('../shared/types/ipc').ElectronAPI2;
  }
}
