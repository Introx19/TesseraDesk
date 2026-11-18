// @vitest-environment jsdom
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { et, electronTranslations, type ElectronI18nKey } from '../electron/i18n';
import { appState } from '../electron/modules/state';
import { validateZipEntries, validateUploadFile } from '../electron/modules/pathGuards';
import { getContrastOnAccent, SettingsProvider, useSettings } from '../src/contexts/SettingsContext';

const CYRILLIC_RE = /[А-Яа-яЁё]/;
const PLACEHOLDER_RE = /\{\w+\}/;

describe('electron/i18n', () => {
  const initialLanguage = appState.language;

  afterEach(() => {
    appState.language = initialLanguage;
  });

  it('has identical keysets in en and ru with non-empty values and no Cyrillic in en', () => {
    const enKeys = Object.keys(electronTranslations.en).sort();
    const ruKeys = Object.keys(electronTranslations.ru).sort();
    expect(enKeys).toEqual(ruKeys);

    const requiredKeys: ElectronI18nKey[] = [
      'trayOpen',
      'trayQuit',
      'portFree',
      'portNoPid',
      'portKillError',
      'portKilled',
      'screenshotTitle',
      'screenshotSavedClipboard',
      'saveAs',
      'saveScreenshotTitle',
      'defaultScreenshotFilename',
      'copy',
      'openInEditor',
      'updateAvailableTitle',
      'updateAvailableBody',
      'manifestNotFoundZip',
      'verifyNoManifest',
      'verifyZipReadError',
      'webhookNewPlugin',
      'webhookContactPrefix',
      'zipTooManyFiles',
      'zipBadEntryName',
      'zipUnsafePath',
      'zipTooLarge',
      'uploadZipOnly',
      'uploadSizeRange',
      'uploadNotZip',
    ];

    for (const key of requiredKeys) {
      expect(enKeys).toContain(key);
    }

    for (const key of enKeys as ElectronI18nKey[]) {
      const enVal = et(key, undefined, 'en');
      const ruVal = et(key, undefined, 'ru');
      expect(enVal.trim().length).toBeGreaterThan(0);
      expect(ruVal.trim().length).toBeGreaterThan(0);
      expect(enVal).not.toMatch(CYRILLIC_RE);
      expect(ruVal).toMatch(CYRILLIC_RE);
    }
  });

  it('replaces {var} placeholders cleanly for en and ru and guards $ tokens', () => {
    expect(et('portFree', { port: 3000 }, 'en')).toBe('Port 3000 is free or not found.');
    expect(et('portFree', { port: 3000 }, 'ru')).toBe('Порт 3000 свободен или не найден.');
    expect(et('portNoPid', { port: 8080 }, 'ru')).toContain('8080');
    expect(et('portKilled', { pid: 4242 }, 'ru')).toContain('4242');
    expect(et('portKillError', { pid: 42, error: 'Cost $& $1' }, 'en')).toBe(
      'Error closing process (PID 42): Cost $& $1'
    );
    expect(et('updateAvailableBody', { version: '2.1.0' }, 'en')).not.toMatch(PLACEHOLDER_RE);
    expect(et('updateAvailableBody', { version: '2.1.0' }, 'ru')).toContain('2.1.0');
    expect(et('verifyZipReadError', { error: 'ENOENT' }, 'ru')).toContain('ENOENT');
    expect(et('zipTooManyFiles', { max: 500 }, 'en')).toContain('500');
    expect(et('zipUnsafePath', { name: '../evil.js' }, 'ru')).toContain('../evil.js');
    expect(et('zipTooLarge', { mb: 50 }, 'en')).toContain('50');
    expect(et('uploadSizeRange', { mb: 25 }, 'ru')).toContain('25');
  });

  it('uses appState.language as default and drives pathGuards localization', () => {
    appState.language = 'en';
    expect(et('trayOpen')).toBe('Open TesseraDesk');
    const enZip = validateZipEntries([{ entryName: '../evil.js' }], 'C:\\plugins\\p1', 'win32');
    expect(enZip.ok).toBe(false);
    if (!enZip.ok) {
      expect(enZip.error).not.toMatch(CYRILLIC_RE);
      expect(enZip.error).toContain('../evil.js');
    }
    const enUpload = validateUploadFile('C:\\x\\file.txt', 100, new Uint8Array([0x50, 0x4b]), 'win32');
    expect(enUpload.ok).toBe(false);
    if (!enUpload.ok) {
      expect(enUpload.error).not.toMatch(CYRILLIC_RE);
    }

    appState.language = 'ru';
    expect(et('trayQuit')).toBe('Выход');
    const ruZip = validateZipEntries([{ entryName: '../evil.js' }], 'C:\\plugins\\p1', 'win32');
    expect(ruZip.ok).toBe(false);
    if (!ruZip.ok) {
      expect(ruZip.error).toMatch(CYRILLIC_RE);
    }
  });
});

