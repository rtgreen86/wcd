import { app, Menu } from 'electron';

const isMac = process.platform === 'darwin';
const isDebug = !app.isPackaged;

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
  ...(isDebug ? [{ role: 'viewMenu' as const }] : []),
]);

export class AppMenu {
  static handleSignIn() {
    const menu = Menu.getApplicationMenu();
    // menu.getMenuItemById('export').enabled = true;
    // menu.getMenuItemById('import').enabled = true;
  }

  static handleSignOut() {
    const menu = Menu.getApplicationMenu();
    // menu.getMenuItemById('export').enabled = false;
    // menu.getMenuItemById('import').enabled = false;
  }
}

Menu.setApplicationMenu(menu);
// else Menu.setApplicationMenu(null);

export default AppMenu;
