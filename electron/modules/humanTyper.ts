import { ipcMain, globalShortcut, clipboard } from 'electron';
import { createRequire } from 'node:module';
import type { HumanTyperConfig } from '../../src/types/global';
import { appState } from './state';

interface RobotTyper {
  typeString: (text: string) => void;
  keyTap: (key: string, modifier?: string | string[]) => void;
}

const require = createRequire(import.meta.url);
let cachedRobot: RobotTyper | null = null;

function getRobot(): RobotTyper {
  if (!cachedRobot) {
    cachedRobot = require('robotjs') as RobotTyper;
  }
  return cachedRobot;
}

let currentTyperHotkey = '';
let currentTyperStopHotkey = '';
let currentTyperPauseHotkey = '';
let humanTyperEnabled = false;
let activeRunId = 0;

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export interface NormalizedHumanTyperConfig {
  speed: number;
  errors: number;
  thinkPct: number;
  thinkMin: number;
  thinkMax: number;
  enterMode: 'enter' | 'shift+enter';
}

export function normalizeHumanTyperConfig(config: Partial<HumanTyperConfig> = {}): NormalizedHumanTyperConfig {
  const rawSpeed = config.speed ?? 95;
  const rawErrors = config.errors ?? 28;
  const rawThinkPct = config.thinkPct ?? 35;
  const rawThinkMin = config.thinkMin ?? 350;
  const rawThinkMax = config.thinkMax ?? 1400;

  const speed = Number.isFinite(rawSpeed) ? Math.max(1, rawSpeed) : 95;
  const errors = Number.isFinite(rawErrors) ? Math.max(0, Math.min(100, rawErrors)) : 28;
  const thinkPct = Number.isFinite(rawThinkPct) ? Math.max(0, Math.min(100, rawThinkPct)) : 35;
  const thinkMin = Number.isFinite(rawThinkMin) ? Math.max(0, rawThinkMin) : 350;
  const thinkMax = Number.isFinite(rawThinkMax) ? Math.max(thinkMin, rawThinkMax) : Math.max(thinkMin, 1400);
  const enterMode = config.enterMode === 'shift+enter' ? 'shift+enter' : 'enter';

  return { speed, errors, thinkPct, thinkMin, thinkMax, enterMode };
}

export function shouldTriggerChance(pct: number, roll = Math.random()): boolean {
  if (!Number.isFinite(pct) || pct <= 0) return false;
  return roll * 100 < pct;
}

export function broadcastHumanTyper(
  channel: 'human-typer-state' | 'human-typer-paused' | 'human-typer-error',
  payload: boolean | string
) {
  try {
    if (appState.mainWindow && !appState.mainWindow.isDestroyed()) {
      appState.mainWindow.webContents.send(channel, payload);
    }
    const toolWin = appState.toolWindows?.['humanTyper'];
    if (toolWin && !toolWin.isDestroyed()) {
      toolWin.webContents.send(channel, payload);
    }
  } catch {
    // Window may already be destroyed during shutdown
  }
}

const getTypoChar = (ch: string) => {
    const lower = ch.toLowerCase();
    const neighbors: Record<string, string> = {
        "q":"wa",     "w":"qase",   "e":"wsdr",   "r":"edft",   "t":"rfgy",   "y":"tghu",   "u":"yhji",   "i":"ujko",   "o":"iklp",   "p":"ol",
        "a":"qwsz",   "s":"awedxz", "d":"serfcx", "f":"drtgvc", "g":"ftyhbv", "h":"gyujnb", "j":"huikmn", "k":"jiolm",  "l":"kop",
        "z":"asx",    "x":"zsdc",   "c":"xdfv",   "v":"cfgb",   "b":"vghn",   "n":"bhjm",   "m":"njk",
        "й":"цф",     "ц":"уйвы",   "у":"кацв",   "к":"еуап",   "е":"нкпр",   "н":"геро",   "г":"шнл",    "ш":"щгд",    "щ":"зшж",    "з":"хщэ",
        "ф":"яцв",    "ы":"цвчф",   "в":"уасыч",  "а":"кпмв",   "п":"ериак",  "р":"нтоп",   "о":"гьтр",   "л":"шбдо",   "д":"щюл",    "ж":"зэ",
        "я":"чф",     "ч":"ясы",    "с":"чмив",   "м":"спак",   "и":"мптр",   "т":"иьро",   "ь":"тбло",   "б":"ьюд",    "ю":"бж"
    };
    if (!neighbors[lower]) return 'e';
    const opts = neighbors[lower];
    let t = opts.charAt(Math.floor(Math.random() * opts.length));
    if (ch !== lower) t = t.toUpperCase();
    return t;
};