describe('getContrastOnAccent and SettingsProvider contrast/language sync', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.style.removeProperty('--on-accent');
  });

  it('returns dark text on bright accents and white text on dark/saturated accents', () => {
    expect(getContrastOnAccent('#eab308')).toBe('#0f0f0f');
    expect(getContrastOnAccent('#ffffff')).toBe('#0f0f0f');
    expect(getContrastOnAccent('#facc15')).toBe('#0f0f0f');
    expect(getContrastOnAccent('#22d3ee')).toBe('#0f0f0f');

    expect(getContrastOnAccent('#000000')).toBe('#ffffff');
    expect(getContrastOnAccent('#3b82f6')).toBe('#ffffff');
    expect(getContrastOnAccent('#f97316')).toBe('#0f0f0f');
    expect(getContrastOnAccent('#1e293b')).toBe('#ffffff');
    expect(getContrastOnAccent('#ef4444')).toBe('#ffffff');
    expect(getContrastOnAccent('invalid')).toBe('#ffffff');
  });

  it('sets --on-accent, clears it when customAccent is invalid, and syncs setLanguage only when language changes', () => {
    const setLanguage = vi.fn();
    const api = {
      setLanguage,
      updateShortcuts: vi.fn(),
      setStartupMode: vi.fn(),
      setHumanTyperConfig: vi.fn(),
      setAutoclickerConfig: vi.fn(),
      updateAiKey: vi.fn(),
      onToggleGlobalShortcuts: vi.fn().mockReturnValue(vi.fn()),
    };
    (window as unknown as { electronAPI: typeof api }).electronAPI = api;

    function TestControl() {
      const { updateSettings } = useSettings();
      return React.createElement(
        'div',
        null,
        React.createElement(
          'button',
          { 'data-testid': 'theme-light', onClick: () => updateSettings({ theme: 'light', customAccent: null }) },
          'Light'
        ),
        React.createElement(
          'button',
          { 'data-testid': 'accent-bright', onClick: () => updateSettings({ customAccent: '#fef08a' }) },
          'Bright'
        ),
        React.createElement(
          'button',
          { 'data-testid': 'accent-invalid', onClick: () => updateSettings({ customAccent: 'not-a-hex' }) },
          'Invalid'
        ),
        React.createElement(
          'button',
          { 'data-testid': 'opacity', onClick: () => updateSettings({ bgOpacity: 0.8 }) },
          'Opacity'
        ),
        React.createElement(
          'button',
          { 'data-testid': 'lang-ru', onClick: () => updateSettings({ language: 'ru' }) },
          'RU'
        )
      );
    }

    render(
      React.createElement(SettingsProvider, null, React.createElement(TestControl))
    );

    // Default dark theme uses #eab308 -> #0f0f0f, and initial language 'en' syncs once
    expect(document.documentElement.style.getPropertyValue('--on-accent')).toBe('#0f0f0f');
    expect(setLanguage).toHaveBeenCalledTimes(1);
    expect(setLanguage).toHaveBeenLastCalledWith('en');

    fireEvent.click(screen.getByTestId('theme-light'));
    expect(document.documentElement.style.getPropertyValue('--on-accent')).toBe('#ffffff');

    fireEvent.click(screen.getByTestId('accent-bright'));
    expect(document.documentElement.style.getPropertyValue('--on-accent')).toBe('#0f0f0f');

    fireEvent.click(screen.getByTestId('accent-invalid'));
    expect(document.documentElement.style.getPropertyValue('--on-accent')).toBe('');

    setLanguage.mockClear();
    fireEvent.click(screen.getByTestId('opacity'));
    expect(setLanguage).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('lang-ru'));
    expect(setLanguage).toHaveBeenCalledTimes(1);
    expect(setLanguage).toHaveBeenLastCalledWith('ru');
  });
});
