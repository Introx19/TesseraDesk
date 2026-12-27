import { app, BrowserWindow, ipcMain, clipboard, nativeImage, screen, desktopCapturer, dialog, Menu } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { appState } from './state';
import { openToolWin } from './windowManager';
import { showCustomNotification } from './systemHandlers';
import { et } from '../i18n';
import { captureWin32VirtualDesktop, disableDwmTransitions } from './win32Capture';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let isCapturing = false;
let delayedCaptureTimer: ReturnType<typeof setTimeout> | null = null;
let countdownWindow: BrowserWindow | null = null;
let countdownInterval: ReturnType<typeof setInterval> | null = null;

function instantHideWindow(win: BrowserWindow | null | undefined): void {
  if (!win || win.isDestroyed()) return;
  try {
    win.setOpacity(0);
  } catch {
    // ignore
  }
  win.hide();
}

function instantShowWindow(win: BrowserWindow | null | undefined): void {
  if (!win || win.isDestroyed()) return;
  try {
    win.setOpacity(1);
  } catch {
    // ignore
  }
  win.show();
  win.focus();
}

export function cancelDelayedScreenshot(restoreCompactMain = false): void {
  if (delayedCaptureTimer) {
    clearTimeout(delayedCaptureTimer);
    delayedCaptureTimer = null;
  }
  if (countdownInterval) {
    clearInterval(countdownInterval);
    countdownInterval = null;
  }
  if (countdownWindow && !countdownWindow.isDestroyed()) {
    countdownWindow.destroy();
  }
  countdownWindow = null;

  if (restoreCompactMain && appState.isAppCompact && appState.previewWindows.length === 0) {
    appState.mainWindow?.show();
  }
}

export function scheduleDelayedScreenshot(
  delaySec: number,
  multiMode: boolean,
  allDisplays?: boolean
): void {
  cancelDelayedScreenshot(false);
  const safeDelay = Math.max(1, Math.min(30, Math.round(Number(delaySec) || 0)));

  if (appState.selectWindow && !appState.selectWindow.isDestroyed()) {
    instantHideWindow(appState.selectWindow);
  }
  if (appState.isAppCompact) {
    appState.mainWindow?.hide();
  }

  const workArea = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  const winWidth = 176;
  const winHeight = 64;
  const win = new BrowserWindow({
    width: winWidth,
    height: winHeight,
    x: workArea.x + Math.round((workArea.width - winWidth) / 2),
    y: workArea.y + 18,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    focusable: false,
    resizable: false,
    hasShadow: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.mjs'),
      contextIsolation: true,
    },
  });

  disableDwmTransitions(win);
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.setAlwaysOnTop(true, 'screen-saver');
  countdownWindow = win;

  if (process.env.VITE_DEV_SERVER_URL) {
    win.loadURL(`${process.env.VITE_DEV_SERVER_URL}#/screenshot-countdown?sec=${safeDelay}`);
  } else {
    win.loadFile(path.join(process.env.DIST as string, 'index.html'), {
      hash: `/screenshot-countdown?sec=${safeDelay}`,
    });
  }

  win.on('closed', () => {
    if (countdownWindow === win) {
      countdownWindow = null;
    }
  });

  let remaining = safeDelay;
  countdownInterval = setInterval(() => {
    remaining -= 1;
    if (remaining > 0) {
      if (countdownWindow && !countdownWindow.isDestroyed()) {
        countdownWindow.webContents.send('screenshot-countdown-tick', remaining);
      }
      return;
    }
    if (countdownInterval) {
      clearInterval(countdownInterval);
      countdownInterval = null;
    }
    if (countdownWindow && !countdownWindow.isDestroyed()) {
      countdownWindow.destroy();
    }
    countdownWindow = null;

    // Wait briefly so Windows DWM removes the countdown pill before capture grabs the frame
    delayedCaptureTimer = setTimeout(() => {
      delayedCaptureTimer = null;
      void takeScreenshot(multiMode, allDisplays);
    }, 150);
  }, 1000);
}

