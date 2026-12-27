// @vitest-environment jsdom
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import SettingsAboutTab from '../../src/components/settings/SettingsAboutTab';
import { t, type Lang } from '../../src/i18n/texts';

const mocks = vi.hoisted(() => ({
  extendedMode: false,
  language: 'en' as Lang,
  activeTools: {
    stopwatch: true,
    numismatics: true,
    wallpaper: true,
  },
  pinnedTools: {
    stopwatch: true,
    numismatics: true,
  },
  updateSettings: vi.fn(),
  confirm: vi.fn<() => Promise<boolean>>(),
  clearWallpaper: vi.fn<() => Promise<void>>(),
  setWallpaperEnabled: vi.fn<(enabled: boolean) => Promise<void> | void>(),
}));

vi.mock('../../src/contexts/SettingsContext', async () => {
  const actual = await vi.importActual<typeof import('../../src/contexts/SettingsContext')>(
    '../../src/contexts/SettingsContext'
  );
  return {
    ...actual,
    useSettings: () => ({
      extendedMode: mocks.extendedMode,
      activeTools: mocks.activeTools,
      pinnedTools: mocks.pinnedTools,
      updateSettings: mocks.updateSettings,
      language: mocks.language,
    }),
  };
});

vi.mock('../../src/contexts/ModalContext', () => ({
  useModal: () => ({
    confirm: mocks.confirm,
  }),
}));

vi.mock('../../src/components/DonateModal', () => ({
  default: () => null,
}));

describe('SettingsAboutTab', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.extendedMode = false;
    mocks.language = 'en';
    mocks.confirm.mockResolvedValue(true);
    mocks.clearWallpaper.mockResolvedValue(undefined);
    mocks.setWallpaperEnabled.mockResolvedValue(undefined);

    Object.defineProperty(window, 'electronAPI', {
      configurable: true,
      writable: true,
      value: {
        getAppVersion: vi.fn().mockResolvedValue('1.9.4'),
        onUpdateAvailable: vi.fn(() => () => {}),
        onDownloadProgress: vi.fn(() => () => {}),
        onUpdateDownloaded: vi.fn(() => () => {}),
        onUpdateError: vi.fn(() => () => {}),
        clearWallpaper: mocks.clearWallpaper,
        setWallpaperEnabled: mocks.setWallpaperEnabled,
      },
    });
  });

  it('does not render Exit secret mode button when extendedMode is false', () => {
    mocks.extendedMode = false;
    render(<SettingsAboutTab />);

    expect(screen.queryByRole('button', { name: t('en', 'exitSecretModeBtn') })).toBeNull();
  });

  it('renders Exit secret mode button when extendedMode is true and disables secret mode on confirmation', async () => {
    mocks.extendedMode = true;
    render(<SettingsAboutTab />);

    const exitBtn = screen.getByRole('button', { name: t('en', 'exitSecretModeBtn') });
    expect(exitBtn).toBeInTheDocument();

    fireEvent.click(exitBtn);

    await waitFor(() => {
      expect(mocks.confirm).toHaveBeenCalledWith(t('en', 'confirmExitSecretMode'));
    });

    await waitFor(() => {
      expect(mocks.clearWallpaper).toHaveBeenCalledTimes(1);
      expect(mocks.setWallpaperEnabled).toHaveBeenCalledWith(false);
      expect(mocks.updateSettings).toHaveBeenCalledWith({
        extendedMode: false,
        wallpaperAutoRestore: false,
        activeTools: {
          ...mocks.activeTools,
          numismatics: false,
          wallpaper: false,
        },
        pinnedTools: {
          ...mocks.pinnedTools,
          numismatics: false,
        },
      });
    });
  });

  it('still updates settings when clearWallpaper rejects during exitSecretMode', async () => {
    mocks.extendedMode = true;
    mocks.clearWallpaper.mockRejectedValueOnce(new Error('IPC failure'));
    render(<SettingsAboutTab />);

    const exitBtn = screen.getByRole('button', { name: t('en', 'exitSecretModeBtn') });
    fireEvent.click(exitBtn);

    await waitFor(() => {
      expect(mocks.updateSettings).toHaveBeenCalledWith({
        extendedMode: false,
        wallpaperAutoRestore: false,
        activeTools: {
          ...mocks.activeTools,
          numismatics: false,
          wallpaper: false,
        },
        pinnedTools: {
          ...mocks.pinnedTools,
          numismatics: false,
        },
      });
    });
  });

  it('renders Introx on the royal red sofa and Endri0 in the Tester Hall of Fame modal', () => {
    render(<SettingsAboutTab />);

    const aboutBtn = screen.getByRole('button', { name: new RegExp(t('en', 'aboutUsBtn')) });
    fireEvent.click(aboutBtn);

    const sofaCard = screen.getByTestId('introx-royal-sofa');
    expect(sofaCard).toBeInTheDocument();
    expect(sofaCard).toHaveTextContent('Introx');
    expect(screen.getByText('Endri0')).toBeInTheDocument();
  });
});
