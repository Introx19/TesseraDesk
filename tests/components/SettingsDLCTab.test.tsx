// @vitest-environment jsdom
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import SettingsDLCTab from '../../src/components/settings/SettingsDLCTab';

const mockUpdateSettings = vi.fn();
const mockConfirm = vi.fn().mockResolvedValue(true);

const defaultActiveTools = {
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
  worldClock: true,
  devTools: false,
  autoclicker: false,
  numismatics: false,
  humanTyper: false,
  superHumanizer: false,
  creatorStudio: false,
  wallpaper: false,
};

const mockUseSettings = vi.fn(() => ({
  activeTools: { ...defaultActiveTools },
  extendedMode: false,
  updateSettings: mockUpdateSettings,
  language: 'en' as const,
}));

vi.mock('../../src/contexts/SettingsContext', () => ({
  useSettings: () => mockUseSettings(),
}));

vi.mock('../../src/contexts/ModalContext', () => ({
  useModal: () => ({
    confirm: mockConfirm,
  }),
}));

describe('SettingsDLCTab', () => {
  let mockElectronAPI: {
    fetchDlcCatalog: ReturnType<typeof vi.fn>;
    getPlugins: ReturnType<typeof vi.fn>;
    installDlcFromUrl: ReturnType<typeof vi.fn>;
    uninstallPlugin: ReturnType<typeof vi.fn>;
    getDisplays: ReturnType<typeof vi.fn>;
    setWallpaperTarget: ReturnType<typeof vi.fn>;
    clearWallpaper: ReturnType<typeof vi.fn>;
    getWallpaperStatus: ReturnType<typeof vi.fn>;
    onWallpaperStatusChanged: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockUseSettings.mockReturnValue({
      activeTools: { ...defaultActiveTools },
      extendedMode: false,
      updateSettings: mockUpdateSettings,
      language: 'en',
    });

    mockElectronAPI = {
      fetchDlcCatalog: vi.fn().mockResolvedValue({ success: true, items: [] }),
      getPlugins: vi.fn().mockResolvedValue([]),
      installDlcFromUrl: vi.fn().mockResolvedValue({ success: true, pluginId: 'com.test.dlc' }),
      uninstallPlugin: vi.fn().mockResolvedValue({ success: true }),
      getDisplays: vi.fn().mockResolvedValue([
        { id: 1, label: 'Main Display', bounds: { x: 0, y: 0, width: 1920, height: 1080 }, isPrimary: true },
      ]),
      setWallpaperTarget: vi.fn().mockResolvedValue({ success: true }),
      clearWallpaper: vi.fn().mockResolvedValue(undefined),
      getWallpaperStatus: vi.fn().mockResolvedValue({ active: false, target: null, displayId: null, interactive: false }),
      onWallpaperStatusChanged: vi.fn(() => () => {}),
    };

    (window as unknown as { electronAPI: typeof mockElectronAPI }).electronAPI = mockElectronAPI;
  });

  it('hides wallpaper DLC when extendedMode is false and shows it when extendedMode is true', async () => {
    const { rerender } = render(<SettingsDLCTab />);
    await waitFor(() => expect(mockElectronAPI.fetchDlcCatalog).toHaveBeenCalledTimes(1));

    expect(screen.queryByText('Live Desktop Wallpaper')).not.toBeInTheDocument();

    mockUseSettings.mockReturnValue({
      activeTools: { ...defaultActiveTools, wallpaper: true },
      extendedMode: true,
      updateSettings: mockUpdateSettings,
      language: 'en',
    });

    rerender(<SettingsDLCTab />);

    await waitFor(() => expect(mockElectronAPI.getDisplays).toHaveBeenCalled());
    expect(screen.getAllByText('Live Desktop Wallpaper').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByTestId('wallpaper-control-card')).toBeInTheDocument();
  });

  it('renders GitHub DLC Store catalog, detects available updates, and calls installDlcFromUrl on Update/Install', async () => {
    mockElectronAPI.fetchDlcCatalog.mockResolvedValue({
      success: true,
      items: [
        {
          id: 'com.example.weather',
          name: 'Weather Widget',
          description: 'Shows live weather',
          version: '2.1.0',
          minAppVersion: '1.5.0',
          downloadUrl: 'https://github.com/example/weather/releases/download/v2.1.0/weather.zip',
          sha256: 'abc123',
        },
        {
          id: 'com.example.stocks',
          name: 'Stock Ticker',
          description: 'Live market prices',
          version: '1.0.0',
          minAppVersion: '1.4.0',
          downloadUrl: 'https://github.com/example/stocks/releases/download/v1.0.0/stocks.zip',
          sha256: 'def456',
        },
      ],
    });

    mockElectronAPI.getPlugins.mockResolvedValue([
      {
        id: 'com.example.weather',
        name: 'Weather Widget',
        version: '1.9.0',
        absolutePath: '/plugins/weather',
        folderName: 'weather',
      },
    ]);

    render(<SettingsDLCTab />);

    // Update badge count should appear on the GitHub DLC Store tab
    await waitFor(() => {
      expect(screen.getByTestId('dlc-update-badge')).toHaveTextContent('1');
    });

    fireEvent.click(screen.getByRole('button', { name: /GitHub DLC Store/i }));

    expect(screen.getByText('Weather Widget')).toBeInTheDocument();
    expect(screen.getByText('Stock Ticker')).toBeInTheDocument();
    expect(screen.getByText('Update available v2.1.0')).toBeInTheDocument();

    // Click Update on the outdated plugin
    fireEvent.click(screen.getByRole('button', { name: 'Update' }));
    await waitFor(() => {
      expect(mockElectronAPI.installDlcFromUrl).toHaveBeenCalledWith(
        'https://github.com/example/weather/releases/download/v2.1.0/weather.zip',
        'abc123',
      );
    });

    // Click Install on the not-yet-installed plugin
    fireEvent.click(screen.getByRole('button', { name: 'Install' }));
    await waitFor(() => {
      expect(mockElectronAPI.installDlcFromUrl).toHaveBeenCalledWith(
        'https://github.com/example/stocks/releases/download/v1.0.0/stocks.zip',
        'def456',
      );
    });
  });
});
