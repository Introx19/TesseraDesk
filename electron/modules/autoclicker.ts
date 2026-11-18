import { ipcMain, globalShortcut } from 'electron';
import { createRequire } from 'node:module';
import { appState } from './state';

const require = createRequire(import.meta.url);
const robot = require('robotjs') as { mouseToggle: (down: string, button: string) => void };

let autoclickerIntervalId: ReturnType<typeof setTimeout> | null = null;
let autoclickerActive = false;
let currentAutoclickerHotkey = '';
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

async function executeAutoclick() {
  if (!autoclickerActive) return;
  try {
    const btn = currentAutoclickerConfig.button || 'left';
    const clickDelay = Math.max(1, currentAutoclickerConfig.clickDelay ?? 10);
    robot.mouseToggle("down", btn);
    await sleep(clickDelay);
    robot.mouseToggle("up", btn);
  } catch (err) {
    console.error('Autoclicker error:', err);
  }
  if (autoclickerActive) {
    autoclickerIntervalId = setTimeout(executeAutoclick, getAutoclickerDelay());
  }
}

function startAutoclicker() {
  if (autoclickerActive) return;
  autoclickerActive = true;
  broadcastAutoclickerState(true);
  executeAutoclick();
}

function stopAutoclicker() {
  if (!autoclickerActive) return;
  autoclickerActive = false;
  if (autoclickerIntervalId) {
    clearTimeout(autoclickerIntervalId);
    autoclickerIntervalId = null;
  }
  broadcastAutoclickerState(false);
}

function toggleAutoclicker() {
  if (autoclickerActive) {
    stopAutoclicker();
  } else {
    startAutoclicker();
  }
}

export function initAutoclicker() {
  ipcMain.on(
    'set-autoclicker-config',
    (
      _event,
      hotkey: string,
      interval: number,
      intervalUnit: 'ms' | 's' | 'm',
      button: 'left' | 'right' | 'middle',
      randomizeMs: number,
      clickDelay: number
    ) => {
      currentAutoclickerConfig = {
        interval: Number.isFinite(interval) ? Math.max(1, Math.round(interval)) : 100,
        intervalUnit: intervalUnit === 's' || intervalUnit === 'm' ? intervalUnit : 'ms',
        button: button === 'right' || button === 'middle' ? button : 'left',
        randomizeMs: Number.isFinite(randomizeMs) ? Math.max(0, Math.round(randomizeMs)) : 0,
        clickDelay: Number.isFinite(clickDelay) ? Math.max(1, Math.min(200, Math.round(clickDelay))) : 10,
      };
      if (hotkey !== currentAutoclickerHotkey) {
        if (currentAutoclickerHotkey) {
          try {
            globalShortcut.unregister(currentAutoclickerHotkey);
          } catch {
            // Ignore if hotkey was already unregistered or invalid
          }
        }
        currentAutoclickerHotkey = hotkey;
        if (hotkey) {
          try {
            globalShortcut.register(hotkey, () => {
              toggleAutoclicker();
            });
          } catch (err) {
            console.error('Failed to register autoclicker shortcut:', err);
          }
        }
      }
    }
  );
}
