import { BrowserWindow, ipcMain, screen } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getToolConfig } from '../../src/config/toolsRegistry';
import { getPluginWindowConfig, type PluginWindowConfig } from './pluginManager';
import { isWallpaperWindow } from './wallpaperManager';
import { appState } from './state';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function attachWindowStateListeners(win: BrowserWindow) {
  const sendWindowState = () => {
    if (win.isDestroyed()) return;
    win.webContents.send('window-maximized', win.isMaximized() || win.isFullScreen());
    win.webContents.send('window-fullscreen', win.isFullScreen());
  };
  win.on('maximize', sendWindowState);
  win.on('unmaximize', sendWindowState);
  win.on('enter-full-screen', sendWindowState);
  win.on('leave-full-screen', sendWindowState);
  if (typeof win.webContents?.setWindowOpenHandler === 'function') {
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  }
  if (typeof win.webContents?.on === 'function') {
    win.webContents.on('did-finish-load', sendWindowState);
  }
}

export function createMainWindow() {
  const workArea = screen.getPrimaryDisplay().workArea;
  const initWidth = Math.min(480, workArea.width);
  const initHeight = Math.min(650, workArea.height);
  const minW = Math.min(320, workArea.width);
  const minH = Math.min(200, workArea.height);

  const mainWindow = new BrowserWindow({
    width: initWidth,
    height: initHeight,
    frame: false,
    transparent: true,
    resizable: true,
    icon: path.join(process.env.VITE_PUBLIC || '', 'icon.png'),
    minWidth: minW,
    minHeight: minH,
    webPreferences: {
      preload: path.join(__dirname, 'preload.mjs'),
      nodeIntegration: false,
      // Главное окно часто скрыто в трее; без этого Chromium замедляет его таймеры (до раза в минуту),
      // и напоминания/таймеры срабатывали бы с опозданием
      backgroundThrottling: false,
      contextIsolation: true,
    },
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(process.env.DIST as string, 'index.html'));
  }
  
  attachWindowStateListeners(mainWindow);

  mainWindow.on('close', (event) => {
    if (!appState.isQuitting) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });

  appState.mainWindow = mainWindow;
}

