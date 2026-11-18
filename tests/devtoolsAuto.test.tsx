// @vitest-environment jsdom
import { render, screen, fireEvent, waitFor, act, cleanup } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import { translations } from '../src/i18n/texts';
import { ModalProvider } from '../src/contexts/ModalContext';

const h = vi.hoisted(() => ({
  language: 'en' as 'en' | 'ru',
  isXs: false,
  isSm: false,
  updateSettings: vi.fn(),
  settings: {
    autoclickerHotkey: 'F6',
    autoclickerInterval: 100,
    autoclickerIntervalUnit: 'ms' as 'ms' | 's' | 'm',
    autoclickerButton: 'left' as 'left' | 'right' | 'middle',
    autoclickerRandomize: 0,
    autoclickerClickDelay: 10,
    humanTyperSpeed: 120,
    humanTyperErrors: 0,
    humanTyperThinkPct: 0,
    humanTyperThinkMin: 350,
    humanTyperThinkMax: 1400,
    humanTyperStartHotkey: 'Alt+S',
    humanTyperPauseHotkey: 'Alt+P',
    humanTyperStopHotkey: 'Alt+X',
    humanTyperEnterMode: 'shift+enter' as 'enter' | 'shift+enter',
  },
}));

vi.mock('../src/contexts/SettingsContext', () => ({
  useSettings: () => ({
    language: h.language,
    updateSettings: h.updateSettings,
    ...h.settings,
  }),
}));

vi.mock('../src/hooks/useWindowSize', () => ({
  useWindowSize: () => ({
    width: h.isXs ? 120 : h.isSm ? 200 : 800,
    height: h.isXs ? 100 : h.isSm ? 180 : 600,
    isXs: h.isXs,
    isSm: h.isSm,
    isMd: false,
    isFull: !h.isXs && !h.isSm,
  }),
}));

const robotMocks = vi.hoisted(() => ({
  typeString: vi.fn(),
  keyTap: vi.fn(),
  mouseToggle: vi.fn(),
}));

const ipcHandlers = vi.hoisted(() => new Map<string, (...args: unknown[]) => void>());

vi.mock('electron', () => ({
  ipcMain: {
    on: vi.fn((channel: string, handler: (...args: unknown[]) => void) => {
      ipcHandlers.set(channel, handler);
    }),
  },
  globalShortcut: { isRegistered: vi.fn(() => false), register: vi.fn(), unregister: vi.fn() },
  clipboard: { readText: vi.fn(() => ''), writeText: vi.fn() },
}));

vi.mock(import('node:module'), async (importOriginal) => {
  const actual = await importOriginal();
  const fakeCreateRequire = () => () => robotMocks;
  return {
    ...actual,
    default: {
      ...actual,
      createRequire: fakeCreateRequire as unknown as typeof actual.createRequire,
    },
    createRequire: fakeCreateRequire as unknown as typeof actual.createRequire,
  };
});

import DevTools from '../src/components/dlc/DevTools';
import WorldClock from '../src/components/dlc/WorldClock';
import Numismatics from '../src/components/dlc/Numismatics';
import HumanTyper from '../src/components/dlc/HumanTyper';
import AutoClicker from '../src/components/dlc/AutoClicker';
import {
  normalizeHumanTyperConfig,
  shouldTriggerChance,
  broadcastHumanTyper,
  initHumanTyper,
} from '../electron/modules/humanTyper';
import { appState } from '../electron/modules/state';

interface MockElectronAPI {
  killPort: ReturnType<typeof vi.fn>;
  startHumanTyping: ReturnType<typeof vi.fn>;
  stopHumanTyping: ReturnType<typeof vi.fn>;
  pauseHumanTyping: ReturnType<typeof vi.fn>;
  updateHumanTyperText: ReturnType<typeof vi.fn>;
  onHumanTyperState: ReturnType<typeof vi.fn>;
  onHumanTyperPaused: ReturnType<typeof vi.fn>;
  setAutoclickerConfig: ReturnType<typeof vi.fn>;
  onAutoclickerStateChanged: ReturnType<typeof vi.fn>;
}

