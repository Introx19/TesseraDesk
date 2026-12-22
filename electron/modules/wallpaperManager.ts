import { BrowserWindow, ipcMain, powerMonitor, screen, type Display, type Rectangle } from 'electron';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { appState } from './state';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export interface WallpaperStatus {
  active: boolean;
  target: string | null;
  displayId: number | null;
  interactive: boolean;
  fallbackMode: boolean;
}

export interface WallpaperDisplayInfo {
  id: number;
  label: string;
  bounds: Rectangle;
  isPrimary: boolean;
}

const DEFAULT_STATUS: WallpaperStatus = {
  active: false,
  target: null,
  displayId: null,
  interactive: false,
  fallbackMode: false,
};

// Strict dead code by default until activated via the secret DLC toggle
let wallpaperEnabled = false;
let wallpaperWindow: BrowserWindow | null = null;
let currentStatus: WallpaperStatus = { ...DEFAULT_STATUS };
let requestedDisplayId: number | null = null;
let resyncTimers: Array<ReturnType<typeof setTimeout>> = [];
let systemListenersRegistered = false;

function clearResyncTimers(): void {
  for (const timer of resyncTimers) {
    clearTimeout(timer);
  }
  resyncTimers = [];
}

function broadcastStatus(): void {
  try {
    if (appState.mainWindow && !appState.mainWindow.isDestroyed()) {
      appState.mainWindow.webContents.send('wallpaper-status-changed', { ...currentStatus });
    }
  } catch {
    // Main window may already be destroyed during shutdown
  }
}

