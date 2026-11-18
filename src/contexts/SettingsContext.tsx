import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';

export type Theme = 'dark' | 'light' | 'soft';
export type AppStyle =
  | 'glassmorphism'
  | 'neumorphism'
  | 'flat-design'
  | 'midnight-oled'
  | 'claymorphism'
  | 'cyberpunk';

export interface LibraryFolder {
  id: string;
  name: string;
  tools: string[];
}

export interface SettingsState {
  theme: Theme;
  appStyle: AppStyle;
  language: 'ru' | 'en';
  customAccent: string | null;
  runAtStartup: boolean;
  volume: number;
  timerSound: string;
  bgOpacity: number;
  pomodoroEnabled: boolean;
  pomodoroWork: number;
  pomodoroBreak: number;
  dndMode: boolean;
  autoUpdate: boolean;
  oledProtection: boolean;
  multiScreenshot: boolean;
  fastScreenshot: boolean;
  screenshotDelay: number;
  saveFastScreenshotDisk: boolean;
  customScreenshotFolder: string | null;
  extendedMode: boolean;
  autoclickerHotkey: string;
  autoclickerInterval: number;
  autoclickerIntervalUnit: 'ms' | 's' | 'm';
  autoclickerButton: 'left' | 'right' | 'middle';
  autoclickerRandomize: number;
  autoclickerClickDelay: number;
  globalShortcutsEnabled: boolean;
  shortcuts: {
    toggleApp: string;
    toggleShortcuts: string;
    openCalc: string;
    openStopwatch: string;
    openMinitimer: string;
    openReminders: string;
    openScreenshot: string;
  };
  activeTools: {
    stopwatch: boolean;
    minitimer: boolean;
    reminders: boolean;
    calc: boolean;
    tasks: boolean;
    notes: boolean;
    screenshot: boolean;
    paint: boolean;
    store: boolean;
    periodicTable: boolean;
    desmos: boolean;
    formulas: boolean;
    integrals: boolean;
    converter: boolean;
    worldClock: boolean;
    devTools: boolean;
    autoclicker: boolean;
    numismatics: boolean;
    humanTyper: boolean;
    superHumanizer: boolean;
    creatorStudio: boolean;
  };
  pinnedTools: Record<string, boolean>;
  pinnedOrder: string[];
  humanTyperSpeed: number;
  humanTyperErrors: number;
  humanTyperThinkPct: number;
  humanTyperThinkMin: number;
  humanTyperThinkMax: number;
  humanTyperStartHotkey: string;
  humanTyperPauseHotkey: string;
  humanTyperStopHotkey: string;
  geminiApiKey: string;
  geminiModel: string;
  superHumanizerLanguage: 'ru' | 'en';
  panicHotkey: string;
  discordWebhookUrl: string;
  humanTyperEnterMode: 'enter' | 'shift+enter';
  libraryFolders: LibraryFolder[];
  libraryOrder: string[];
  commandPaletteHotkey: string;
}

// eslint-disable-next-line react-refresh/only-export-components -- Context file co-exports hook/defaults alongside Provider
export const defaultSettings: SettingsState = {
  theme: 'dark',
  appStyle: 'glassmorphism',
  language: 'en',
  customAccent: null,
  runAtStartup: false,
  volume: 50,
  timerSound: 'bell',
  bgOpacity: 0.4,
  pomodoroEnabled: true,
  pomodoroWork: 25,
  pomodoroBreak: 5,
  dndMode: false,
  autoUpdate: true,
  oledProtection: false,
  multiScreenshot: false,
  fastScreenshot: false,
  screenshotDelay: 0,
  saveFastScreenshotDisk: true,
  customScreenshotFolder: null,
  extendedMode: false,
  autoclickerHotkey: 'F6',
  autoclickerInterval: 100,
  autoclickerIntervalUnit: 'ms',
  autoclickerButton: 'left',
  autoclickerRandomize: 0,
  autoclickerClickDelay: 10,
  globalShortcutsEnabled: true,
  shortcuts: {
    toggleApp: '',
    toggleShortcuts: '',
    openCalc: '',
    openStopwatch: '',
    openMinitimer: '',
    openReminders: '',
    openScreenshot: ''
  },
  activeTools: {
    stopwatch: true,
    minitimer: true,
    reminders: true,
    calc: true,
    tasks: true,
    notes: true,
    screenshot: true,
    paint: true,
    store: true,
    periodicTable: false,
    desmos: false,
    formulas: false,
    integrals: false,
    converter: false,
    worldClock: false,
    devTools: false,
    autoclicker: false,
    numismatics: false,
    humanTyper: false,
    superHumanizer: false,
    creatorStudio: false,
  },
  pinnedTools: {
    stopwatch: true,
    minitimer: true,
    reminders: true,
    calc: true,
    tasks: true,
    notes: true,
    screenshot: true,
    paint: true
  },
  pinnedOrder: ['stopwatch', 'minitimer', 'reminders', 'calc', 'tasks', 'notes', 'screenshot', 'paint'],
  humanTyperSpeed: 500,
  humanTyperErrors: 28,
  humanTyperThinkPct: 35,
  humanTyperThinkMin: 350,
  humanTyperThinkMax: 1400,
  humanTyperStartHotkey: 'Alt+S',
  humanTyperPauseHotkey: 'Alt+P',
  humanTyperStopHotkey: 'Alt+X',
  geminiApiKey: '',
  geminiModel: 'gemini-3.6-flash',
  superHumanizerLanguage: 'en',
  panicHotkey: 'F9',
  discordWebhookUrl: '',
  humanTyperEnterMode: 'enter',
  libraryFolders: [],
  libraryOrder: [],
  commandPaletteHotkey: 'CommandOrControl+K'
};

