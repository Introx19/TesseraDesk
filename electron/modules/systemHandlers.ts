import { app, BrowserWindow, ipcMain, globalShortcut, dialog, screen, Tray, Menu, nativeImage, shell } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import type { FileFilter, ShortcutsConfig } from '../../src/types/global';
import { appState } from './state';
import { openToolWin } from './windowManager';
import { takeScreenshot, scheduleDelayedScreenshot } from './screenshotManager';
import { allowMediaFilePath, isAllowedMediaPath, isSafeExternalUrl } from './pathGuards';
import { isWallpaperWindow } from './wallpaperManager';
import { et } from '../i18n';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function showCustomNotification(title: string, body: string, image?: string) {
  if (typeof title !== 'string' || typeof body !== 'string') return;

  const primaryDisplay = screen.getPrimaryDisplay();
  const { width, height } = primaryDisplay.workAreaSize;
  const { x, y } = primaryDisplay.workArea;

  const winWidth = 320;
  const winHeight = image ? 220 : 110;

  const padding = 20;
  const verticalOffset = appState.notificationWins.length * (winHeight + 10);
  const clampedY = Math.max(y, y + height - winHeight - padding - verticalOffset);

  const notifWin = new BrowserWindow({
    width: winWidth,
    height: winHeight,
    x: x + width - winWidth - padding,
    y: clampedY,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    focusable: false,
    resizable: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.mjs'),
      contextIsolation: true,
    }
  });

  notifWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  appState.notificationWins.push(notifWin);
  appState.notifDataMap.set(notifWin.id, { title, body, image });

  const encodedTitle = encodeURIComponent(title);
  const encodedBody = encodeURIComponent(body);

  if (process.env.VITE_DEV_SERVER_URL) {
    notifWin.loadURL(`${process.env.VITE_DEV_SERVER_URL}#/notification?title=${encodedTitle}&body=${encodedBody}`);
  } else {
    notifWin.loadFile(path.join(process.env.DIST as string, 'index.html'), { hash: `/notification?title=${encodedTitle}&body=${encodedBody}` });
  }

  notifWin.webContents.once('did-finish-load', () => {
    if (!notifWin.isDestroyed() && image) {
      notifWin.webContents.send('notification-data', { title, body, image });
    }
  });

  const autoCloseTimer = setTimeout(() => {
    if (!notifWin.isDestroyed()) {
      notifWin.close();
    }
  }, 6000);

  notifWin.on('closed', () => {
    clearTimeout(autoCloseTimer);
    appState.notifDataMap.delete(notifWin.id);
    appState.notificationWins = appState.notificationWins.filter(w => w !== notifWin);
  });
}

let currentShortcuts: Partial<ShortcutsConfig> = {};
let currentScreenshotDelay = 0;
let tray: Tray | null = null;

