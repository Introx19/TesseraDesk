// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';

interface MockWallpaperWin {
  opts: Record<string, unknown>;
  listeners: Map<string, Array<() => void>>;
  isDestroyed: ReturnType<typeof vi.fn>;
  close: ReturnType<typeof vi.fn>;
  loadURL: ReturnType<typeof vi.fn>;
  loadFile: ReturnType<typeof vi.fn>;
  setIgnoreMouseEvents: ReturnType<typeof vi.fn>;
  setBounds: ReturnType<typeof vi.fn>;
  setFocusable: ReturnType<typeof vi.fn>;
  setAlwaysOnTop: ReturnType<typeof vi.fn>;
  show: ReturnType<typeof vi.fn>;
  showInactive: ReturnType<typeof vi.fn>;
  getNativeWindowHandle: ReturnType<typeof vi.fn>;
  webContents: { send: ReturnType<typeof vi.fn> };
  on: (event: string, cb: () => void) => void;
  emit: (event: string) => void;
}

const mocks = vi.hoisted(() => ({
  ipcHandlers: new Map<string, (...args: unknown[]) => unknown>(),
  screenListeners: new Map<string, Array<(...args: unknown[]) => void>>(),
  createdWindows: [] as MockWallpaperWin[],
  koffiLoadCount: 0,
  displays: [
    { id: 1, label: 'Primary Monitor', bounds: { x: 0, y: 0, width: 1920, height: 1080 } },
    { id: 2, label: '', bounds: { x: 1920, y: 0, width: 2560, height: 1440 } },
  ],
}));

vi.mock('node:module', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:module')>();
  return {
    ...actual,
    createRequire: () => (id: string) => {
      if (id === 'koffi') {
        mocks.koffiLoadCount += 1;
        return {
          load: vi.fn(() => ({
            func: vi.fn(() => vi.fn(() => 0)),
          })),
          struct: vi.fn(() => 'RECT'),
          proto: vi.fn(() => 'EnumWindowsProc'),
          resolve: vi.fn(() => {
            throw new Error('not registered');
          }),
        };
      }
      return actual.createRequire(import.meta.url)(id);
    },
  };
});

vi.mock('electron', () => {
  const BrowserWindowMock = vi.fn(function (this: MockWallpaperWin, opts: Record<string, unknown>) {
    const listeners = new Map<string, Array<() => void>>();
    const instance: MockWallpaperWin = {
      opts,
      listeners,
      isDestroyed: vi.fn(() => false),
      close: vi.fn(() => {
        for (const cb of listeners.get('closed') ?? []) cb();
      }),
      loadURL: vi.fn(),
      loadFile: vi.fn(),
      setIgnoreMouseEvents: vi.fn(),
      setBounds: vi.fn(),
      setFocusable: vi.fn(),
      setAlwaysOnTop: vi.fn(),
      show: vi.fn(),
      showInactive: vi.fn(),
      getNativeWindowHandle: vi.fn(() => Buffer.alloc(8)),
      webContents: { send: vi.fn() },
      on: (event: string, cb: () => void) => {
        const list = listeners.get(event) ?? [];
        list.push(cb);
        listeners.set(event, list);
      },
      emit: (event: string) => {
        for (const cb of listeners.get(event) ?? []) cb();
      },
    };
    mocks.createdWindows.push(instance);
    return instance;
  });

  return {
    BrowserWindow: BrowserWindowMock,
    ipcMain: {
      handle: vi.fn((channel: string, handler: (...args: unknown[]) => unknown) => {
        mocks.ipcHandlers.set(channel, handler);
      }),
      on: vi.fn(),
    },
    screen: {
      getAllDisplays: vi.fn(() => mocks.displays),
      getPrimaryDisplay: vi.fn(() => mocks.displays[0]),
      dipToScreenRect: vi.fn((_win: unknown, rect: unknown) => rect),
      on: vi.fn((event: string, cb: (...args: unknown[]) => void) => {
        const list = mocks.screenListeners.get(event) ?? [];
        list.push(cb);
        mocks.screenListeners.set(event, list);
      }),
    },
    powerMonitor: {
      on: vi.fn(),
    },
  };
});