async function captureAllDisplaysBundle() {
  const displays = screen.getAllDisplays();
  if (displays.length === 0) {
    throw new Error('No displays available');
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxPhysW = 1;
  let maxPhysH = 1;

  for (const d of displays) {
    minX = Math.min(minX, d.bounds.x);
    minY = Math.min(minY, d.bounds.y);
    maxX = Math.max(maxX, d.bounds.x + d.bounds.width);
    maxY = Math.max(maxY, d.bounds.y + d.bounds.height);
    const sf = d.scaleFactor || 1;
    maxPhysW = Math.max(maxPhysW, Math.round(d.size.width * sf));
    maxPhysH = Math.max(maxPhysH, Math.round(d.size.height * sf));
  }

  const virtualBounds = {
    x: minX,
    y: minY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };

  if (process.platform === 'win32') {
    const gdiCapture = captureWin32VirtualDesktop();
    if (gdiCapture) {
      return {
        virtualBounds,
        displays: [
          {
            id: displays[0].id,
            bounds: virtualBounds,
            scaleFactor: 1,
            dataUrl: gdiCapture.dataUrl,
          },
        ],
      };
    }
  }

  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: { width: maxPhysW, height: maxPhysH },
  });
  if (sources.length === 0) {
    throw new Error('No screen sources found');
  }

  const tiles = displays
    .map((d, idx) => {
      const src =
        sources.find((s) => s.display_id === d.id.toString()) ||
        (sources.length === displays.length ? sources[idx] : undefined);
      if (!src) return null;
      return {
        id: d.id,
        bounds: d.bounds,
        scaleFactor: d.scaleFactor || 1,
        dataUrl: src.thumbnail.toDataURL(),
      };
    })
    .filter((t): t is NonNullable<typeof t> => t !== null);

  if (tiles.length === 0) {
    throw new Error('No matching screen sources found');
  }

  return {
    virtualBounds,
    displays: tiles,
  };
}

function ensureSelectWindow(bounds: Electron.Rectangle): BrowserWindow {
  if (!appState.selectWindow || appState.selectWindow.isDestroyed()) {
    appState.selectWindow = new BrowserWindow({
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      frame: false,
      transparent: false,
      backgroundColor: '#000000',
      alwaysOnTop: true,
      skipTaskbar: true,
      enableLargerThanScreen: true,
      resizable: false,
      show: false,
      webPreferences: {
        preload: path.join(__dirname, 'preload.mjs'),
        contextIsolation: true,
      },
    });
    disableDwmTransitions(appState.selectWindow);
    appState.selectWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    appState.selectWindow.setAlwaysOnTop(true, 'screen-saver');
    if (process.env.VITE_DEV_SERVER_URL) {
      appState.selectWindow.loadURL(process.env.VITE_DEV_SERVER_URL + '#/screenshot-select');
    } else {
      appState.selectWindow.loadFile(path.join(process.env.DIST as string, 'index.html'), { hash: '/screenshot-select' });
    }
    appState.selectWindow.on('close', (e) => {
      if (!appState.isQuitting) {
        e.preventDefault();
        instantHideWindow(appState.selectWindow);
        if (appState.isAppCompact && appState.previewWindows.length === 0) appState.mainWindow?.show();
      }
    });
  } else {
    appState.selectWindow.setResizable(true);
    appState.selectWindow.setBounds(bounds);
    appState.selectWindow.setResizable(false);
  }
  return appState.selectWindow;
}