interface SettingsContextType extends SettingsState {
  updateSettings: (newSettings: Partial<SettingsState>) => void;
}

function srgbToLinear(channel255: number): number {
  const c = channel255 / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/**
 * Compute accessible foreground text color (`#0f0f0f` or `#ffffff`) for a `#rrggbb` accent background
 * using WCAG relative luminance.
 */
// eslint-disable-next-line react-refresh/only-export-components -- Context file co-exports contrast helper alongside Provider
export function getContrastOnAccent(hex: string): '#0f0f0f' | '#ffffff' {
  const match = /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/.exec(hex.trim());
  if (!match) return '#ffffff';
  const raw =
    match[1].length === 3
      ? match[1]
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : match[1];
  const r = parseInt(raw.slice(0, 2), 16);
  const g = parseInt(raw.slice(2, 4), 16);
  const b = parseInt(raw.slice(4, 6), 16);
  const luminance = 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
  return luminance > 0.28 ? '#0f0f0f' : '#ffffff';
}

const VALID_APP_STYLES: readonly AppStyle[] = [
  'glassmorphism',
  'neumorphism',
  'flat-design',
  'midnight-oled',
  'claymorphism',
  'cyberpunk'
];

function isValidAppStyle(style: unknown): style is AppStyle {
  return typeof style === 'string' && (VALID_APP_STYLES as readonly string[]).includes(style);
}

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

export const SettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<SettingsState>(() => {
    const saved = localStorage.getItem('tesseradesk-settings');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        const appStyle: AppStyle = isValidAppStyle(parsed.appStyle) ? parsed.appStyle : 'glassmorphism';
        return {
          ...defaultSettings,
          ...parsed,
          appStyle,
          shortcuts: { ...defaultSettings.shortcuts, ...(parsed.shortcuts || {}) },
          activeTools: { ...defaultSettings.activeTools, ...(parsed.activeTools || {}) },
          pinnedTools: { ...defaultSettings.pinnedTools, ...(parsed.pinnedTools || {}) },
          pinnedOrder: parsed.pinnedOrder || defaultSettings.pinnedOrder,
          libraryFolders: parsed.libraryFolders || defaultSettings.libraryFolders,
          libraryOrder: Array.isArray(parsed.libraryOrder) ? parsed.libraryOrder : defaultSettings.libraryOrder,
          commandPaletteHotkey: typeof parsed.commandPaletteHotkey === 'string' ? parsed.commandPaletteHotkey : defaultSettings.commandPaletteHotkey
        };
      } catch {
        // Ignore malformed JSON in localStorage and fall back to default settings
        return defaultSettings;
      }
    }
    return defaultSettings;
  });

  const hadApiKeyRef = useRef(Boolean(settings.geminiApiKey));

  // 1) Persistence & DOM visual attributes only (zero IPC side effects)
  useEffect(() => {
    localStorage.setItem('tesseradesk-settings', JSON.stringify(settings));

    // Apply theme and style
    const root = document.documentElement;
    root.setAttribute('data-theme', settings.theme);
    root.setAttribute('data-style', settings.appStyle);

    if (settings.customAccent) {
      root.style.setProperty('--accent', settings.customAccent);
      // Generate a slightly transparent version for glow
      root.style.setProperty('--accent-glow', settings.customAccent + '80');
    } else {
      root.style.removeProperty('--accent');
      root.style.removeProperty('--accent-glow');
    }
    const effectiveAccent =
      settings.customAccent ||
      (settings.theme === 'light' ? '#3b82f6' : settings.theme === 'soft' ? '#f97316' : '#eab308');
    if (/^#[0-9a-fA-F]{6}$/.test(effectiveAccent.trim())) {
      root.style.setProperty('--on-accent', getContrastOnAccent(effectiveAccent));
    } else {
      root.style.removeProperty('--on-accent');
    }
    // Set opacity
    root.style.setProperty('--bg-opacity', settings.bgOpacity.toString());
  }, [settings]);

  // 2) Global app & screenshot shortcuts
  useEffect(() => {
    if (!window.electronAPI?.updateShortcuts) return;
    if (settings.globalShortcutsEnabled) {
      window.electronAPI.updateShortcuts(
        settings.shortcuts,
        settings.multiScreenshot,
        settings.fastScreenshot,
        settings.screenshotDelay
      );
    } else {
      // Unregister all tool shortcuts, except the master toggles
      window.electronAPI.updateShortcuts(
        {
          toggleApp: settings.shortcuts.toggleApp,
          toggleShortcuts: settings.shortcuts.toggleShortcuts,
          openCalc: '',
          openStopwatch: '',
          openMinitimer: '',
          openReminders: '',
          openScreenshot: ''
        },
        settings.multiScreenshot,
        settings.fastScreenshot,
        settings.screenshotDelay
      );
    }
  }, [
    settings.shortcuts,
    settings.globalShortcutsEnabled,
    settings.multiScreenshot,
    settings.fastScreenshot,
    settings.screenshotDelay
  ]);

  // 3) Launch at OS startup
  useEffect(() => {
    window.electronAPI?.setStartupMode?.(settings.runAtStartup);
  }, [settings.runAtStartup]);

  // 4) Human Typer config & hotkeys
  useEffect(() => {
    window.electronAPI?.setHumanTyperConfig?.(
      settings.globalShortcutsEnabled ? settings.humanTyperStartHotkey : '',
      settings.globalShortcutsEnabled ? settings.humanTyperPauseHotkey : '',
      settings.globalShortcutsEnabled ? settings.humanTyperStopHotkey : '',
      {
        speed: settings.humanTyperSpeed,
        errors: settings.humanTyperErrors,
        thinkPct: settings.humanTyperThinkPct,
        thinkMin: settings.humanTyperThinkMin,
        thinkMax: settings.humanTyperThinkMax,
        enterMode: settings.humanTyperEnterMode
      }
    );
  }, [
    settings.humanTyperSpeed,
    settings.humanTyperErrors,
    settings.humanTyperThinkPct,
    settings.humanTyperThinkMin,
    settings.humanTyperThinkMax,
    settings.humanTyperEnterMode,
    settings.humanTyperStartHotkey,
    settings.humanTyperPauseHotkey,
    settings.humanTyperStopHotkey,
    settings.globalShortcutsEnabled
  ]);

  // 5) Autoclicker config & hotkey
  useEffect(() => {
    window.electronAPI?.setAutoclickerConfig?.(
      settings.globalShortcutsEnabled ? settings.autoclickerHotkey : '',
      settings.autoclickerInterval,
      settings.autoclickerIntervalUnit,
      settings.autoclickerButton,
      settings.autoclickerRandomize,
      settings.autoclickerClickDelay
    );
  }, [
    settings.autoclickerHotkey,
    settings.autoclickerInterval,
    settings.autoclickerIntervalUnit,
    settings.autoclickerButton,
    settings.autoclickerRandomize,
    settings.autoclickerClickDelay,
    settings.globalShortcutsEnabled
  ]);

  // 6) Gemini API key
  useEffect(() => {
    if (settings.geminiApiKey || hadApiKeyRef.current) {
      hadApiKeyRef.current = Boolean(settings.geminiApiKey);
      window.electronAPI?.updateAiKey?.(settings.geminiApiKey);
    }
  }, [settings.geminiApiKey]);

  // 7) Main-process language sync (tray menu, notifications, dialogs)
  useEffect(() => {
    window.electronAPI?.setLanguage?.(settings.language);
  }, [settings.language]);

  useEffect(() => {
    const unsub = window.electronAPI?.onToggleGlobalShortcuts?.(() => {
      setSettings(prev => ({ ...prev, globalShortcutsEnabled: !prev.globalShortcutsEnabled }));
    });
    return () => {
      unsub?.();
    };
  }, []);

  const updateSettings = useCallback((newSettings: Partial<SettingsState>) => {
    setSettings(prev => ({ ...prev, ...newSettings }));
  }, []);

  return (
    <SettingsContext.Provider value={{ ...settings, updateSettings }}>
      {children}
    </SettingsContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components -- Context file co-exports hook/defaults alongside Provider
export const useSettings = () => {
  const context = useContext(SettingsContext);
  if (!context) throw new Error('useSettings must be used within SettingsProvider');
  return context;
};