import { BrowserWindow } from 'electron';
import { appState } from '../electron/modules/state';
import { initWallpaperManager, clearWallpaper } from '../electron/modules/wallpaperManager';

describe('wallpaperManager', () => {
  let mainSendMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mocks.ipcHandlers.clear();
    mocks.createdWindows.length = 0;
    mocks.koffiLoadCount = 0;
    vi.mocked(BrowserWindow).mockClear();

    mainSendMock = vi.fn();
    appState.mainWindow = {
      isDestroyed: () => false,
      webContents: { send: mainSendMock },
    } as unknown as Electron.BrowserWindow;

    process.env.DIST = '/fake/dist';
    delete process.env.VITE_DEV_SERVER_URL;

    initWallpaperManager();
    // Ensure clean disabled state before each test
    const setEnabled = mocks.ipcHandlers.get('set-wallpaper-enabled')!;
    setEnabled({}, false);
    mainSendMock.mockClear();
  });

  it('rejects set-wallpaper-target when wallpaperEnabled is false without creating BrowserWindow or loading koffi', () => {
    const setTarget = mocks.ipcHandlers.get('set-wallpaper-target')!;
    const result = setTarget({}, 'worldClock', 1, false);

    expect(result).toEqual({ success: false, error: 'Wallpaper DLC is disabled' });
    expect(BrowserWindow).not.toHaveBeenCalled();
    expect(mocks.createdWindows).toHaveLength(0);
    expect(mocks.koffiLoadCount).toBe(0);
  });

  it('returns mapped displays from get-displays', () => {
    const getDisplays = mocks.ipcHandlers.get('get-displays')!;
    const displays = getDisplays({});

    expect(displays).toEqual([
      { id: 1, label: 'Primary Monitor', bounds: { x: 0, y: 0, width: 1920, height: 1080 }, isPrimary: true },
      { id: 2, label: 'Display 2', bounds: { x: 1920, y: 0, width: 2560, height: 1440 }, isPrimary: false },
    ]);
  });

  it('validates target names and rejects unsafe paths when enabled', () => {
    const setEnabled = mocks.ipcHandlers.get('set-wallpaper-enabled')!;
    const setTarget = mocks.ipcHandlers.get('set-wallpaper-target')!;

    setEnabled({}, true);

    expect(setTarget({}, '')).toEqual({ success: false, error: 'Invalid wallpaper target' });
    expect(setTarget({}, '../secret')).toEqual({ success: false, error: 'Invalid wallpaper target' });
    expect(setTarget({}, 'foo/bar')).toEqual({ success: false, error: 'Invalid wallpaper target' });
    expect(setTarget({}, 'plugin-')).toEqual({ success: false, error: 'Invalid wallpaper target' });
    expect(BrowserWindow).not.toHaveBeenCalled();
  });

  it('creates wallpaper BrowserWindow for valid target when enabled and clears status when disabled', () => {
    const setEnabled = mocks.ipcHandlers.get('set-wallpaper-enabled')!;
    const setTarget = mocks.ipcHandlers.get('set-wallpaper-target')!;
    const getStatus = mocks.ipcHandlers.get('get-wallpaper-status')!;

    setEnabled({}, true);

    const res = setTarget({}, 'plugin-com.me.clock', 2, false) as {
      success: boolean;
      status: Record<string, unknown>;
    };

    expect(res.success).toBe(true);
    expect(mocks.createdWindows).toHaveLength(1);
    const win = mocks.createdWindows[0];
    expect(win.opts).toMatchObject({
      x: 1920,
      y: 0,
      width: 2560,
      height: 1440,
      frame: false,
      skipTaskbar: true,
      transparent: false,
      backgroundColor: '#0a0a0f',
      resizable: true,
      hasShadow: false,
      show: false,
    });
    expect(win.setIgnoreMouseEvents).not.toHaveBeenCalled();
    expect(win.showInactive).toHaveBeenCalledTimes(1);
    expect(win.loadFile).toHaveBeenCalledWith(
      expect.stringContaining('index.html'),
      { hash: '/plugin-com.me.clock' },
    );
    expect(getStatus({})).toEqual({
      active: true,
      target: 'plugin-com.me.clock',
      displayId: 2,
      interactive: true,
      fallbackMode: true,
    });
    expect(mainSendMock).toHaveBeenCalledWith('wallpaper-status-changed', {
      active: true,
      target: 'plugin-com.me.clock',
      displayId: 2,
      interactive: true,
      fallbackMode: true,
    });

    // Disabling via set-wallpaper-enabled(false) clears window and resets status
    setEnabled({}, false);
    expect(win.close).toHaveBeenCalledTimes(1);
    expect(getStatus({})).toEqual({
      active: false,
      target: null,
      displayId: null,
      interactive: false,
      fallbackMode: false,
    });
    expect(mainSendMock).toHaveBeenLastCalledWith('wallpaper-status-changed', {
      active: false,
      target: null,
      displayId: null,
      interactive: false,
      fallbackMode: false,
    });
  });

  it('clearWallpaper closes active window and resets status', () => {
    const setEnabled = mocks.ipcHandlers.get('set-wallpaper-enabled')!;
    const setTarget = mocks.ipcHandlers.get('set-wallpaper-target')!;
    const getStatus = mocks.ipcHandlers.get('get-wallpaper-status')!;

    setEnabled({}, true);
    setTarget({}, 'worldClock', 1, true);
    expect(mocks.createdWindows).toHaveLength(1);
    const win = mocks.createdWindows[0];
    expect(win.setIgnoreMouseEvents).not.toHaveBeenCalled();
    expect(win.showInactive).toHaveBeenCalledTimes(1);

    clearWallpaper();
    expect(win.close).toHaveBeenCalledTimes(1);
    expect(getStatus({})).toEqual({
      active: false,
      target: null,
      displayId: null,
      interactive: false,
      fallbackMode: false,
    });
  });

  it('preserves requestedDisplayId across fallback and moves to it when display-added fires', () => {
    const originalDisplays = [...mocks.displays];
    mocks.displays = [originalDisplays[0]];

    const setEnabled = mocks.ipcHandlers.get('set-wallpaper-enabled')!;
    const setTarget = mocks.ipcHandlers.get('set-wallpaper-target')!;
    const getStatus = mocks.ipcHandlers.get('get-wallpaper-status')!;

    setEnabled({}, true);
    setTarget({}, 'wallpaper', 2, true);

    expect(getStatus({})).toMatchObject({
      active: true,
      displayId: 1,
      fallbackMode: true,
    });

    // Requested display #2 comes online after boot
    mocks.displays = originalDisplays;
    for (const cb of mocks.screenListeners.get('display-added') ?? []) {
      cb();
    }

    expect(getStatus({})).toMatchObject({
      active: true,
      displayId: 2,
      fallbackMode: true,
    });
    expect(mocks.createdWindows[0].setBounds).toHaveBeenLastCalledWith(originalDisplays[1].bounds);

    clearWallpaper();
    mocks.displays = originalDisplays;
  });

  it('clears pending stabilization timers when clearWallpaper() is called', () => {
    vi.useFakeTimers();
    try {
      const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout');
      const setEnabled = mocks.ipcHandlers.get('set-wallpaper-enabled')!;
      const setTarget = mocks.ipcHandlers.get('set-wallpaper-target')!;

      setEnabled({}, true);
      setTarget({}, 'wallpaper', 1, true);
      expect(mocks.createdWindows).toHaveLength(1);

      clearWallpaper();
      expect(clearTimeoutSpy).toHaveBeenCalled();

      // Advancing timers after clearWallpaper should not throw or recreate windows
      vi.advanceTimersByTime(15000);
      expect(mocks.createdWindows).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