export function initSystemHandlers(onBeforeRelaunch?: (forceDestroyWindows?: boolean) => void) {
  ipcMain.handle('get-app-version', () => {
    try {
      const pkgPath = path.join(app.getAppPath(), 'package.json');
      if (fs.existsSync(pkgPath)) {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
        if (typeof pkg.version === 'string' && pkg.version.trim()) {
          return pkg.version.trim();
        }
      }
    } catch {
      // Fallback to Electron's app.getVersion()
    }
    return app.getVersion();
  });

  // Полный перезапуск приложения после восстановления бэкапа: открытые отдельные окна держат старое состояние
  // и могли бы перезаписать восстановленные данные
  ipcMain.on('relaunch-app', () => {
    // Флаг «реальный выход»: иначе главное окно при закрытии только прячется в трей
    onBeforeRelaunch?.(true);
    appState.isQuitting = true;
    app.relaunch();
    app.exit(0);
  });

  ipcMain.handle('kill-port', async (_event, port: number) => {
    const portNum = Number(port);
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
      return { success: false, message: et('portInvalid') };
    }
    return new Promise((resolve) => {
      execFile('netstat', ['-ano'], (error, stdout) => {
        if (error || !stdout) {
          return resolve({ success: false, message: et('portFree', { port: portNum }) });
        }

        const lines = stdout.trim().split(/\r?\n/);
        const targetLine = lines.find((line) => {
          const parts = line.trim().split(/\s+/);
          return (
            parts.length >= 4 &&
            Boolean(parts[1]) &&
            parts[1].endsWith(`:${portNum}`) &&
            parts.slice(2, -1).some((p) => p.toUpperCase() === 'LISTENING')
          );
        });

        if (!targetLine) {
          return resolve({ success: false, message: et('portFree', { port: portNum }) });
        }

        const parts = targetLine.trim().split(/\s+/);
        const pid = parts[parts.length - 1];
        const pidNum = Number(pid);

        if (
          !pid ||
          !/^\d+$/.test(pid) ||
          !Number.isInteger(pidNum) ||
          pidNum === 0 ||
          pidNum === 4 ||
          pidNum === process.pid
        ) {
          return resolve({ success: false, message: et('portNoPid', { port: portNum }) });
        }

        execFile('taskkill', ['/F', '/PID', pid], (killErr, _killOut, killStderr) => {
          if (killErr) {
            return resolve({ success: false, message: et('portKillError', { pid, error: killStderr || killErr.message }) });
          }
          resolve({ success: true, message: et('portKilled', { pid }) });
        });
      });
    });
  });

  ipcMain.handle('select-file', async (_event, filters: FileFilter[]) => {
    const result = await dialog.showOpenDialog({
      properties: ['openFile'],
      filters: filters
    });
    if (!result.canceled && result.filePaths.length > 0) {
      const chosen = result.filePaths[0];
      if (isAllowedMediaPath(chosen)) {
        allowMediaFilePath(chosen, path.join(app.getPath('userData'), 'allowed-media.json'));
      }
      return chosen;
    }
    return null;
  });

  ipcMain.handle('select-folder', async () => {
    const result = await dialog.showOpenDialog({
      properties: ['openDirectory']
    });
    if (!result.canceled && result.filePaths.length > 0) {
      return result.filePaths[0];
    }
    return null;
  });

  ipcMain.on('force-resize-window', (event, width: number, height: number) => {
    if (!Number.isFinite(width) || !Number.isFinite(height)) return;
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win && !win.isDestroyed() && !isWallpaperWindow(win)) {
      win.setMinimumSize(width, height);
      win.setSize(width, height);
    }
  });

  ipcMain.on(
    'update-shortcuts',
    (
      _event,
      shortcuts: ShortcutsConfig,
      multiScreenshot: boolean,
      fastScreenshot?: boolean,
      screenshotDelay?: number,
      saveToDisk?: boolean,
      customFolder?: string | null,
      allDisplays?: boolean,
    ) => {
      currentScreenshotDelay = screenshotDelay || 0;
      if (typeof saveToDisk === 'boolean') {
        appState.currentSaveToDisk = saveToDisk;
      }
      if (customFolder !== undefined) {
        appState.currentCustomFolder = customFolder;
      }
      if (typeof allDisplays === 'boolean') {
        appState.currentAllDisplays = allDisplays;
      }

      const prevShortcuts = [
        currentShortcuts.toggleApp,
        currentShortcuts.toggleShortcuts,
        currentShortcuts.openCalc,
        currentShortcuts.openStopwatch,
        currentShortcuts.openMinitimer,
        currentShortcuts.openReminders,
        currentShortcuts.openScreenshot,
      ];
      for (const accel of prevShortcuts) {
        if (accel) {
          try {
            globalShortcut.unregister(accel);
          } catch {
            // ignore unregister errors
          }
        }
      }

      const safeRegister = (accel: string | undefined, callback: () => void) => {
        if (!accel) return;
        try {
          globalShortcut.register(accel, callback);
        } catch (err) {
          console.error(`Failed to register shortcut "${accel}":`, err);
        }
      };

      safeRegister(shortcuts.toggleApp, () => {
        const mw = appState.mainWindow;
        if (mw && !mw.isDestroyed()) {
          if (mw.isVisible()) {
            mw.hide();
          } else {
            if (mw.isMinimized()) mw.restore();
            mw.show();
            mw.focus();
          }
        }
      });

      safeRegister(shortcuts.toggleShortcuts, () => {
        const mw = appState.mainWindow;
        if (mw && !mw.isDestroyed()) {
          mw.webContents.send('toggle-global-shortcuts');
        }
      });

      safeRegister(shortcuts.openCalc, () => openToolWin('calc'));
      safeRegister(shortcuts.openStopwatch, () => openToolWin('stopwatch'));
      safeRegister(shortcuts.openMinitimer, () => openToolWin('minitimer'));
      safeRegister(shortcuts.openReminders, () => openToolWin('reminders'));

      safeRegister(shortcuts.openScreenshot, () => {
        appState.currentFastMode = fastScreenshot || false;
        if (currentScreenshotDelay > 0) {
          scheduleDelayedScreenshot(currentScreenshotDelay, multiScreenshot || false);
        } else {
          takeScreenshot(multiScreenshot || false);
        }
      });

      currentShortcuts = shortcuts;
    },
  );

  ipcMain.on('request-notification-data', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win && appState.notifDataMap.has(win.id)) {
      const data = appState.notifDataMap.get(win.id);
      if (data) {
        event.sender.send('notification-data', data);
      }
    }
  });

  ipcMain.on('show-notification', (_event, title: string, body: string, image?: string) => {
    showCustomNotification(title, body, image);
  });

  ipcMain.on('set-startup-mode', (_event, runAtStartup: boolean) => {
    app.setLoginItemSettings({
      openAtLogin: runAtStartup,
      path: process.execPath
    });
  });

  ipcMain.on('set-language', (_event, lang: unknown) => {
    if (lang === 'en' || lang === 'ru') {
      appState.language = lang;
      updateTrayMenu();
    }
  });

  ipcMain.on('open-external', (_event, url: unknown) => {
    if (isSafeExternalUrl(url)) {
      shell.openExternal(url).catch((err) => console.error('openExternal error:', err));
    }
  });
}

export function updateTrayMenu() {
  if (!tray || tray.isDestroyed()) return;
  const contextMenu = Menu.buildFromTemplate([
    {
      label: et('trayOpen'),
      click: () => {
        const mw = appState.mainWindow;
        if (mw && !mw.isDestroyed()) {
          if (mw.isMinimized()) mw.restore();
          mw.show();
          mw.focus();
        }
      },
    },
    { type: 'separator' },
    {
      label: et('trayQuit'),
      click: () => {
        appState.isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(contextMenu);
}

export function initTray() {
  const iconPath = path.join(process.env.VITE_PUBLIC || '', 'icon.png');
  const trayIcon = nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 });
  tray = new Tray(trayIcon);
  tray.setToolTip('TesseraDesk');
  updateTrayMenu();
  tray.on('click', () => {
    const mw = appState.mainWindow;
    if (mw && !mw.isDestroyed()) {
      if (mw.isMinimized()) mw.restore();
      mw.show();
      mw.focus();
    }
  });
}

export function destroyTray() {
  if (tray && !tray.isDestroyed()) {
    tray.destroy();
  }
  tray = null;
}