export function stopHumanTyper() {
  activeRunId++;
  if (appState.typerState.running || appState.typerState.paused) {
    appState.typerState.running = false;
    appState.typerState.paused = false;
    broadcastHumanTyper('human-typer-state', false);
    broadcastHumanTyper('human-typer-paused', false);
  }
}

async function runHumanTyper(text: string, config: HumanTyperConfig) {
  const runId = ++activeRunId;
  appState.typerState.running = true;
  appState.typerState.paused = false;

  const {
    speed: baseDelay,
    errors: typoPct,
    thinkPct,
    thinkMin,
    thinkMax,
    enterMode,
  } = normalizeHumanTyperConfig(config);

  try {
    await sleep(500);

    let wordTyposRemaining = 0;

    for (let i = 0; i < text.length; i++) {
      if (!humanTyperEnabled || !appState.typerState.running || runId !== activeRunId) break;
      while (appState.typerState.paused) {
        if (!humanTyperEnabled || !appState.typerState.running || runId !== activeRunId) break;
        await sleep(100);
        if (!humanTyperEnabled || !appState.typerState.running || runId !== activeRunId) break;
      }
      if (!humanTyperEnabled || !appState.typerState.running || runId !== activeRunId) break;

      const ch = text[i];

      if (ch === '\r' && text[i + 1] === '\n') {
        continue;
      }

      if (ch === '.' && text.substring(i, i + 3) === '...') {
        try {
          getRobot().typeString('...');
        } catch {
          // robotjs may throw if active keyboard layout rejects direct string input
        }
        i += 2;
        await sleep(baseDelay + 2000);
        if (!humanTyperEnabled || !appState.typerState.running || runId !== activeRunId) break;
        continue;
      }

      const prev = i > 0 ? text[i - 1] : ' ';
      const isWordChar = (c: string) => /[\p{L}\p{N}_]/u.test(c);

      if (!isWordChar(prev) && isWordChar(ch)) {
        if (shouldTriggerChance(typoPct)) {
          wordTyposRemaining = Math.floor(Math.random() * 3) + 1;
        }
      }

      let actualDelay = baseDelay;
      const r = Math.random() * 100;
      if (r <= 14) actualDelay = Math.max(25, baseDelay - 35) + Math.random() * 10;
      else if (r <= 38) actualDelay = baseDelay + 25 + Math.random() * 60;
      else actualDelay = Math.max(20, baseDelay - 10) + Math.random() * 20;

      if (typoPct > 0 && wordTyposRemaining > 0 && isWordChar(ch) && Math.random() * 100 <= 60) {
        const wrong = getTypoChar(ch);
        let typedWrong = false;
        try {
          getRobot().typeString(wrong);
          typedWrong = true;
        } catch {
          // Skip typo simulation if robotjs cannot synthesize the character directly
        }
        if (typedWrong) {
          await sleep(actualDelay);
          if (!humanTyperEnabled || !appState.typerState.running || runId !== activeRunId) break;

          await sleep(140 + Math.random() * 280);
          if (!humanTyperEnabled || !appState.typerState.running || runId !== activeRunId) break;
          getRobot().keyTap('backspace');
          await sleep(actualDelay);
          if (!humanTyperEnabled || !appState.typerState.running || runId !== activeRunId) break;
        }
        wordTyposRemaining--;
      }

      if (ch === '\n') {
        if (enterMode === 'shift+enter') {
          getRobot().keyTap('enter', 'shift');
        } else {
          getRobot().keyTap('enter');
        }
      } else {
        try {
          getRobot().typeString(ch);
        } catch {
          const oldClip = clipboard.readText();
          clipboard.writeText(ch);
          getRobot().keyTap('v', 'control');
          await sleep(60);
          clipboard.writeText(oldClip);
        }
      }

      if (ch === ' ') {
        actualDelay += 15 + Math.random() * 40;
        if (shouldTriggerChance(thinkPct)) {
          actualDelay += thinkMin + Math.random() * (thinkMax - thinkMin);
        }
      } else if (ch === '\n') {
        actualDelay += 220 + Math.random() * 300;
      } else if (ch === ',') {
        actualDelay += 1000;
      } else if (ch === '.' || ch === '!' || ch === '?' || ch === '…') {
        actualDelay += 2000;
      }

      await sleep(actualDelay);
      if (!humanTyperEnabled || !appState.typerState.running || runId !== activeRunId) break;
    }
  } catch (err) {
    console.error('HumanTyper error:', err);
    broadcastHumanTyper('human-typer-error', err instanceof Error ? err.message : String(err));
  } finally {
    if (runId === activeRunId) {
      appState.typerState.running = false;
      appState.typerState.paused = false;
      broadcastHumanTyper('human-typer-state', false);
      broadcastHumanTyper('human-typer-paused', false);
    }
  }
}