export function openToolWin(tool: string) {
  if (typeof tool !== 'string') return;
  const config = getToolConfig(tool);
  const isValidPluginTool = /^plugin-[a-z0-9._%-]+$/i.test(tool);
  if (!config && !isValidPluginTool) return;

  const existing = Object.prototype.hasOwnProperty.call(appState.toolWindows, tool)
    ? appState.toolWindows[tool]
    : undefined;
  if (existing && !existing.isDestroyed()) {
    if (tool === 'image-editor') {
      existing.show();
      existing.focus();
      return;
    }
    existing.close();
    return;
  }

  let wWidth = config ? config.defaultSize.width : 380;
  let wHeight = config ? config.defaultSize.height : 450;
  let minW = config ? config.minSize.width : 300;
  let minH = config ? config.minSize.height : 400;
  let alwaysOnTop = true;
  let pluginWin: PluginWindowConfig | null = null;

  if (!config && isValidPluginTool) {
    const rawId = tool.slice('plugin-'.length);
    let pluginId = rawId;
    try {
      pluginId = decodeURIComponent(rawId);
    } catch {
      pluginId = rawId;
    }
    pluginWin = getPluginWindowConfig(pluginId);
    wWidth = pluginWin?.width ?? 500;
    wHeight = pluginWin?.height ?? 600;
    minW = pluginWin?.minWidth ?? 400;
    minH = pluginWin?.minHeight ?? 400;
    alwaysOnTop = pluginWin?.alwaysOnTop ?? true;
  }

  const transparent = pluginWin?.transparent ?? (tool !== 'image-editor');

  const workArea = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  minW = Math.min(minW, workArea.width);
  minH = Math.min(minH, workArea.height);
  wWidth = Math.min(Math.max(wWidth, minW), workArea.width);
  wHeight = Math.min(Math.max(wHeight, minH), workArea.height);

  const w = new BrowserWindow({
    width: wWidth,
    height: wHeight,
    minWidth: minW,
    minHeight: minH,
    frame: false,
    transparent,
    ...(!transparent ? { backgroundColor: '#0a0a0f' } : {}),
    alwaysOnTop,
    webPreferences: {
      preload: path.join(__dirname, 'preload.mjs'),
      contextIsolation: true,
    }
  });

  attachWindowStateListeners(w);

  if (tool === 'image-editor') {
    w.maximize();
  }

  appState.toolWindows[tool] = w;

  w.on('closed', () => {
    appState.toolWindows[tool] = null;
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    w.loadURL(process.env.VITE_DEV_SERVER_URL + `#/${tool}`);
  } else {
    w.loadFile(path.join(process.env.DIST as string, 'index.html'), { hash: `/${tool}` });
  }
}

export function initWindowManager() {
  ipcMain.on('set-always-on-top', (event, flag: boolean) => {
    const win = BrowserWindow.fromWebContents(event.sender) ?? appState.mainWindow;
    if (win && !win.isDestroyed()) {
      win.setAlwaysOnTop(flag, flag ? 'screen-saver' : 'normal');
    }
  });

  ipcMain.on('window-close', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win && win !== appState.mainWindow) {
      if (!win.isDestroyed()) win.close();
    } else {
      appState.mainWindow?.hide();
    }
  });

  ipcMain.on('window-minimize', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win && !win.isDestroyed()) {
      if (win.isMinimized()) {
        win.restore();
      } else {
        win.minimize();
      }
    }
  });

  ipcMain.on('window-toggle-maximize', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win && !win.isDestroyed()) {
      if (win.isFullScreen()) {
        win.setFullScreen(false);
      } else if (win.isMaximized()) {
        win.unmaximize();
      } else {
        win.maximize();
      }
    }
  });

  ipcMain.on('window-toggle-fullscreen', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win && !win.isDestroyed()) {
      win.setFullScreen(!win.isFullScreen());
    }
  });

  ipcMain.on('window-maximize', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win && !win.isDestroyed()) {
      win.maximize();
    }
  });

  ipcMain.on('ensure-minimum-size', (event, width, height) => {
    if (!Number.isFinite(width) || !Number.isFinite(height)) return;
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win && !win.isDestroyed()) {
      if (isWallpaperWindow(win)) return;
      const bounds = win.getBounds();
      const workArea = screen.getDisplayMatching(bounds).workArea;
      const safeMinW = Math.min(Math.max(100, Math.round(width)), workArea.width);
      const safeMinH = Math.min(Math.max(100, Math.round(height)), workArea.height);
      const newWidth = Math.min(Math.max(bounds.width, safeMinW), workArea.width);
      const newHeight = Math.min(Math.max(bounds.height, safeMinH), workArea.height);
      win.setMinimumSize(safeMinW, safeMinH);
      if (newWidth !== bounds.width || newHeight !== bounds.height) {
        win.setSize(newWidth, newHeight);
      }
    }
  });

  ipcMain.on('window-hide', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win && !win.isDestroyed()) win.hide();
  });

  ipcMain.on('window-show', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win && !win.isDestroyed()) win.show();
  });

  ipcMain.on('expand-for-picker', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win && !win.isDestroyed()) {
      if (!appState.pickerBounds.has(win)) {
        appState.pickerBounds.set(win, win.getBounds());
      }
      const currentDisplay = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
      win.setBounds(currentDisplay.bounds);
    }
    event.returnValue = true;
  });

  ipcMain.on('restore-from-picker', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win && !win.isDestroyed()) {
      const oldBounds = appState.pickerBounds.get(win);
      if (oldBounds) {
        appState.pickerBounds.delete(win);
        win.setBounds(oldBounds);
      }
    }
    event.returnValue = true;
  });

  ipcMain.on('resize-window', (event, width, height) => {
    if (!Number.isFinite(width) || !Number.isFinite(height)) return;
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win && !win.isDestroyed()) {
      const currentSize = win.getSize();
      if (currentSize[0] < width || currentSize[1] < height) {
        win.setSize(Math.max(currentSize[0], width), Math.max(currentSize[1], height));
      }
    }
  });

  ipcMain.on('set-compact-mode', (_event, isCompact: boolean, height?: number) => {
    const mw = appState.mainWindow;
    if (!mw || mw.isDestroyed()) return;
    const wasCompact = appState.isAppCompact;
    appState.isAppCompact = isCompact;
    if (isCompact) {
      if (mw.isMaximized()) mw.unmaximize();
      if (!wasCompact) {
        appState.savedWindowSize = mw.getSize() as [number, number];
      }
      const workArea = screen.getDisplayMatching(mw.getBounds()).workArea;
      const requestedHeight = typeof height === 'number' && Number.isFinite(height) ? height : 380;
      const targetHeight = Math.min(Math.max(100, requestedHeight), workArea.height);
      appState.compactHeight = targetHeight;
      mw.setMinimumSize(54, targetHeight);
      mw.setMaximumSize(120, targetHeight);
      mw.setSize(54, targetHeight);
      mw.setAspectRatio(54 / targetHeight);
      mw.setAlwaysOnTop(true, 'screen-saver');
    } else {
      mw.setAspectRatio(0);
      mw.setMaximumSize(9999, 9999);
      mw.setMinimumSize(320, 300);
      const [w, h] = appState.savedWindowSize;
      mw.setSize(Math.max(320, w), Math.max(300, h));
    }
  });

  ipcMain.on('set-mini-mode', (_event, isMini: boolean) => {
    const mw = appState.mainWindow;
    if (!mw || mw.isDestroyed()) return;
    if (!isMini && !appState.isAppCompact) return;
    if (isMini) {
      mw.setMinimumSize(54, 54);
      mw.setMaximumSize(54, 54);
      mw.setSize(54, 54);
      mw.setAspectRatio(1);
    } else {
      mw.setAspectRatio(0);
      mw.setMinimumSize(54, appState.compactHeight);
      mw.setMaximumSize(120, appState.compactHeight);
      mw.setSize(54, appState.compactHeight);
      mw.setAspectRatio(54 / appState.compactHeight);
    }
  });

  ipcMain.on('open-tool-window', (_event, tool: string) => {
    openToolWin(tool);
  });
  
  ipcMain.on('open-paint', () => {
    openToolWin('image-editor');
  });

  ipcMain.on('open-paint-with-image', (_event, dataUrl: string) => {
    const existingWin = Object.prototype.hasOwnProperty.call(appState.toolWindows, 'image-editor')
      ? appState.toolWindows['image-editor']
      : undefined;
    if (existingWin && !existingWin.isDestroyed()) {
      appState.pendingEditorImage = null;
      existingWin.show();
      existingWin.focus();
      existingWin.webContents.send('load-screenshot-data', dataUrl);
    } else {
      appState.pendingEditorImage = dataUrl;
      openToolWin('image-editor');
    }
  });

  ipcMain.on('request-screenshot-data', (event) => {
    if (appState.pendingEditorImage) {
      event.sender.send('load-screenshot-data', appState.pendingEditorImage);
      appState.pendingEditorImage = null;
    }
  });
}
