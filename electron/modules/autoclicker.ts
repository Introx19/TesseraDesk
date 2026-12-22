import { ipcMain, globalShortcut } from 'electron';
import { createRequire } from 'node:module';
import { appState } from './state';

interface RobotAutoclicker {
  mouseToggle: (down: string, button: string) => void;
}

const require = createRequire(import.meta.url);
let cachedRobot: RobotAutoclicker | null = null;

function getRobot(): RobotAutoclicker {
  if (!cachedRobot) {
    cachedRobot = require('robotjs') as RobotAutoclicker;
  }
  return cachedRobot;
}

let autoclickerIntervalId: ReturnType<typeof setTimeout> | null = null;
let autoclickerActive = false;
let autoclickerEnabled = false;
let clickerGeneration = 0;
let currentAutoclickerHotkey = '';
let lastAutoclickerError = '';
let currentAutoclickerConfig = {
  interval: 100,
  intervalUnit: 'ms' as 'ms' | 's' | 'm',
  button: 'left' as 'left' | 'right' | 'middle',
  randomizeMs: 0,
  clickDelay: 10
};

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

function broadcastAutoclickerState(isActive: boolean) {
  try {
    if (appState.mainWindow && !appState.mainWindow.isDestroyed()) {
      appState.mainWindow.webContents.send('autoclicker-state-changed', isActive);
    }
    const sent = new Set<unknown>();
    for (const key of ['autoclicker', 'autoClicker'] as const) {
      const toolWin = appState.toolWindows?.[key];
      if (toolWin && !sent.has(toolWin) && !toolWin.isDestroyed()) {
        sent.add(toolWin);
        toolWin.webContents.send('autoclicker-state-changed', isActive);
      }
    }
  } catch {
    // Window may already be destroyed during shutdown
  }
}

function broadcastAutoclickerError(errorMsg: string) {
  try {
    if (appState.mainWindow && !appState.mainWindow.isDestroyed()) {
      appState.mainWindow.webContents.send('autoclicker-error', errorMsg);
    }
    const sent = new Set<unknown>();
    for (const key of ['autoclicker', 'autoClicker'] as const) {
      const toolWin = appState.toolWindows?.[key];
      if (toolWin && !sent.has(toolWin) && !toolWin.isDestroyed()) {
        sent.add(toolWin);
        toolWin.webContents.send('autoclicker-error', errorMsg);
      }
    }
  } catch {
    // Window may already be destroyed during shutdown
  }
}

function getAutoclickerDelay(): number {
  let base = Math.max(1, currentAutoclickerConfig.interval ?? 100);
  if (currentAutoclickerConfig.intervalUnit === 's') base *= 1000;
  if (currentAutoclickerConfig.intervalUnit === 'm') base *= 60000;
  if (currentAutoclickerConfig.randomizeMs > 0) {
    const delta = (Math.random() * 2 - 1) * currentAutoclickerConfig.randomizeMs;
    base = Math.max(1, base + delta);
  }
  return Math.max(1, Math.round(base));
}

async function executeAutoclick(gen: number) {
  if (!autoclickerActive || gen !== clickerGeneration) return;
  try {
    const btn = currentAutoclickerConfig.button || 'left';
    const clickDelay = Math.max(1, currentAutoclickerConfig.clickDelay ?? 10);
    const robot = getRobot();
    robot.mouseToggle("down", btn);
    await sleep(clickDelay);
    robot.mouseToggle("up", btn);
    if (lastAutoclickerError) {
      lastAutoclickerError = '';
      broadcastAutoclickerError('');
    }
  } catch (err) {
    console.error('Autoclicker error:', err);
    lastAutoclickerError = err instanceof Error ? err.message : String(err);
    broadcastAutoclickerError(lastAutoclickerError);
  }
  if (autoclickerActive && gen === clickerGeneration) {
    autoclickerIntervalId = setTimeout(() => executeAutoclick(gen), getAutoclickerDelay());
  }
}

function startAutoclicker() {
  if (!autoclickerEnabled) return;
  if (autoclickerActive) return;
  autoclickerActive = true;
  const gen = ++clickerGeneration;
  broadcastAutoclickerState(true);
  executeAutoclick(gen);
}

export function stopAutoclicker() {
  clickerGeneration++;
  if (!autoclickerActive) return;
  autoclickerActive = false;
  if (autoclickerIntervalId) {
    clearTimeout(autoclickerIntervalId);
    autoclickerIntervalId = null;
  }
  broadcastAutoclickerState(false);
}

function toggleAutoclicker() {
  if (!autoclickerEnabled) return;
  if (autoclickerActive) {
    stopAutoclicker();
  } else {
    startAutoclicker();
  }
}

export function initAutoclicker() {
  if (typeof ipcMain.handle === 'function') {
    ipcMain.handle('get-autoclicker-state', () => ({
      active: autoclickerActive,
      error: lastAutoclickerError,
    }));
  }

  ipcMain.on(
    'set-autoclicker-config',
    (
      _event,
      hotkey: string,
      interval: number,
      intervalUnit: 'ms' | 's' | 'm',
      button: 'left' | 'right' | 'middle',
      randomizeMs: number,
      clickDelay: number,
      enabled?: boolean
    ) => {
      if (typeof enabled === 'boolean') {
        autoclickerEnabled = enabled;
      }
      currentAutoclickerConfig = {
        interval: Number.isFinite(interval) ? Math.max(1, Math.round(interval)) : 100,
        intervalUnit: intervalUnit === 's' || intervalUnit === 'm' ? intervalUnit : 'ms',
        button: button === 'right' || button === 'middle' ? button : 'left',
        randomizeMs: Number.isFinite(randomizeMs) ? Math.max(0, Math.round(randomizeMs)) : 0,
        clickDelay: Number.isFinite(clickDelay) ? Math.max(1, Math.min(200, Math.round(clickDelay))) : 10,
      };
      if (!autoclickerEnabled) {
        stopAutoclicker();
        if (currentAutoclickerHotkey) {
          try {
            if (globalShortcut.isRegistered(currentAutoclickerHotkey)) {
              globalShortcut.unregister(currentAutoclickerHotkey);
            }
          } catch {
            // Ignore if hotkey was already unregistered or invalid
          }
          currentAutoclickerHotkey = '';
        }
        return;
      }
      if (hotkey !== currentAutoclickerHotkey) {
        if (currentAutoclickerHotkey) {
          try {
            if (globalShortcut.isRegistered(currentAutoclickerHotkey)) {
              globalShortcut.unregister(currentAutoclickerHotkey);
            }
          } catch {
            // Ignore if hotkey was already unregistered or invalid
          }
          currentAutoclickerHotkey = '';
        }
        if (hotkey) {
          try {
            const registered = globalShortcut.register(hotkey, () => {
              toggleAutoclicker();
            });
            if (registered) {
              currentAutoclickerHotkey = hotkey;
              if (lastAutoclickerError) {
                lastAutoclickerError = '';
                broadcastAutoclickerError('');
              }
            } else {
              lastAutoclickerError = `Failed to register hotkey: ${hotkey}`;
              broadcastAutoclickerError(lastAutoclickerError);
            }
          } catch (err) {
            console.error('Failed to register autoclicker shortcut:', err);
            lastAutoclickerError = err instanceof Error ? err.message : String(err);
            broadcastAutoclickerError(lastAutoclickerError);
          }
        } else if (lastAutoclickerError) {
          lastAutoclickerError = '';
          broadcastAutoclickerError('');
        }
      }
    }
  );
}