export function isValidWallpaperTarget(target: unknown): target is string {
  if (typeof target !== 'string') return false;
  if (target.includes('\0') || /%00/i.test(target)) return false;
  const trimmed = target.trim();
  if (!trimmed || trimmed !== target) return false;
  if (trimmed === '.' || trimmed === '..' || trimmed.includes('..')) return false;
  if (trimmed.includes('/') || trimmed.includes('\\')) return false;
  if (trimmed.startsWith('plugin-')) {
    if (trimmed.length <= 'plugin-'.length || !/^[a-zA-Z0-9._%-]+$/.test(trimmed)) {
      return false;
    }
    try {
      const decoded = decodeURIComponent(trimmed.slice('plugin-'.length));
      if (!decoded || decoded.includes('\0') || decoded === '.' || decoded === '..' || decoded.includes('..') || decoded.includes('/') || decoded.includes('\\')) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }
  return /^[a-zA-Z0-9._-]+$/.test(trimmed);
}

function getNativeHwnd(win: BrowserWindow): number {
  const buf = win.getNativeWindowHandle();
  if (buf.length >= 8) {
    return Number(buf.readBigUInt64LE(0));
  }
  return buf.readUInt32LE(0);
}

interface Win32Point {
  x: number;
  y: number;
}

interface Win32Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface Win32MonitorInfo {
  cbSize: number;
  rcMonitor: Win32Rect;
  rcWork: Win32Rect;
  dwFlags: number;
}

interface User32Bindings {
  FindWindowW: (lpClassName: string | null, lpWindowName: string | null) => unknown;
  SetParent: (hWndChild: number, hWndNewParent: number) => unknown;
  GetAncestor: (hWnd: number, gaFlags: number) => unknown;
  GetWindowRect: (hWnd: number, lpRect: Win32Rect) => boolean;
  GetClientRect: (hWnd: number, lpRect: Win32Rect) => boolean;
  ClientToScreen: (hWnd: number, lpPoint: Win32Point) => boolean;
  IsWindow: (hWnd: number) => boolean;
  SetWindowPos: (hWnd: number, hWndInsertAfter: number, X: number, Y: number, cx: number, cy: number, uFlags: number) => boolean;
  GetWindowLongW: (hWnd: number, nIndex: number) => number;
  SetWindowLongW: (hWnd: number, nIndex: number, dwNewLong: number) => number;
  MonitorFromRect: (lprc: Win32Rect, dwFlags: number) => unknown;
  GetMonitorInfoW: (hMonitor: number, lpmi: Win32MonitorInfo) => boolean;
}

let cachedUser32: User32Bindings | null = null;

function loadKoffi() {
  const require = createRequire(import.meta.url);
  return require('koffi') as typeof import('koffi');
}

function getUser32(): User32Bindings {
  if (cachedUser32) return cachedUser32;

  const koffi = loadKoffi();
  const user32 = koffi.load('user32.dll');

  let pointType: unknown;
  try {
    pointType = koffi.resolve('POINT');
  } catch {
    pointType = koffi.struct('POINT', {
      x: 'long',
      y: 'long',
    });
  }

  let rectType: unknown;
  try {
    rectType = koffi.resolve('RECT');
  } catch {
    rectType = koffi.struct('RECT', {
      left: 'long',
      top: 'long',
      right: 'long',
      bottom: 'long',
    });
  }

  let monitorInfoType: unknown;
  try {
    monitorInfoType = koffi.resolve('MONITORINFO');
  } catch {
    monitorInfoType = koffi.struct('MONITORINFO', {
      cbSize: 'uint32',
      rcMonitor: 'RECT',
      rcWork: 'RECT',
      dwFlags: 'uint32',
    });
  }

  cachedUser32 = {
    FindWindowW: user32.func(
      'uintptr_t __stdcall FindWindowW(const char16_t *lpClassName, const char16_t *lpWindowName)',
    ) as User32Bindings['FindWindowW'],
    SetParent: user32.func(
      'uintptr_t __stdcall SetParent(uintptr_t hWndChild, uintptr_t hWndNewParent)',
    ) as User32Bindings['SetParent'],
    GetAncestor: user32.func(
      'uintptr_t __stdcall GetAncestor(uintptr_t hWnd, uint32_t gaFlags)',
    ) as User32Bindings['GetAncestor'],
    GetWindowRect: user32.func(
      `bool __stdcall GetWindowRect(uintptr_t hWnd, _Out_ ${typeof rectType === 'string' ? rectType : 'RECT'} *lpRect)`,
    ) as User32Bindings['GetWindowRect'],
    GetClientRect: user32.func(
      `bool __stdcall GetClientRect(uintptr_t hWnd, _Out_ ${typeof rectType === 'string' ? rectType : 'RECT'} *lpRect)`,
    ) as User32Bindings['GetClientRect'],
    ClientToScreen: user32.func(
      `bool __stdcall ClientToScreen(uintptr_t hWnd, _Inout_ ${typeof pointType === 'string' ? pointType : 'POINT'} *lpPoint)`,
    ) as User32Bindings['ClientToScreen'],
    IsWindow: user32.func(
      'bool __stdcall IsWindow(uintptr_t hWnd)',
    ) as User32Bindings['IsWindow'],
    SetWindowPos: user32.func(
      'bool __stdcall SetWindowPos(uintptr_t hWnd, uintptr_t hWndInsertAfter, int X, int Y, int cx, int cy, uint32_t uFlags)',
    ) as User32Bindings['SetWindowPos'],
    GetWindowLongW: user32.func(
      'int32_t __stdcall GetWindowLongW(uintptr_t hWnd, int nIndex)',
    ) as User32Bindings['GetWindowLongW'],
    SetWindowLongW: user32.func(
      'int32_t __stdcall SetWindowLongW(uintptr_t hWnd, int nIndex, int32_t dwNewLong)',
    ) as User32Bindings['SetWindowLongW'],
    MonitorFromRect: user32.func(
      `uintptr_t __stdcall MonitorFromRect(const ${typeof rectType === 'string' ? rectType : 'RECT'} *lprc, uint32_t dwFlags)`,
    ) as User32Bindings['MonitorFromRect'],
    GetMonitorInfoW: user32.func(
      `bool __stdcall GetMonitorInfoW(uintptr_t hMonitor, _Inout_ ${typeof monitorInfoType === 'string' ? monitorInfoType : 'MONITORINFO'} *lpmi)`,
    ) as User32Bindings['GetMonitorInfoW'],
  };

  return cachedUser32;
}

function getPhysicalDisplayRect(user32: User32Bindings, targetDisplay: Display): Win32Rect {
  const b = targetDisplay.bounds;
  const cx = Math.round(b.x + b.width / 2);
  const cy = Math.round(b.y + b.height / 2);
  const scaleFactor = typeof targetDisplay.scaleFactor === 'number' && targetDisplay.scaleFactor > 0
    ? targetDisplay.scaleFactor
    : 1;
  const pt = typeof screen.dipToScreenPoint === 'function'
    ? screen.dipToScreenPoint({ x: cx, y: cy })
    : { x: Math.round(cx * scaleFactor), y: Math.round(cy * scaleFactor) };

  const probeRect: Win32Rect = {
    left: pt.x - 1,
    top: pt.y - 1,
    right: pt.x + 1,
    bottom: pt.y + 1,
  };
  // MONITOR_DEFAULTTONEAREST = 2
  const hMon = Number(user32.MonitorFromRect(probeRect, 2));
  if (hMon) {
    const mi: Win32MonitorInfo = {
      cbSize: 40,
      rcMonitor: { left: 0, top: 0, right: 0, bottom: 0 },
      rcWork: { left: 0, top: 0, right: 0, bottom: 0 },
      dwFlags: 0,
    };
    if (
      user32.GetMonitorInfoW(hMon, mi) &&
      mi.rcMonitor.right > mi.rcMonitor.left &&
      mi.rcMonitor.bottom > mi.rcMonitor.top
    ) {
      return mi.rcMonitor;
    }
  }

  const fallbackScreenBounds =
    typeof screen.dipToScreenRect === 'function'
      ? screen.dipToScreenRect(null, b)
      : b;
  return {
    left: fallbackScreenBounds.x,
    top: fallbackScreenBounds.y,
    right: fallbackScreenBounds.x + fallbackScreenBounds.width,
    bottom: fallbackScreenBounds.y + fallbackScreenBounds.height,
  };
}

/**
 * Attaches the given BrowserWindow behind Windows desktop icons (WorkerW).
 * Lazy-loads `koffi` only when called on win32 so it is never loaded when disabled.
 * Returns true if WorkerW attachment succeeded, false if fallback mode is needed.
 */
function attachToDesktop(win: BrowserWindow, targetDisplay: Display): boolean {
  if (process.platform !== 'win32') {
    return false;
  }

  try {
    const user32 = getUser32();
    const {
      FindWindowW,
      SetParent,
      GetAncestor,
      GetWindowRect,
      GetClientRect,
      ClientToScreen,
      IsWindow,
      SetWindowPos,
      GetWindowLongW,
      SetWindowLongW,
    } = user32;

    const progman = Number(FindWindowW('Progman', null));
    if (!progman || !IsWindow(progman)) {
      return false;
    }

    const progmanRect: Win32Rect = { left: 0, top: 0, right: 0, bottom: 0 };
    if (
      !GetWindowRect(progman, progmanRect) ||
      progmanRect.right <= progmanRect.left ||
      progmanRect.bottom <= progmanRect.top
    ) {
      return false;
    }

    const clientRect: Win32Rect = { left: 0, top: 0, right: 0, bottom: 0 };
    if (
      GetClientRect(progman, clientRect) &&
      (clientRect.right <= clientRect.left || clientRect.bottom <= clientRect.top)
    ) {
      return false;
    }

    const clientOrigin: Win32Point = { x: 0, y: 0 };
    const hasClientOrigin = ClientToScreen(progman, clientOrigin);
    const originX = hasClientOrigin ? clientOrigin.x : progmanRect.left;
    const originY = hasClientOrigin ? clientOrigin.y : progmanRect.top;

    const physRect = getPhysicalDisplayRect(user32, targetDisplay);
    const width = physRect.right - physRect.left;
    const height = physRect.bottom - physRect.top;
    if (width <= 0 || height <= 0) {
      return false;
    }

    const relX = physRect.left - originX;
    const relY = physRect.top - originY;

    const hwnd = getNativeHwnd(win);

    const GWL_STYLE = -16;
    const GWL_EXSTYLE = -20;
    const WS_POPUP = 0x80000000;
    const WS_CAPTION = 0x00c00000;
    const WS_THICKFRAME = 0x00040000;
    const WS_BORDER = 0x00800000;
    const WS_SYSMENU = 0x00080000;
    const WS_MINIMIZEBOX = 0x00020000;
    const WS_MAXIMIZEBOX = 0x00010000;
    const WS_CHILD = 0x40000000;
    const WS_VISIBLE = 0x10000000;
    const WS_CLIPSIBLINGS = 0x04000000;
    const WS_CLIPCHILDREN = 0x02000000;

    const WS_EX_APPWINDOW = 0x00040000;
    const WS_EX_WINDOWEDGE = 0x00000100;
    const WS_EX_CLIENTEDGE = 0x00000200;
    const WS_EX_DLGMODALFRAME = 0x00000001;
    const WS_EX_STATICEDGE = 0x00020000;
    const WS_EX_TOPMOST = 0x00000008;

    const currentStyle = GetWindowLongW(hwnd, GWL_STYLE);
    const currentExStyle = GetWindowLongW(hwnd, GWL_EXSTYLE);
    const childStyle =
      ((currentStyle &
        ~(WS_POPUP | WS_CAPTION | WS_THICKFRAME | WS_BORDER | WS_SYSMENU | WS_MINIMIZEBOX | WS_MAXIMIZEBOX)) |
        WS_CHILD |
        WS_VISIBLE |
        WS_CLIPSIBLINGS |
        WS_CLIPCHILDREN) |
      0;
    const childExStyle =
      (currentExStyle &
        ~(WS_EX_APPWINDOW | WS_EX_WINDOWEDGE | WS_EX_CLIENTEDGE | WS_EX_DLGMODALFRAME | WS_EX_STATICEDGE | WS_EX_TOPMOST)) |
      0;

    SetWindowLongW(hwnd, GWL_STYLE, childStyle);
    SetWindowLongW(hwnd, GWL_EXSTYLE, childExStyle);

    // Attach directly to Progman at HWND_TOP so it sits above desktop icons (clickable!),
    // stays behind all normal app windows, and NEVER minimizes on Win+D / Show Desktop.
    // Note: SetParent returns the previous parent (often 0 for top-level windows), so verify via GetAncestor(GA_PARENT = 1).
    if (Number(GetAncestor(hwnd, 1)) !== progman) {
      SetParent(hwnd, progman);
    }
    const actualParent = Number(GetAncestor(hwnd, 1));
    if (actualParent !== progman) {
      SetWindowLongW(hwnd, GWL_STYLE, currentStyle);
      SetWindowLongW(hwnd, GWL_EXSTYLE, currentExStyle);
      return false;
    }

    // HWND_TOP (0), SWP_NOACTIVATE (0x0010) | SWP_FRAMECHANGED (0x0020) | SWP_SHOWWINDOW (0x0040)
    const posOk = SetWindowPos(hwnd, 0, relX, relY, width, height, 0x0010 | 0x0020 | 0x0040);

    if (!posOk) {
      SetParent(hwnd, 0);
      SetWindowLongW(hwnd, GWL_STYLE, currentStyle);
      SetWindowLongW(hwnd, GWL_EXSTYLE, currentExStyle);
      return false;
    }
    return true;
  } catch (err) {
    console.error('Desktop attach failed, falling back:', err);
    return false;
  }
}

export function isWallpaperAligned(win: BrowserWindow, targetDisplay: Display): boolean {
  if (process.platform !== 'win32') return true;
  try {
    const user32 = getUser32();
    const progman = Number(user32.FindWindowW('Progman', null));
    if (!progman || !user32.IsWindow(progman)) return false;

    const hwnd = getNativeHwnd(win);
    if (Number(user32.GetAncestor(hwnd, 1)) !== progman) return false;

    const currentRect: Win32Rect = { left: 0, top: 0, right: 0, bottom: 0 };
    if (!user32.GetWindowRect(hwnd, currentRect)) return false;

    const physRect = getPhysicalDisplayRect(user32, targetDisplay);
    return (
      currentRect.left === physRect.left &&
      currentRect.top === physRect.top &&
      currentRect.right === physRect.right &&
      currentRect.bottom === physRect.bottom
    );
  } catch {
    return false;
  }
}

export function clearWallpaper(): void {
  clearResyncTimers();
  requestedDisplayId = null;
  const win = wallpaperWindow;
  wallpaperWindow = null;
  if (win && !win.isDestroyed()) {
    if (process.platform === 'win32' && !currentStatus.fallbackMode) {
      try {
        const { SetParent } = getUser32();
        SetParent(getNativeHwnd(win), 0);
      } catch {
        // Ignore detach errors during cleanup
      }
    }
    if (typeof win.destroy === 'function') {
      win.destroy();
    } else {
      win.close();
    }
  }
  currentStatus = { ...DEFAULT_STATUS };
  broadcastStatus();
}

export function getWallpaperStatus(): WallpaperStatus {
  return { ...currentStatus };
}

export function isWallpaperWindow(win: BrowserWindow | null | undefined): boolean {
  return Boolean(win && wallpaperWindow && win === wallpaperWindow);
}

export function initWallpaperManager(): void {
  ipcMain.handle('set-wallpaper-enabled', (_event, enabled: boolean) => {
    wallpaperEnabled = Boolean(enabled);
    if (!wallpaperEnabled) {
      clearWallpaper();
    }
    return { success: true, enabled: wallpaperEnabled };
  });

  ipcMain.handle('get-displays', (): WallpaperDisplayInfo[] => {
    const primaryId = screen.getPrimaryDisplay().id;
    return screen.getAllDisplays().map((d, idx) => ({
      id: d.id,
      label: d.label || `Display ${idx + 1}`,
      bounds: d.bounds,
      isPrimary: d.id === primaryId,
    }));
  });

  ipcMain.handle('get-wallpaper-status', (): WallpaperStatus => {
    return getWallpaperStatus();
  });

  ipcMain.handle('clear-wallpaper', () => {
    clearWallpaper();
    return { success: true };
  });

  ipcMain.handle('pin-wallpaper-to-desktop', () => {
    return { success: true };
  });

  ipcMain.handle(
    'set-wallpaper-target',
    (_event, target: string, displayId?: number) => {
      if (!wallpaperEnabled) {
        return { success: false, error: 'Wallpaper DLC is disabled' };
      }

      if (!isValidWallpaperTarget(target)) {
        return { success: false, error: 'Invalid wallpaper target' };
      }

      const displays = screen.getAllDisplays();
      const primary = screen.getPrimaryDisplay();
      const targetDisplay =
        (typeof displayId === 'number' ? displays.find((d) => d.id === displayId) : undefined) ??
        primary ??
        displays[0];

      if (!targetDisplay) {
        return { success: false, error: 'No display available' };
      }

      // Close any existing wallpaper window before spawning a new one
      if (wallpaperWindow && !wallpaperWindow.isDestroyed()) {
        clearWallpaper();
      }

      requestedDisplayId = typeof displayId === 'number' ? displayId : null;

      const win = new BrowserWindow({
        x: targetDisplay.bounds.x,
        y: targetDisplay.bounds.y,
        width: targetDisplay.bounds.width,
        height: targetDisplay.bounds.height,
        minWidth: 100,
        minHeight: 100,
        frame: false,
        thickFrame: false,
        roundedCorners: false,
        skipTaskbar: true,
        transparent: false,
        backgroundColor: '#0a0a0f',
        resizable: true,
        enableLargerThanScreen: true,
        hasShadow: false,
        show: false,
        focusable: true,
        webPreferences: {
          preload: path.join(__dirname, 'preload.mjs'),
          nodeIntegration: false,
          contextIsolation: true,
          backgroundThrottling: false,
        },
      });

      wallpaperWindow = win;

      win.on('closed', () => {
        if (wallpaperWindow === win) {
          clearResyncTimers();
          wallpaperWindow = null;
          requestedDisplayId = null;
          currentStatus = { ...DEFAULT_STATUS };
          broadcastStatus();
        }
      });

      if (process.env.VITE_DEV_SERVER_URL) {
        win.loadURL(process.env.VITE_DEV_SERVER_URL + `#/${target}`);
      } else {
        win.loadFile(path.join(process.env.DIST as string, 'index.html'), { hash: `/${target}` });
      }

      if (process.platform === 'win32' && typeof win.setBounds === 'function') {
        win.setBounds(targetDisplay.bounds);
      }

      // Wake Chromium's compositor before reparenting to Progman so the DOM renders instead of staying blank
      win.showInactive();

      const attached = attachToDesktop(win, targetDisplay);
      const fallbackMode = !attached;

      if (typeof win.webContents?.once === 'function') {
        win.webContents.once('did-finish-load', () => {
          if (wallpaperWindow === win && !win.isDestroyed()) {
            (win.webContents as { setZoomFactor?: (f: number) => void }).setZoomFactor?.(1);
            resyncWallpaperDisplay(true);
          }
        });
      }

      if (fallbackMode) {
        win.setBounds(targetDisplay.bounds);
        win.setFocusable(true);
        win.setAlwaysOnTop(false);
      }

      currentStatus = {
        active: true,
        target,
        displayId: targetDisplay.id,
        interactive: true,
        fallbackMode,
      };
      broadcastStatus();

      scheduleStabilizationResyncs(win);

      return { success: true, status: { ...currentStatus } };
    },
  );

  function scheduleStabilizationResyncs(win: BrowserWindow): void {
    clearResyncTimers();
    for (const delay of [1000, 2500, 5000, 10000]) {
      const timer = setTimeout(() => {
        if (wallpaperWindow !== win || win.isDestroyed() || !currentStatus.active) return;
        resyncWallpaperDisplay(false);
      }, delay);
      timer.unref?.();
      resyncTimers.push(timer);
    }
  }

  function resyncWallpaperDisplay(force = true): void {
    if (!wallpaperWindow || wallpaperWindow.isDestroyed() || !currentStatus.active) return;
    const displays = screen.getAllDisplays();
    const preferredId = requestedDisplayId ?? currentStatus.displayId;
    const targetDisplay =
      (preferredId !== null ? displays.find((d) => d.id === preferredId) : undefined) ??
      screen.getPrimaryDisplay() ??
      displays[0];
    if (!targetDisplay) {
      clearWallpaper();
      return;
    }

    if (
      !force &&
      !currentStatus.fallbackMode &&
      currentStatus.displayId === targetDisplay.id &&
      isWallpaperAligned(wallpaperWindow, targetDisplay)
    ) {
      return;
    }

    const attached = attachToDesktop(wallpaperWindow, targetDisplay);
    const nextFallbackMode = !attached;
    if (nextFallbackMode) {
      wallpaperWindow.setBounds(targetDisplay.bounds);
    }

    if (currentStatus.fallbackMode !== nextFallbackMode || currentStatus.displayId !== targetDisplay.id) {
      currentStatus = {
        ...currentStatus,
        displayId: targetDisplay.id,
        fallbackMode: nextFallbackMode,
      };
      broadcastStatus();
    }
  }

  if (!systemListenersRegistered) {
    systemListenersRegistered = true;

    // Dynamically adapt active wallpaper window when display resolution or DPI scaling changes
    screen.on?.('display-metrics-changed', () => {
      if (!wallpaperWindow || wallpaperWindow.isDestroyed() || !currentStatus.active) return;
      resyncWallpaperDisplay(true);
    });

    screen.on?.('display-removed', (_event, oldDisplay) => {
      if (!wallpaperWindow || wallpaperWindow.isDestroyed() || !currentStatus.active) return;
      if (currentStatus.displayId !== null && oldDisplay.id === currentStatus.displayId) {
        clearWallpaper();
      } else {
        resyncWallpaperDisplay(true);
      }
    });

    screen.on?.('display-added', () => {
      if (!wallpaperWindow || wallpaperWindow.isDestroyed() || !currentStatus.active) return;
      resyncWallpaperDisplay(true);
    });

    const handleWakeResync = () => {
      if (!wallpaperWindow || wallpaperWindow.isDestroyed() || !currentStatus.active) return;
      const timer = setTimeout(() => {
        if (!wallpaperWindow || wallpaperWindow.isDestroyed() || !currentStatus.active) return;
        resyncWallpaperDisplay(false);
      }, 1000);
      timer.unref?.();
      resyncTimers.push(timer);
    };

    powerMonitor?.on?.('resume', handleWakeResync);
    powerMonitor?.on?.('unlock-screen', handleWakeResync);
  }
}
