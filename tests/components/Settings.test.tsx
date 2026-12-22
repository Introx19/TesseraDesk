// @vitest-environment jsdom
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import Settings from '../../src/components/Settings';

// Mock contexts
vi.mock('../../src/contexts/SettingsContext', () => ({
  useSettings: () => ({
    language: 'en',
  })
}));

// Mock i18n
vi.mock('../../src/i18n/texts', () => ({
  t: (lang: string, key: string) => `translated_${key}`,
}));

// Mock the sub-tabs so we don't need to mount the whole application logic
vi.mock('../../src/components/settings/SettingsInterfaceTab', () => ({ default: () => <div data-testid="tab-interface">Interface Tab</div> }));
vi.mock('../../src/components/settings/SettingsSoundTab', () => ({ default: () => <div data-testid="tab-sound">Sound Tab</div> }));
vi.mock('../../src/components/settings/SettingsHotkeysTab', () => ({ default: () => <div data-testid="tab-hotkeys">Hotkeys Tab</div> }));
vi.mock('../../src/components/settings/SettingsToolsTab', () => ({ default: () => <div data-testid="tab-tools">Tools Tab</div> }));
vi.mock('../../src/components/settings/SettingsDLCTab', () => ({ default: () => <div data-testid="tab-dlc">DLC Tab</div> }));
vi.mock('../../src/components/settings/SettingsDataTab', () => ({ default: () => <div data-testid="tab-data">Data Tab</div> }));
vi.mock('../../src/components/settings/SettingsAboutTab', () => ({ default: () => <div data-testid="tab-about">About Tab</div> }));

describe('Settings Component', () => {
  let mockElectronAPI: { resizeWindow: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    vi.clearAllMocks();
    
    // Mock the window.electronAPI
    mockElectronAPI = {
      resizeWindow: vi.fn(),
    };
    (window as unknown as { electronAPI: typeof mockElectronAPI }).electronAPI = mockElectronAPI;
  });

  it('does not force hardcoded resizeWindow(650, 650) on mount (uses toolsRegistry sizing)', () => {
    render(<Settings />);
    expect(mockElectronAPI.resizeWindow).not.toHaveBeenCalled();
  });

  it('renders all tab buttons in the sidebar', () => {
    render(<Settings />);
    
    const sidebar = document.querySelector('.settings-sidebar');
    expect(sidebar).not.toBeNull();
    
    // Check if the 7 tab buttons exist
    const tabs = document.querySelectorAll('.settings-tab');
    expect(tabs.length).toBe(7);
  });

  it('renders Interface tab by default', () => {
    render(<Settings />);
    
    const interfaceTab = screen.getByTestId('tab-interface');
    expect(interfaceTab).toBeInTheDocument();
    
    // Sound tab should not be rendered initially
    const soundTab = screen.queryByTestId('tab-sound');
    expect(soundTab).toBeNull();
  });

  it('switches to Sound tab when clicked', () => {
    render(<Settings />);
    
    // The second tab is Sound (index 1)
    const tabs = document.querySelectorAll('.settings-tab');
    fireEvent.click(tabs[1]);
    
    // Sound tab should now be rendered
    const soundTab = screen.getByTestId('tab-sound');
    expect(soundTab).toBeInTheDocument();
    
    // Interface tab should be unmounted
    const interfaceTab = screen.queryByTestId('tab-interface');
    expect(interfaceTab).toBeNull();
  });

  it('switches to Data tab and renders correct content', () => {
    render(<Settings />);
    
    // Find the data tab
    const tabs = document.querySelectorAll('.settings-tab');
    fireEvent.click(tabs[5]); // Data tab is at index 5
    
    const dataTab = screen.getByTestId('tab-data');
    expect(dataTab).toBeInTheDocument();
  });
});

describe('SettingsProvider granular IPC effects', () => {
  it('does not call updateShortcuts or setStartupMode again when bgOpacity changes, and cleans up toggle listener', async () => {
    localStorage.clear();
    const actualSettings = await vi.importActual<typeof import('../../src/contexts/SettingsContext')>(
      '../../src/contexts/SettingsContext'
    );
    const { SettingsProvider, useSettings } = actualSettings;

    const unsubToggle = vi.fn();
    const api = {
      updateShortcuts: vi.fn(),
      setStartupMode: vi.fn(),
      setHumanTyperConfig: vi.fn(),
      setAutoclickerConfig: vi.fn(),
      updateAiKey: vi.fn(),
      onToggleGlobalShortcuts: vi.fn().mockReturnValue(unsubToggle),
    };
    (window as unknown as { electronAPI: typeof api }).electronAPI = api;

    function TestConsumer() {
      const { bgOpacity, globalShortcutsEnabled, updateSettings } = useSettings();
      return (
        <div>
          <span data-testid="opacity-val">{bgOpacity}</span>
          <span data-testid="shortcuts-enabled">{String(globalShortcutsEnabled)}</span>
          <button data-testid="set-opacity" onClick={() => updateSettings({ bgOpacity: 0.75 })}>
            Set Opacity
          </button>
          <button data-testid="disable-shortcuts" onClick={() => updateSettings({ globalShortcutsEnabled: false })}>
            Disable Shortcuts
          </button>
        </div>
      );
    }

    const { unmount } = render(
      <SettingsProvider>
        <TestConsumer />
      </SettingsProvider>
    );

    expect(api.updateShortcuts).toHaveBeenCalledTimes(1);
    expect(api.setStartupMode).toHaveBeenCalledTimes(1);
    expect(api.setHumanTyperConfig).toHaveBeenCalledTimes(1);
    expect(api.setAutoclickerConfig).toHaveBeenCalledTimes(1);
    expect(api.setAutoclickerConfig).toHaveBeenCalledWith('', 100, 'ms', 'left', 0, 10, false);
    expect(api.updateAiKey).not.toHaveBeenCalled();

    api.updateShortcuts.mockClear();
    api.setStartupMode.mockClear();
    api.setHumanTyperConfig.mockClear();
    api.setAutoclickerConfig.mockClear();
    api.updateAiKey.mockClear();

    fireEvent.click(screen.getByTestId('set-opacity'));
    expect(screen.getByTestId('opacity-val')).toHaveTextContent('0.75');
    expect(document.documentElement.style.getPropertyValue('--bg-opacity')).toBe('0.75');

    expect(api.updateShortcuts).not.toHaveBeenCalled();
    expect(api.setStartupMode).not.toHaveBeenCalled();
    expect(api.setHumanTyperConfig).not.toHaveBeenCalled();
    expect(api.setAutoclickerConfig).not.toHaveBeenCalled();
    expect(api.updateAiKey).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('disable-shortcuts'));
    expect(screen.getByTestId('shortcuts-enabled')).toHaveTextContent('false');
    expect(api.setAutoclickerConfig).toHaveBeenCalledWith('', 100, 'ms', 'left', 0, 10, false);
    expect(api.setHumanTyperConfig).toHaveBeenCalledWith('', '', '', expect.objectContaining({ enterMode: 'enter' }), false);
    expect(api.setStartupMode).not.toHaveBeenCalled();

    unmount();
    expect(unsubToggle).toHaveBeenCalledTimes(1);
  });
});