export async function takeScreenshot(multiMode: boolean = false, allDisplaysOverride?: boolean) {
  cancelDelayedScreenshot(false);
  if (isCapturing) return;
  isCapturing = true;
  appState.currentMultiMode = multiMode;
  if (appState.isAppCompact) appState.mainWindow?.hide();

  try {
    const allDisplays = screen.getAllDisplays();
    const useAllDisplays = Boolean(allDisplaysOverride ?? appState.currentAllDisplays) && allDisplays.length > 1;

    if (useAllDisplays) {
      const bundle = await captureAllDisplaysBundle();
      const hadSelectWin = Boolean(appState.selectWindow && !appState.selectWindow.isDestroyed());
      const selectWin = ensureSelectWindow(bundle.virtualBounds);
      const payload = { ...bundle, autoCapture: Boolean(appState.currentFastMode) };

      if (!hadSelectWin) {
        selectWin.webContents.once('did-finish-load', () => {
          if (!selectWin || selectWin.isDestroyed()) return;
          selectWin.webContents.send('load-screenshot-displays', payload);
          if (!appState.currentFastMode) {
            instantShowWindow(selectWin);
          }
        });
      } else {
        selectWin.webContents.send('load-screenshot-displays', payload);
        if (!appState.currentFastMode) {
          instantShowWindow(selectWin);
        }
      }
      return;
    }

    const currentDisplay = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    const scaleFactor = currentDisplay.scaleFactor;
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { 
        width: Math.round(currentDisplay.size.width * scaleFactor), 
        height: Math.round(currentDisplay.size.height * scaleFactor) 
      }
    });
    
    if (sources.length === 0) throw new Error('No screen sources found');
    
    const currentSource = sources.find(s => s.display_id === currentDisplay.id.toString()) || sources[0];
    const dataUrl = currentSource.thumbnail.toDataURL();
    
    if (appState.currentFastMode) {
      const image = nativeImage.createFromDataURL(dataUrl);
      clipboard.writeImage(image);
      
      if (appState.currentSaveToDisk) {
        try {
          const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
          const fileName = `Screenshot-${timestamp}.png`;
          const savePath = appState.currentCustomFolder ? path.join(appState.currentCustomFolder, fileName) : path.join(app.getPath('pictures'), fileName);
          fs.writeFileSync(savePath, image.toPNG());
        } catch (e) {
          console.error("Failed to save fast screenshot:", e);
        }
      }
      
      appState.mainWindow?.webContents.send('fast-screenshot-done', dataUrl);
      
      if (appState.isAppCompact && appState.previewWindows.length === 0) appState.mainWindow?.show();
      return;
    }
    
    const hadSelectWin = Boolean(appState.selectWindow && !appState.selectWindow.isDestroyed());
    const selectWin = ensureSelectWindow(currentDisplay.bounds);
    if (!hadSelectWin) {
      selectWin.webContents.once('did-finish-load', () => {
        if (!selectWin || selectWin.isDestroyed()) return;
        selectWin.webContents.send('load-screenshot-data', dataUrl);
        instantShowWindow(selectWin);
      });
    } else {
      selectWin.webContents.send('load-screenshot-data', dataUrl);
      instantShowWindow(selectWin);
    }
  } catch (err) {
    console.error('Screenshot failed:', err);
    if (appState.isAppCompact) appState.mainWindow?.show();
  } finally {
    isCapturing = false;
  }
}

