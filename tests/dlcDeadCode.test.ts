// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  ipcHandlers: new Map<string, (...args: unknown[]) => unknown>(),
  registeredShortcuts: new Set<string>(),
  registerMock: vi.fn((shortcut: string) => {
    mocks.registeredShortcuts.add(shortcut);
    return true;
  }),
  unregisterMock: vi.fn((shortcut: string) => {
    mocks.registeredShortcuts.delete(shortcut);
  }),
  isRegisteredMock: vi.fn((shortcut: string) => mocks.registeredShortcuts.has(shortcut)),
  robotMock: {
    mouseToggle: vi.fn(),
    typeString: vi.fn(),
    keyTap: vi.fn(),
  },
}));

vi.mock('node:module', () => ({
  createRequire: () => (id: string) => {
    if (id === 'robotjs') return mocks.robotMock;
    throw new Error(`Unexpected require: ${id}`);
  },
}));

vi.mock('electron', () => ({
  ipcMain: {
    on: vi.fn((channel: string, handler: (...args: unknown[]) => unknown) => {
      mocks.ipcHandlers.set(channel, handler);
    }),
  },
  globalShortcut: {
    register: mocks.registerMock,
    unregister: mocks.unregisterMock,
    isRegistered: mocks.isRegisteredMock,
  },
  clipboard: {
    readText: vi.fn(() => ''),
    writeText: vi.fn(),
  },
}));

import { initAutoclicker } from '../electron/modules/autoclicker';
import { initHumanTyper } from '../electron/modules/humanTyper';
import { appState } from '../electron/modules/state';

describe('DLC dead-code gating', () => {
  beforeEach(() => {
    mocks.ipcHandlers.clear();
    mocks.registeredShortcuts.clear();
    mocks.registerMock.mockClear();
    mocks.unregisterMock.mockClear();
    mocks.isRegisteredMock.mockClear();
    mocks.robotMock.mouseToggle.mockClear();
    mocks.robotMock.typeString.mockClear();
    mocks.robotMock.keyTap.mockClear();
    appState.typerState.running = false;
    appState.typerState.paused = false;
    appState.appHumanTyperText = '';
    initAutoclicker();
    initHumanTyper();
  });

  describe('autoclicker', () => {
    it('does not register F6 when enabled is false', () => {
      const setConfig = mocks.ipcHandlers.get('set-autoclicker-config');
      expect(setConfig).toBeDefined();

      setConfig!({}, 'F6', 100, 'ms', 'left', 0, 10, false);

      expect(mocks.registerMock).not.toHaveBeenCalled();
      expect(mocks.registeredShortcuts.has('F6')).toBe(false);
    });

    it('unregisters F6 when disabled after being enabled', () => {
      const setConfig = mocks.ipcHandlers.get('set-autoclicker-config');
      expect(setConfig).toBeDefined();

      setConfig!({}, 'F6', 100, 'ms', 'left', 0, 10, true);
      expect(mocks.registerMock).toHaveBeenCalledWith('F6', expect.any(Function));
      expect(mocks.registeredShortcuts.has('F6')).toBe(true);

      mocks.registerMock.mockClear();
      setConfig!({}, 'F6', 100, 'ms', 'left', 0, 10, false);

      expect(mocks.unregisterMock).toHaveBeenCalledWith('F6');
      expect(mocks.registeredShortcuts.has('F6')).toBe(false);
      expect(mocks.registerMock).not.toHaveBeenCalled();
    });
  });

  describe('humanTyper', () => {
    const defaultConfig = {
      speed: 95,
      errors: 0,
      thinkPct: 0,
      thinkMin: 0,
      thinkMax: 0,
      enterMode: 'enter' as const,
    };

    it('does not register hotkeys or start typing when enabled is false', () => {
      const setConfig = mocks.ipcHandlers.get('set-human-typer-config');
      const startTyping = mocks.ipcHandlers.get('start-human-typing');
      expect(setConfig).toBeDefined();
      expect(startTyping).toBeDefined();

      setConfig!({}, 'F7', 'F8', 'F9', defaultConfig, false);
      expect(mocks.registerMock).not.toHaveBeenCalled();
      expect(mocks.registeredShortcuts.size).toBe(0);

      startTyping!({}, 'Hello world', defaultConfig);
      expect(appState.typerState.running).toBe(false);
      expect(mocks.robotMock.typeString).not.toHaveBeenCalled();
    });

    it('unregisters all 3 hotkeys and stops active typing when disabled', () => {
      const setConfig = mocks.ipcHandlers.get('set-human-typer-config');
      expect(setConfig).toBeDefined();

      setConfig!({}, 'F7', 'F8', 'F9', defaultConfig, true);
      expect(mocks.registerMock).toHaveBeenCalledTimes(3);
      expect(mocks.registeredShortcuts.has('F7')).toBe(true);
      expect(mocks.registeredShortcuts.has('F8')).toBe(true);
      expect(mocks.registeredShortcuts.has('F9')).toBe(true);

      appState.typerState.running = true;
      appState.typerState.paused = true;
      mocks.registerMock.mockClear();

      setConfig!({}, 'F7', 'F8', 'F9', defaultConfig, false);
      expect(mocks.unregisterMock).toHaveBeenCalledWith('F7');
      expect(mocks.unregisterMock).toHaveBeenCalledWith('F8');
      expect(mocks.unregisterMock).toHaveBeenCalledWith('F9');
      expect(mocks.registeredShortcuts.size).toBe(0);
      expect(mocks.registerMock).not.toHaveBeenCalled();
      expect(appState.typerState.running).toBe(false);
      expect(appState.typerState.paused).toBe(false);
    });
  });
});
