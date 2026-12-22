import { app, ipcMain } from 'electron';
import updaterPkg from 'electron-updater';
import { appState } from './state';
import { showCustomNotification } from './systemHandlers';
import { compareVersions } from './pluginManager';
import { et } from '../i18n';

const { autoUpdater } = updaterPkg;

function sendToMain(channel: string, ...args: unknown[]): void {
  const mw = appState.mainWindow;
  if (mw && !mw.isDestroyed()) {
    mw.webContents.send(channel, ...args);
  }
}

export function initUpdater() {
  ipcMain.handle('check-updates', async () => {
    if (!app.isPackaged) return { status: 'dev' };
    try {
      const result = await autoUpdater.checkForUpdates();
      if (result && compareVersions(result.updateInfo.version, app.getVersion()) > 0) {
        return { status: 'available', version: result.updateInfo.version };
      }
      return { status: 'latest' };
    } catch {
      return { status: 'error' };
    }
  });

  ipcMain.on('download-update', () => {
    if (!app.isPackaged) return;
    autoUpdater.downloadUpdate().catch((err) => {
      sendToMain('update-error', err?.message || 'Update download error');
    });
  });

  ipcMain.on('install-update', () => {
    if (!app.isPackaged) return;
    appState.isQuitting = true;
    autoUpdater.quitAndInstall(true, true);
  });
}

export function startAutoUpdaterConfig() {
  if (app.isPackaged) {
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.on('update-available', (info) => {
      sendToMain('update-available', info);
      showCustomNotification(et('updateAvailableTitle'), et('updateAvailableBody', { version: info.version }));
    });
    autoUpdater.on('download-progress', (progress) => {
      sendToMain('download-progress', progress);
    });
    autoUpdater.on('update-downloaded', (info) => {
      sendToMain('update-downloaded', info);
    });
    autoUpdater.on('error', (err) => {
      sendToMain('update-error', err?.message || 'Update error');
    });
    setTimeout(() => {
      autoUpdater.checkForUpdates().catch(() => {
        // Ignore background startup update check failures
      });
    }, 3500);
  }
}
