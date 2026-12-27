// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

interface MockWinInstance {
  opts: Record<string, unknown>;
  listeners: Map<string, Array<() => void>>;
  isDestroyed: ReturnType<typeof vi.fn>;
  isMaximized: ReturnType<typeof vi.fn>;
  isFullScreen: ReturnType<typeof vi.fn>;
  maximize: ReturnType<typeof vi.fn>;
  unmaximize: ReturnType<typeof vi.fn>;
  setFullScreen: ReturnType<typeof vi.fn>;
  setAlwaysOnTop: ReturnType<typeof vi.fn>;
  loadURL: ReturnType<typeof vi.fn>;
  loadFile: ReturnType<typeof vi.fn>;
  webContents: { send: ReturnType<typeof vi.fn> };
  on: (event: string, cb: () => void) => void;
  emit: (event: string) => void;
}

const mocks = vi.hoisted(() => ({
  tempUserDataDir: '',
  ipcHandlers: new Map<string, (...args: unknown[]) => unknown>(),
  shellOpenExternal: vi.fn(() => Promise.resolve()),
  createdWindows: [] as MockWinInstance[],
  senderWindow: null as MockWinInstance | null,
}));

vi.mock('electron', () => {
  const BrowserWindowMock = vi.fn(function (this: MockWinInstance, opts: Record<string, unknown>) {
    const listeners = new Map<string, Array<() => void>>();
    const instance: MockWinInstance = {
      opts,
      listeners,
      isDestroyed: vi.fn(() => false),
      isMaximized: vi.fn(() => false),
      isFullScreen: vi.fn(() => false),
      maximize: vi.fn(),
      unmaximize: vi.fn(),
      setFullScreen: vi.fn(),
      setAlwaysOnTop: vi.fn(),
      loadURL: vi.fn(),
      loadFile: vi.fn(),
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
  }) as unknown as {
    new (opts: Record<string, unknown>): MockWinInstance;
    fromWebContents: (wc: unknown) => MockWinInstance | null;
  };

  BrowserWindowMock.fromWebContents = vi.fn(() => mocks.senderWindow);

  return {
    app: {
      getPath: vi.fn(() => mocks.tempUserDataDir),
      getAppPath: vi.fn(() => process.cwd()),
      getVersion: vi.fn(() => '1.9.0'),
    },
    BrowserWindow: BrowserWindowMock,
    ipcMain: {
      on: vi.fn((channel: string, handler: (...args: unknown[]) => unknown) => {
        mocks.ipcHandlers.set(channel, handler);
      }),
      handle: vi.fn(),
    },
    screen: {
      getCursorScreenPoint: vi.fn(() => ({ x: 0, y: 0 })),
      getDisplayNearestPoint: vi.fn(() => ({ workArea: { x: 0, y: 0, width: 1920, height: 1080 } })),
      getDisplayMatching: vi.fn(() => ({ workArea: { x: 0, y: 0, width: 1920, height: 1080 } })),
      getPrimaryDisplay: vi.fn(() => ({ workArea: { x: 0, y: 0 }, workAreaSize: { width: 1920, height: 1080 } })),
    },
    shell: { openExternal: mocks.shellOpenExternal },
    globalShortcut: { register: vi.fn(), unregister: vi.fn() },
    dialog: { showOpenDialog: vi.fn() },
    Tray: vi.fn(),
    Menu: { buildFromTemplate: vi.fn() },
    nativeImage: { createFromPath: vi.fn(() => ({ resize: vi.fn() })) },
  };
});

import { getPluginWindowConfig, TRUSTED_PUBLIC_KEYS, verifyPluginSignature } from '../electron/modules/pluginManager';
import { initWindowManager, openToolWin } from '../electron/modules/windowManager';
import { initSystemHandlers } from '../electron/modules/systemHandlers';
import { appState } from '../electron/modules/state';

describe('Electron window, plugin config, and open-external handlers', () => {
  beforeEach(() => {
    mocks.tempUserDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'flowdesk-test-'));
    mocks.ipcHandlers.clear();
    mocks.createdWindows.length = 0;
    mocks.senderWindow = null;
    mocks.shellOpenExternal.mockReset();
    mocks.shellOpenExternal.mockImplementation(() => Promise.resolve());
    process.env.DIST = path.join(mocks.tempUserDataDir, 'dist');
  });

  afterEach(() => {
    for (const key of Object.keys(appState.toolWindows)) {
      delete appState.toolWindows[key];
    }
    appState.mainWindow = null;
    fs.rmSync(mocks.tempUserDataDir, { recursive: true, force: true });
  });

  it('reads transparent and edgeToEdge booleans in getPluginWindowConfig', () => {
    const pluginDir = path.join(mocks.tempUserDataDir, 'plugins', 'my-plugin');
    fs.mkdirSync(pluginDir, { recursive: true });
    fs.writeFileSync(
      path.join(pluginDir, 'manifest.json'),
      JSON.stringify({
        id: 'com.test.edge',
        name: 'Edge Plugin',
        windowSize: {
          width: 1200,
          height: 800,
          minWidth: 640,
          minHeight: 480,
          alwaysOnTop: false,
          transparent: false,
          edgeToEdge: true,
        },
      }),
      'utf8'
    );

    expect(getPluginWindowConfig('com.test.edge')).toEqual({
      width: 1200,
      height: 800,
      minWidth: 640,
      minHeight: 480,
      alwaysOnTop: false,
      transparent: false,
      edgeToEdge: true,
    });
  });

  it('uses plugin transparent config and emits window-maximized / window-fullscreen on tool windows', () => {
    const pluginDir = path.join(mocks.tempUserDataDir, 'plugins', 'opaque-plugin');
    fs.mkdirSync(pluginDir, { recursive: true });
    fs.writeFileSync(
      path.join(pluginDir, 'manifest.json'),
      JSON.stringify({
        id: 'com.test.opaque',
        name: 'Opaque Plugin',
        windowSize: { transparent: false, edgeToEdge: true },
      }),
      'utf8'
    );

    openToolWin('plugin-com.test.opaque');
    expect(mocks.createdWindows).toHaveLength(1);
    const win = mocks.createdWindows[0];
    expect(win.opts.transparent).toBe(false);
    expect(win.opts.backgroundColor).toBe('#0a0a0f');

    win.isMaximized.mockReturnValue(true);
    win.isFullScreen.mockReturnValue(false);
    win.emit('maximize');
    expect(win.webContents.send).toHaveBeenCalledWith('window-maximized', true);
    expect(win.webContents.send).toHaveBeenCalledWith('window-fullscreen', false);

    win.isMaximized.mockReturnValue(false);
    win.isFullScreen.mockReturnValue(true);
    win.emit('enter-full-screen');
    expect(win.webContents.send).toHaveBeenCalledWith('window-maximized', true);
    expect(win.webContents.send).toHaveBeenCalledWith('window-fullscreen', true);

    win.isFullScreen.mockReturnValue(false);
    win.emit('leave-full-screen');
    expect(win.webContents.send).toHaveBeenCalledWith('window-maximized', false);
    expect(win.webContents.send).toHaveBeenCalledWith('window-fullscreen', false);
  });

  it('handles set-always-on-top, window-toggle-maximize, and window-toggle-fullscreen for sender window', () => {
    initWindowManager();
    openToolWin('calc');
    const toolWin = mocks.createdWindows[0];
    expect(toolWin.opts.transparent).toBe(true);
    expect(toolWin.opts.backgroundColor).toBeUndefined();
    expect('backgroundColor' in toolWin.opts).toBe(false);
    mocks.senderWindow = toolWin;

    const setAlwaysOnTop = mocks.ipcHandlers.get('set-always-on-top')!;
    setAlwaysOnTop({ sender: {} }, true);
    expect(toolWin.setAlwaysOnTop).toHaveBeenCalledWith(true, 'screen-saver');

    const toggleMax = mocks.ipcHandlers.get('window-toggle-maximize')!;
    toolWin.isFullScreen.mockReturnValue(true);
    toggleMax({ sender: {} });
    expect(toolWin.setFullScreen).toHaveBeenCalledWith(false);
    expect(toolWin.maximize).not.toHaveBeenCalled();

    toolWin.isFullScreen.mockReturnValue(false);
    toolWin.isMaximized.mockReturnValue(false);
    toggleMax({ sender: {} });
    expect(toolWin.maximize).toHaveBeenCalledTimes(1);

    toolWin.isMaximized.mockReturnValue(true);
    toggleMax({ sender: {} });
    expect(toolWin.unmaximize).toHaveBeenCalledTimes(1);

    const toggleFullscreen = mocks.ipcHandlers.get('window-toggle-fullscreen')!;
    toolWin.setFullScreen.mockClear();
    toolWin.isFullScreen.mockReturnValue(false);
    toggleFullscreen({ sender: {} });
    expect(toolWin.setFullScreen).toHaveBeenCalledWith(true);
  });

  it('validates http(s) URLs in open-external and catches shell.openExternal rejections', async () => {
    initSystemHandlers();
    const openExternalHandler = mocks.ipcHandlers.get('open-external')!;

    openExternalHandler({}, 'file:///C:/Windows/System32/calc.exe');
    openExternalHandler({}, 'javascript:alert(1)');
    openExternalHandler({}, 'data:text/html,<script>alert(1)</script>');
    openExternalHandler({}, 'plugin://localhost/C:/plugins/p1/index.js');
    openExternalHandler({}, 'ms-msdt:/id PCWDiagnostic /skip force');
    openExternalHandler({}, 'https://example.com/\n');
    openExternalHandler({}, 'https://example.com/' + 'a'.repeat(2030));
    openExternalHandler({}, 12345);
    expect(mocks.shellOpenExternal).not.toHaveBeenCalled();

    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      mocks.shellOpenExternal.mockRejectedValueOnce(new Error('launch failed'));
      openExternalHandler({}, 'https://example.com/docs');
      expect(mocks.shellOpenExternal).toHaveBeenCalledWith('https://example.com/docs');
      await Promise.resolve();
      await Promise.resolve();
      expect(errSpy).toHaveBeenCalled();
    } finally {
      errSpy.mockRestore();
    }
  });

  it('verifies plugin signatures against TRUSTED_PUBLIC_KEYS and rejects missing or tampered signatures', () => {
    expect(TRUSTED_PUBLIC_KEYS).toHaveLength(2);
    expect(new Set(TRUSTED_PUBLIC_KEYS).size).toBe(2);
    for (const key of TRUSTED_PUBLIC_KEYS) {
      expect(key).toContain('BEGIN PUBLIC KEY');
    }

    const pluginDir = path.join(mocks.tempUserDataDir, 'plugins', 'sig-test');
    fs.mkdirSync(pluginDir, { recursive: true });
    const mainPath = path.join(pluginDir, 'index.js');
    fs.writeFileSync(mainPath, 'export function mount() {}', 'utf-8');

    expect(verifyPluginSignature({ id: 'sig-test', name: 'Sig Test', version: '1.0.0' }, mainPath)).toBe(false);
    expect(verifyPluginSignature({ id: 'sig-test', name: 'Sig Test', version: '1.0.0', signature: 'not-valid-base64-sig' }, mainPath)).toBe(false);
  });
});