export function initScreenshotManager() {
  ipcMain.on('close-preview-window', (event) => {
      cancelDelayedScreenshot(false);
      const win = BrowserWindow.fromWebContents(event.sender);
      if (win && !win.isDestroyed()) {
        win.close();
      }
  });

  ipcMain.on('cancel-screenshot-countdown', () => {
    cancelDelayedScreenshot(true);
  });

  ipcMain.on('recapture-screenshot-delayed', (_event, delaySec: number, allDisplays?: boolean) => {
    scheduleDelayedScreenshot(
      delaySec,
      appState.currentMultiMode,
      typeof allDisplays === 'boolean' ? allDisplays : appState.currentAllDisplays
    );
  });

  ipcMain.on('capture-all-displays', async (_event, autoCapture = false) => {
    if (isCapturing) return;
    isCapturing = true;
    try {
      if (appState.selectWindow && !appState.selectWindow.isDestroyed() && appState.selectWindow.isVisible()) {
        instantHideWindow(appState.selectWindow);
        await new Promise((r) => setTimeout(r, 150));
      }
      const bundle = await captureAllDisplaysBundle();
      const hadSelectWin = Boolean(appState.selectWindow && !appState.selectWindow.isDestroyed());
      const selectWin = ensureSelectWindow(autoCapture ? screen.getPrimaryDisplay().bounds : bundle.virtualBounds);
      const payload = { ...bundle, autoCapture: Boolean(autoCapture) };
      if (!hadSelectWin) {
        selectWin.webContents.once('did-finish-load', () => {
          if (!selectWin || selectWin.isDestroyed()) return;
          selectWin.webContents.send('load-screenshot-displays', payload);
          if (!autoCapture) {
            instantShowWindow(selectWin);
          }
        });
      } else {
        selectWin.webContents.send('load-screenshot-displays', payload);
        if (!autoCapture) {
          await new Promise((r) => setTimeout(r, 50));
          instantShowWindow(selectWin);
        }
      }
    } catch (err) {
      console.error('Capture all displays failed:', err);
    } finally {
      isCapturing = false;
    }
  });

  ipcMain.on('cropped-screenshot', (_event, croppedDataUrl: string, multiMode: boolean, action?: 'preview' | 'copy' | 'editor') => {
    instantHideWindow(appState.selectWindow);
    
    if (action === 'copy' || (!action && appState.currentFastMode)) {
      const image = nativeImage.createFromDataURL(croppedDataUrl);
      clipboard.writeImage(image);
      if (appState.currentFastMode && appState.currentSaveToDisk) {
        try {
          const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
          const fileName = `Screenshot-${timestamp}.png`;
          const savePath = appState.currentCustomFolder ? path.join(appState.currentCustomFolder, fileName) : path.join(app.getPath('pictures'), fileName);
          fs.writeFileSync(savePath, image.toPNG());
        } catch (e) {
          console.error('Failed to save cropped screenshot:', e);
        }
      }
      if (!multiMode) {
        appState.previewWindows.forEach(win => {
          if (!win.isDestroyed()) win.close();
        });
        appState.previewWindows = [];
      }
      if (appState.isAppCompact && appState.previewWindows.length === 0) appState.mainWindow?.show();
      
      if (!action && appState.currentFastMode && appState.mainWindow && !appState.mainWindow.isDestroyed()) {
        appState.mainWindow.webContents.send('fast-screenshot-done', croppedDataUrl);
      } else {
        showCustomNotification(et('screenshotTitle'), et('screenshotSavedClipboard'), croppedDataUrl);
      }
      return;
    }

    if (action === 'editor') {
      const existingWin = appState.toolWindows['image-editor'];
      if (existingWin && !existingWin.isDestroyed()) {
        appState.pendingEditorImage = null;
        existingWin.show();
        existingWin.focus();
        existingWin.webContents.send('load-screenshot-data', croppedDataUrl);
      } else {
        appState.pendingEditorImage = croppedDataUrl;
        openToolWin('image-editor');
      }
      if (appState.isAppCompact && appState.previewWindows.length === 0) appState.mainWindow?.show();
      return;
    }

    if (!multiMode) {
      appState.previewWindows.forEach(win => {
        if (!win.isDestroyed()) win.close();
      });
      appState.previewWindows = [];
    }
    
    const newPreviewWindow = new BrowserWindow({
      width: 800,
      height: 600,
      minWidth: 500,
      minHeight: 320,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      show: false,
      webPreferences: {
        preload: path.join(__dirname, 'preload.mjs'),
        contextIsolation: true,
      }
    });
      
    newPreviewWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

    if (process.env.VITE_DEV_SERVER_URL) {
      newPreviewWindow.loadURL(process.env.VITE_DEV_SERVER_URL + '#/preview');
    } else {
      newPreviewWindow.loadFile(path.join(process.env.DIST as string, 'index.html'), { hash: '/screenshot-preview' });
    }
    
    newPreviewWindow.webContents.once('did-finish-load', () => {
      if (newPreviewWindow.isDestroyed()) return;
      newPreviewWindow.webContents.send('load-screenshot-data', croppedDataUrl);
      newPreviewWindow.show();
    });
    
    newPreviewWindow.on('closed', () => {
      appState.previewWindows = appState.previewWindows.filter(w => w !== newPreviewWindow);
      const selectHidden = !appState.selectWindow || appState.selectWindow.isDestroyed() || !appState.selectWindow.isVisible();
      if (appState.isAppCompact && selectHidden && appState.previewWindows.length === 0) {
        appState.mainWindow?.show();
      }
    });

    appState.previewWindows.push(newPreviewWindow);
  });

  ipcMain.on('take-screenshot', (_event, multiMode: boolean = false, fastMode = false, delay = 0, saveToDisk = true, customFolder: string | null = null, allDisplays = false) => {
    appState.currentFastMode = fastMode;
    appState.currentSaveToDisk = saveToDisk;
    appState.currentCustomFolder = customFolder;
    appState.currentAllDisplays = Boolean(allDisplays);
    if (delay > 0) {
      scheduleDelayedScreenshot(delay, multiMode, Boolean(allDisplays));
    } else {
      takeScreenshot(multiMode, Boolean(allDisplays));
    }
  });

  ipcMain.handle(
    'save-image-file',
    async (event, dataUrl: string, defaultFilename: string, format: 'png' | 'jpeg' | 'webp') => {
      if (
        typeof dataUrl !== 'string' ||
        !['png', 'jpeg', 'webp'].includes(format) ||
        !/^data:image\/(png|jpeg|webp);base64,/i.test(dataUrl) ||
        dataUrl.length > 25 * 1024 * 1024
      ) {
        return { saved: false, error: 'Invalid image payload' };
      }
      try {
        const ownerWin = BrowserWindow.fromWebContents(event.sender);
        const safeName = typeof defaultFilename === 'string' && defaultFilename.trim()
          ? path.basename(defaultFilename.trim())
          : `image.${format}`;
        const dialogOpts: Electron.SaveDialogOptions = {
          title: et('saveScreenshotTitle'),
          defaultPath: safeName,
          filters: [{ name: format.toUpperCase(), extensions: [format] }],
        };
        const { canceled, filePath } = ownerWin && !ownerWin.isDestroyed()
          ? await dialog.showSaveDialog(ownerWin, dialogOpts)
          : await dialog.showSaveDialog(dialogOpts);
        if (canceled || !filePath) {
          return { saved: false, canceled: true };
        }
        const base64Data = dataUrl.replace(/^data:image\/(png|jpeg|webp);base64,/i, '');
        const buffer = Buffer.from(base64Data, 'base64');
        await fs.promises.writeFile(filePath, buffer);
        return { saved: true };
      } catch (err: unknown) {
        return { saved: false, error: err instanceof Error ? err.message : String(err) };
      }
    },
  );

  ipcMain.on('show-screenshot-menu', (event, dataUrl: string, strings?: { saveAs?: string; copy?: string; openPaint?: string }) => {
    const ownerWindow = BrowserWindow.fromWebContents(event.sender) ?? undefined;
    const template: Electron.MenuItemConstructorOptions[] = [
      {
        label: strings?.saveAs || et('saveAs'),
        click: async () => {
          const { filePath } = await dialog.showSaveDialog({
            title: et('saveScreenshotTitle'),
            defaultPath: et('defaultScreenshotFilename'),
            filters: [{ name: 'Images', extensions: ['png'] }]
          });
          if (filePath) {
            try {
              const base64Data = dataUrl.replace(/^data:image\/\w+;base64,/, "");
              const buffer = Buffer.from(base64Data, 'base64');
              fs.writeFileSync(filePath, buffer);
            } catch (err) {
              console.error('Failed to save screenshot:', err);
            }
          }
        }
      },
      {
        label: strings?.copy || et('copy'),
        click: () => {
          const image = nativeImage.createFromDataURL(dataUrl);
          clipboard.writeImage(image);
        }
      },
      {
        label: strings?.openPaint || et('openInEditor'),
        click: () => {
          const existingWin = appState.toolWindows['image-editor'];
          if (existingWin && !existingWin.isDestroyed()) {
            appState.pendingEditorImage = null;
            existingWin.show();
            existingWin.focus();
            existingWin.webContents.send('load-screenshot-data', dataUrl);
          } else {
            appState.pendingEditorImage = dataUrl;
            openToolWin('image-editor');
          }
          if (ownerWindow && !ownerWindow.isDestroyed() && appState.previewWindows.includes(ownerWindow)) {
            ownerWindow.close();
          }
        }
      }
    ];
    const menu = Menu.buildFromTemplate(template);
    menu.popup({ window: ownerWindow });
  });
}
