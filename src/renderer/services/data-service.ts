import { ExportDataPayload } from '@shared/types/ipc';

export function exportData(payload: ExportDataPayload) {
  return window.electronAPI.exportData(payload)
}

export function importData() {
  return window.electronAPI.importData();
}