let mockElectronAPI: MockElectronAPI;
let stateListener: ((active: boolean) => void) | undefined;
let pausedListener: ((paused: boolean) => void) | undefined;

describe('Batch 3 DevTools, WorldClock, Numismatics, HumanTyper & AutoClicker', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    h.language = 'en';
    h.isXs = false;
    h.isSm = false;
    h.settings.humanTyperSpeed = 120;
    h.settings.humanTyperErrors = 0;
    h.settings.humanTyperThinkPct = 0;
    h.settings.humanTyperThinkMin = 350;
    h.settings.humanTyperThinkMax = 1400;
    h.settings.humanTyperEnterMode = 'shift+enter';
    h.settings.autoclickerInterval = 100;
    h.settings.autoclickerClickDelay = 10;

    stateListener = undefined;
    pausedListener = undefined;

    mockElectronAPI = {
      killPort: vi.fn().mockResolvedValue({ success: true, message: 'Killed' }),
      startHumanTyping: vi.fn(),
      stopHumanTyping: vi.fn(),
      pauseHumanTyping: vi.fn(),
      updateHumanTyperText: vi.fn(),
      onHumanTyperState: vi.fn((cb: (active: boolean) => void) => {
        stateListener = cb;
        return vi.fn();
      }),
      onHumanTyperPaused: vi.fn((cb: (paused: boolean) => void) => {
        pausedListener = cb;
        return vi.fn();
      }),
      setAutoclickerConfig: vi.fn(),
      onAutoclickerStateChanged: vi.fn(() => vi.fn()),
    };
    (window as unknown as { electronAPI: MockElectronAPI }).electronAPI = mockElectronAPI;
  });

  afterEach(() => {
    cleanup();
    appState.mainWindow = null;
    appState.toolWindows = {};
    appState.typerState.running = false;
    appState.typerState.paused = false;
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  describe('DevTools', () => {
    it('completes global zero-length regex patterns (.* and ^) immediately without infinite loop and caps at 500 matches', () => {
      render(<DevTools />);
      fireEvent.click(screen.getByText(translations.en.devTools_regexTitle));

      const patternInput = screen.getByPlaceholderText(translations.en.devTools_regexPattern);
      const flagsInput = screen.getByPlaceholderText(translations.en.devTools_regexFlags);
      const testStrInput = screen.getByPlaceholderText(translations.en.devTools_testString);

      fireEvent.change(flagsInput, { target: { value: 'gm' } });
      fireEvent.change(testStrInput, { target: { value: 'alpha\nbeta' } });

      fireEvent.change(patternInput, { target: { value: '.*' } });
      expect(screen.getByText(/^Matches \(/)).toBeInTheDocument();

      fireEvent.change(patternInput, { target: { value: '^' } });
      expect(screen.getByText('Matches (2)')).toBeInTheDocument();
      expect(screen.queryByText(translations.en.dtRegexLimit)).not.toBeInTheDocument();

      fireEvent.change(patternInput, { target: { value: 'a*' } });
      fireEvent.change(flagsInput, { target: { value: 'g' } });
      fireEvent.change(testStrInput, { target: { value: 'b'.repeat(600) } });

      expect(screen.getByText('Matches (500)')).toBeInTheDocument();
      expect(screen.getByText(translations.en.dtRegexLimit)).toBeInTheDocument();
    });

    it('performs UTF-8 Base64 roundtrip and JWT decode without deprecated escape/unescape', () => {
      render(<DevTools />);
      const input = screen.getByPlaceholderText('Input...');
      const output = screen.getByPlaceholderText('Output...') as HTMLTextAreaElement;

      const sample = 'Привет 🚀 世界 café';
      fireEvent.change(input, { target: { value: sample } });
      fireEvent.click(screen.getByText(translations.en.devTools_encodeB64));
      const encoded = output.value;
      expect(encoded.length).toBeGreaterThan(0);

      fireEvent.change(input, { target: { value: encoded } });
      fireEvent.click(screen.getByText(translations.en.devTools_decodeB64));
      expect(output.value).toBe(sample);

      // JWT decode with base64url (- and _) and UTF-8 payload
      const toB64Url = (obj: Record<string, string>) => {
        const bytes = new TextEncoder().encode(JSON.stringify(obj));
        let bin = '';
        for (const b of bytes) bin += String.fromCharCode(b);
        return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      };
      const jwt = `${toB64Url({ alg: 'HS256', typ: 'JWT' })}.${toB64Url({ name: 'Юзер_Тест_?_>' })}.sig`;

      fireEvent.click(screen.getByText('JWT Decoder'));
      fireEvent.change(screen.getByPlaceholderText('Paste JWT (e.g. eyJhbGciOi...)'), { target: { value: jwt } });
      fireEvent.click(screen.getByRole('button', { name: 'Decode JWT' }));

      const jwtOut = screen.getByPlaceholderText('Decoded Output...') as HTMLTextAreaElement;
      expect(jwtOut.value).toContain('Юзер_Тест_?_>');
    });

    it('validates port numbers strictly in 1..65535 and rejects invalid inputs', async () => {
      render(<DevTools />);
      fireEvent.click(screen.getByText(translations.en.devTools_portsTitle));

      const portInput = screen.getByPlaceholderText('3000');
      const killBtn = screen.getByRole('button', { name: translations.en.devTools_killPort });

      for (const bad of ['', '0', '-10', '65536', '3.14']) {
        fireEvent.change(portInput, { target: { value: bad } });
        fireEvent.click(killBtn);
        expect(screen.getByText(translations.en.dtPortInvalid)).toBeInTheDocument();
        expect(mockElectronAPI.killPort).not.toHaveBeenCalled();
      }

      fireEvent.change(portInput, { target: { value: '3000' } });
      await act(async () => {
        fireEvent.click(killBtn);
      });
      expect(mockElectronAPI.killPort).toHaveBeenCalledWith(3000);
      expect(screen.getByText('Killed')).toBeInTheDocument();
    });

    it('handles corrupted td-snippets and td-snippets-expanded in localStorage cleanly', () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {
        // Silence expected parse warning in test
      });
      localStorage.setItem('td-snippets', '{bad json');
      localStorage.setItem('td-snippets-expanded', '["not-an-object"]');

      render(<DevTools />);
      fireEvent.click(screen.getByText(translations.en.devTools_snippetsTitle));
      expect(screen.getByText('No snippets yet.')).toBeInTheDocument();
    });

    it('clears copy feedback timeout on unmount', () => {
      vi.useFakeTimers();
      const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout');
      Object.assign(navigator, {
        clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
      });

      const { unmount } = render(<DevTools />);
      fireEvent.click(screen.getByTitle('Copy'));
      unmount();

      expect(clearTimeoutSpy).toHaveBeenCalled();
    });
  });

  describe('WorldClock', () => {
    it('falls back cleanly when localStorage has corrupted JSON or invalid shapes and handles invalid timezones', () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {
        // Silence expected parse warning in test
      });
      localStorage.setItem('tesseradesk-worldclock', '{broken');
      const { unmount } = render(<WorldClock />);
      expect(screen.getByText('Local Time')).toBeInTheDocument();
      unmount();

      // Mixed valid + invalid items filters invalid ones and keeps valid ones
      localStorage.setItem(
        'tesseradesk-worldclock',
        JSON.stringify([
          { bad: 123 },
          { id: 'utc-valid', label: 'UTC Valid', zone: 'UTC' },
          { id: 'bad-zone', label: 'Broken Zone', zone: 'Mars/Olympus_Mons' },
        ])
      );
      render(<WorldClock />);
      expect(screen.queryByText('123')).not.toBeInTheDocument();
      expect(screen.getByText('UTC Valid')).toBeInTheDocument();
      expect(screen.getByText('Broken Zone')).toBeInTheDocument();
      expect(screen.getByText('--:--')).toBeInTheDocument();
      expect(screen.getByText(translations.en.wcInvalidZone)).toBeInTheDocument();
    });

    it('keeps the Add timezone (+) button accessible in compact/small windows', () => {
      h.isSm = true;
      const { unmount } = render(<WorldClock />);
      const addBtnSm = screen.getByRole('button', { name: translations.en.wcAddTimezone });
      expect(addBtnSm).toBeInTheDocument();
      fireEvent.click(addBtnSm);
      expect(screen.getByText(translations.en.wcAddTimezone)).toBeInTheDocument();
      unmount();

      h.isSm = false;
      h.isXs = true;
      render(<WorldClock />);
      expect(screen.getByRole('button', { name: translations.en.wcAddTimezone })).toBeInTheDocument();
    });
  });

  describe('Numismatics', () => {
    it('preserves raw decimal typing ("0.", "0.05", "1.") while focused and formats on blur', () => {
      render(
        <ModalProvider>
          <Numismatics />
        </ModalProvider>
      );

      const spurInput = screen.getByLabelText(translations.en.numismatics_spur) as HTMLInputElement;
      fireEvent.focus(spurInput);

      fireEvent.change(spurInput, { target: { value: '0.' } });
      expect(spurInput.value).toBe('0.');

      fireEvent.change(spurInput, { target: { value: '0.0' } });
      expect(spurInput.value).toBe('0.0');

      fireEvent.change(spurInput, { target: { value: '0.05' } });
      expect(spurInput.value).toBe('0.05');

      fireEvent.change(spurInput, { target: { value: '1.' } });
      expect(spurInput.value).toBe('1.');

      fireEvent.blur(spurInput);
      expect(spurInput.value).toBe('1');
    });

    it('falls back on corrupted preset localStorage and supports inline rename & modal delete', async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {
        // Silence expected parse warning in test
      });
      localStorage.setItem('numismatics-custom-presets', '[{"id": 42, "multipliers": "bad"}]');

      render(
        <ModalProvider>
          <Numismatics />
        </ModalProvider>
      );

      // Open preset selector and select fallback Custom 1
      fireEvent.click(screen.getByText('Classic'));
      fireEvent.click(screen.getByText('Custom 1'));

      // Inline rename cancel leaves name intact
      fireEvent.click(screen.getByRole('button', { name: 'Rename' }));
      const renameInput = screen.getByLabelText(translations.en.numRenamePrompt);
      fireEvent.change(renameInput, { target: { value: 'Temp Name' } });
      fireEvent.click(screen.getByRole('button', { name: translations.en.numCancel }));
      expect(screen.getByText('Custom 1')).toBeInTheDocument();

      // Inline rename save updates name without window.prompt
      fireEvent.click(screen.getByRole('button', { name: 'Rename' }));
      fireEvent.change(screen.getByLabelText(translations.en.numRenamePrompt), {
        target: { value: 'Vault Rates' },
      });
      fireEvent.click(screen.getByRole('button', { name: translations.en.numSave }));

      expect(screen.getByText('Vault Rates')).toBeInTheDocument();

      // Modal confirm delete instead of window.confirm
      fireEvent.click(screen.getByRole('button', { name: translations.en.remove }));
      expect(screen.getByText(translations.en.numDeleteConfirm)).toBeInTheDocument();

      await act(async () => {
        fireEvent.click(screen.getByText(translations.en.remove));
      });

      await waitFor(() => {
        expect(screen.queryByText('Vault Rates')).not.toBeInTheDocument();
      });
    });

    it('shows optimal change breakdown, clears all fields, and persists activePresetId', () => {
      render(
        <ModalProvider>
          <Numismatics />
        </ModalProvider>
      );

      const spurInput = screen.getByLabelText(translations.en.numismatics_spur) as HTMLInputElement;
      fireEvent.focus(spurInput);
      fireEvent.change(spurInput, { target: { value: '577' } });
      fireEvent.blur(spurInput);

      // 577 = 1 Crown (512) + 1 Cog (64) + 1 Spur (1)
      expect(screen.getByText(translations.en.numBreakdown)).toBeInTheDocument();
      expect(screen.getByText(`1 ${translations.en.numismatics_crown}`)).toBeInTheDocument();
      expect(screen.getByText(`1 ${translations.en.numismatics_cog}`)).toBeInTheDocument();
      expect(screen.getByText(`1 ${translations.en.numismatics_spur}`)).toBeInTheDocument();

      // Clear resets value and hides breakdown
      fireEvent.click(screen.getByRole('button', { name: translations.en.numClear }));
      expect(spurInput.value).toBe('');
      expect(screen.queryByText(translations.en.numBreakdown)).not.toBeInTheDocument();

      // Switch to Custom 1 and verify activePresetId is persisted
      fireEvent.click(screen.getByText('Classic'));
      fireEvent.click(screen.getByText('Custom 1'));
      expect(localStorage.getItem('numismatics-active-preset')).toBe('custom-1');
    });
  });

  describe('HumanTyper & AutoClicker', () => {
    it('clamps HumanTyper numeric settings, passes enterMode/think bounds, and calls pauseHumanTyping on Resume', () => {
      render(<HumanTyper />);

      // Open settings and check clamping
      fireEvent.click(screen.getByTitle(translations.en.htSettings));
      const speedInput = screen.getByLabelText(translations.en.htBaseDelay);
      const errorsInput = screen.getByLabelText(translations.en.htTypoChance);
      const thinkInput = screen.getByLabelText(translations.en.htThinkChance);

      fireEvent.change(speedInput, { target: { value: '9999' } });
      expect(h.updateSettings).toHaveBeenCalledWith({ humanTyperSpeed: 500 });
      fireEvent.change(speedInput, { target: { value: '2' } });
      expect(h.updateSettings).toHaveBeenCalledWith({ humanTyperSpeed: 10 });

      fireEvent.change(errorsInput, { target: { value: '150' } });
      expect(h.updateSettings).toHaveBeenCalledWith({ humanTyperErrors: 100 });
      fireEvent.change(errorsInput, { target: { value: '-5' } });
      expect(h.updateSettings).toHaveBeenCalledWith({ humanTyperErrors: 0 });

      fireEvent.change(thinkInput, { target: { value: '200' } });
      expect(h.updateSettings).toHaveBeenCalledWith({ humanTyperThinkPct: 100 });

      // Close settings, type text, start
      fireEvent.click(screen.getByTitle(translations.en.htSettings));
      const textarea = screen.getByPlaceholderText(translations.en.htTextPlaceholder);
      fireEvent.change(textarea, { target: { value: 'Hello\nWorld' } });
      fireEvent.click(screen.getByRole('button', { name: translations.en.htStart }));

      expect(mockElectronAPI.startHumanTyping).toHaveBeenCalledWith('Hello\nWorld', {
        speed: 120,
        errors: 0,
        thinkPct: 0,
        thinkMin: 350,
        thinkMax: 1400,
        enterMode: 'shift+enter',
      });

      // Simulate running + paused state from main process
      act(() => {
        stateListener?.(true);
        pausedListener?.(true);
      });

      const resumeBtn = screen.getByRole('button', { name: translations.en.htResume });
      fireEvent.click(resumeBtn);
      expect(mockElectronAPI.pauseHumanTyping).toHaveBeenCalledTimes(1);
      expect(mockElectronAPI.startHumanTyping).toHaveBeenCalledTimes(1);
    });

    it('clamps AutoClicker interval >= 1, supports quick delay presets, and shows CPS', () => {
      render(<AutoClicker />);
      const intervalInput = screen.getByLabelText(translations.en.autoclickerInterval);
      fireEvent.change(intervalInput, { target: { value: '0' } });
      expect(h.updateSettings).toHaveBeenCalledWith({ autoclickerInterval: 1 });

      fireEvent.click(screen.getByRole('button', { name: '500 ms' }));
      expect(h.updateSettings).toHaveBeenCalledWith({ autoclickerInterval: 500, autoclickerIntervalUnit: 'ms' });

      fireEvent.click(screen.getByRole('button', { name: translations.en.rightClick }));
      expect(h.updateSettings).toHaveBeenCalledWith({ autoclickerButton: 'right' });

      expect(screen.getByText(/CPS/)).toBeInTheDocument();
    });

    it('shows HumanTyper character counter, estimated time, clear button, and speed presets', () => {
      render(<HumanTyper />);

      const textarea = screen.getByPlaceholderText(translations.en.htTextPlaceholder) as HTMLTextAreaElement;
      fireEvent.change(textarea, { target: { value: 'Hello World!' } });
      expect(screen.getByText(`12 ${translations.en.shChars}`)).toBeInTheDocument();
      expect(screen.getByText(new RegExp(translations.en.htEstTime))).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: translations.en.htClear }));
      expect(textarea.value).toBe('');

      fireEvent.click(screen.getByTitle(translations.en.htSettings));
      fireEvent.click(screen.getByRole('button', { name: new RegExp(translations.en.htPresetFast) }));
      expect(h.updateSettings).toHaveBeenCalledWith({
        humanTyperSpeed: 45,
        humanTyperErrors: 8,
        humanTyperThinkPct: 10,
      });
    });

    it('preserves zero config values with ?? and broadcasts to both mainWindow and humanTyper toolWindow', () => {
      const normalized = normalizeHumanTyperConfig({
        speed: 90,
        errors: 0,
        thinkPct: 0,
        enterMode: 'shift+enter',
      });
      expect(normalized.errors).toBe(0);
      expect(normalized.thinkPct).toBe(0);
      expect(normalized.enterMode).toBe('shift+enter');
      expect(shouldTriggerChance(0, 0)).toBe(false);
      expect(shouldTriggerChance(50, 0.25)).toBe(true);

      const mainSend = vi.fn();
      const toolSend = vi.fn();
      appState.mainWindow = {
        isDestroyed: () => false,
        webContents: { send: mainSend },
      } as unknown as typeof appState.mainWindow;
      appState.toolWindows = {
        humanTyper: {
          isDestroyed: () => false,
          webContents: { send: toolSend },
        } as unknown as (typeof appState.toolWindows)[string],
      };

      broadcastHumanTyper('human-typer-state', true);
      expect(mainSend).toHaveBeenCalledWith('human-typer-state', true);
      expect(toolSend).toHaveBeenCalledWith('human-typer-state', true);

      // Verify pause-human-typing IPC toggles pause/resume and broadcasts to both windows
      ipcHandlers.clear();
      initHumanTyper();
      const pauseHandler = ipcHandlers.get('pause-human-typing');
      expect(pauseHandler).toBeDefined();

      appState.typerState.running = true;
      appState.typerState.paused = false;
      pauseHandler?.({});
      expect(appState.typerState.paused).toBe(true);
      expect(mainSend).toHaveBeenCalledWith('human-typer-paused', true);
      expect(toolSend).toHaveBeenCalledWith('human-typer-paused', true);

      pauseHandler?.({});
      expect(appState.typerState.paused).toBe(false);
      expect(mainSend).toHaveBeenCalledWith('human-typer-paused', false);
      expect(toolSend).toHaveBeenCalledWith('human-typer-paused', false);
    });
  });
});