export function initHumanTyper() {
  if (typeof ipcMain.handle === 'function') {
    ipcMain.handle('get-human-typer-state', () => ({
      running: appState.typerState.running,
      paused: appState.typerState.paused,
      text: appState.appHumanTyperText,
    }));
  }

  ipcMain.on('update-human-typer-text', (_event, text: string) => {
      if (appState.appHumanTyperText !== text) {
          stopHumanTyper();
          appState.appHumanTyperText = text;
      }
  });

  ipcMain.on('set-human-typer-config', (_event, startHotkey: string, pauseHotkey: string, stopHotkey: string, config: HumanTyperConfig, enabled?: boolean) => {
    if (typeof enabled === 'boolean') {
      humanTyperEnabled = enabled;
    }
    for (const prevHotkey of [currentTyperHotkey, currentTyperPauseHotkey, currentTyperStopHotkey]) {
      if (prevHotkey) {
        try {
          if (globalShortcut.isRegistered(prevHotkey)) {
            globalShortcut.unregister(prevHotkey);
          }
        } catch {
          // Ignore if hotkey was already unregistered or invalid
        }
      }
    }
    currentTyperHotkey = '';
    currentTyperPauseHotkey = '';
    currentTyperStopHotkey = '';

    if (!humanTyperEnabled) {
      stopHumanTyper();
      return;
    }

    const registeredAccelerators = new Set<string>();

    if (startHotkey && !registeredAccelerators.has(startHotkey)) {
      try {
        const registered = globalShortcut.register(startHotkey, () => {
          if (!appState.typerState.running) {
            const text = appState.appHumanTyperText || clipboard.readText();
            if (text) {
               runHumanTyper(text, config);
               broadcastHumanTyper('human-typer-state', true);
               broadcastHumanTyper('human-typer-paused', false);
            }
          } else {
            stopHumanTyper();
          }
        });
        if (registered) {
          currentTyperHotkey = startHotkey;
          registeredAccelerators.add(startHotkey);
        }
      } catch (err) {
        console.error('Failed to register humanTyper start hotkey:', err);
      }
    }

    if (pauseHotkey && !registeredAccelerators.has(pauseHotkey)) {
      try {
        const registered = globalShortcut.register(pauseHotkey, () => {
          if (appState.typerState.running) {
            appState.typerState.paused = !appState.typerState.paused;
            broadcastHumanTyper('human-typer-paused', appState.typerState.paused);
          }
        });
        if (registered) {
          currentTyperPauseHotkey = pauseHotkey;
          registeredAccelerators.add(pauseHotkey);
        }
      } catch (err) {
        console.error('Failed to register humanTyper pause hotkey:', err);
      }
    }
    
    if (stopHotkey && !registeredAccelerators.has(stopHotkey)) {
      try {
        const registered = globalShortcut.register(stopHotkey, () => {
           stopHumanTyper();
        });
        if (registered) {
          currentTyperStopHotkey = stopHotkey;
          registeredAccelerators.add(stopHotkey);
        }
      } catch (err) {
        console.error('Failed to register humanTyper stop hotkey:', err);
      }
    }
  });

  ipcMain.on('start-human-typing', (_event, text: string, config: HumanTyperConfig) => {
      if (!humanTyperEnabled) return;
      if (appState.typerState.running && appState.typerState.paused) {
          appState.typerState.paused = false;
          broadcastHumanTyper('human-typer-paused', false);
      } else if (!appState.typerState.running && text) {
          runHumanTyper(text, config);
          broadcastHumanTyper('human-typer-state', true);
          broadcastHumanTyper('human-typer-paused', false);
      }
  });

  ipcMain.on('pause-human-typing', () => {
      if (appState.typerState.running) {
          appState.typerState.paused = !appState.typerState.paused;
          broadcastHumanTyper('human-typer-paused', appState.typerState.paused);
      }
  });

  ipcMain.on('stop-human-typing', () => {
      stopHumanTyper();
  });
}
