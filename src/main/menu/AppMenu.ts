import { Menu } from 'electron';

const isMac = process.platform === 'darwin';

const menu = Menu.buildFromTemplate([
  ...(isMac ? [{ role: 'appMenu' as const }] : []),
  {
    role: 'fileMenu',
    submenu: [
      { id: 'export', label: 'Export', accelerator: 'CommandOrControl+Alt+E', enabled: false },
      { id: 'import', label: 'Import', accelerator: 'CommandOrControl+Alt+I', enabled: false },
      { type: 'separator' },
      isMac ? { role: 'close' } : { role: 'quit' }
    ]
  },
  { role: 'viewMenu' },
]);

export class AppMenu {
  static handleSignIn() {
    const menu = Menu.getApplicationMenu();
    if (menu) {
      const exportItem = menu.getMenuItemById('export');
      const importItem = menu.getMenuItemById('import');
      if (exportItem) exportItem.enabled = true;
      if (importItem) importItem.enabled = true;
    }
  }

  static handleSignOut() {
    const menu = Menu.getApplicationMenu();
    if (menu) {
      const exportItem = menu.getMenuItemById('export');
      const importItem = menu.getMenuItemById('import');
      if (exportItem) exportItem.enabled = false;
      if (importItem) importItem.enabled = false;
    }
  }
}

Menu.setApplicationMenu(menu);

export default AppMenu;
