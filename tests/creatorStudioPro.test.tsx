import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import CreatorStudio from '../src/components/dlc/CreatorStudio';
import { ModalProvider } from '../src/contexts/ModalContext';
import { translations } from '../src/i18n/texts';

vi.mock('../src/contexts/SettingsContext', () => ({
  useSettings: () => ({ language: 'en' }),
}));

describe('CreatorStudio Pro Upgrades', () => {
  const mockPlugins = [
    {
      id: 'weather-widget',
      name: 'Weather Widget',
      version: '1.2.0',
      author: 'Yarik',
      description: 'Shows forecast',
      main: 'index.js',
      folderName: 'weather-widget',
      absolutePath: 'C:/plugins/weather-widget',
      isVerified: true,
    },
    {
      id: 'dice-roller',
      name: 'Dice Roller',
      version: '0.9.0',
      author: 'Alice',
      description: 'Rolls D20',
      main: 'index.js',
      folderName: 'dice-roller',
      absolutePath: 'C:/plugins/dice-roller',
      isVerified: false,
    },
  ];

  const getPluginsMock = vi.fn().mockResolvedValue(mockPlugins);
  const selectFileMock = vi.fn().mockResolvedValue('C:/downloads/my-plugin.zip');
  const verifyPluginZipMock = vi.fn().mockResolvedValue({ valid: true });

  beforeEach(() => {
    vi.clearAllMocks();
    getPluginsMock.mockResolvedValue(mockPlugins);
    Object.assign(window, {
      electronAPI: {
        getPlugins: getPluginsMock,
        selectFile: selectFileMock,
        installPlugin: vi.fn().mockResolvedValue({ success: true }),
        uninstallPlugin: vi.fn().mockResolvedValue({ success: true }),
        verifyPluginZip: verifyPluginZipMock,
        sendWebhook: vi.fn().mockResolvedValue({ success: true }),
      },
    });
    Object.assign(navigator, {
      clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
    });
  });

  it('renders plugin IDs, filters plugins via search, and refreshes list', async () => {
    render(
      <ModalProvider>
        <CreatorStudio />
      </ModalProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Weather Widget')).toBeInTheDocument();
    });

    expect(screen.getByText('weather-widget')).toBeInTheDocument();
    expect(screen.getByText('dice-roller')).toBeInTheDocument();

    const search = screen.getByPlaceholderText(translations.en.csSearchPlaceholder);
    fireEvent.change(search, { target: { value: 'dice' } });

    expect(screen.queryByText('Weather Widget')).not.toBeInTheDocument();
    expect(screen.getByText('Dice Roller')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: translations.en.csRefresh }));
    await waitFor(() => {
      expect(getPluginsMock).toHaveBeenCalledTimes(2);
    });
  });

  it('shows quick manifest.json template copy and selected zip basename in dev tab', async () => {
    render(
      <ModalProvider>
        <CreatorStudio />
      </ModalProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: translations.en.dlcDevTab }));

    expect(screen.getByText(translations.en.csTemplateTitle)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: translations.en.csCopyTemplate }));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(expect.stringContaining('"id": "my-cool-widget"'));

    fireEvent.click(screen.getByRole('button', { name: translations.en.dlcSendVerify }));
    await waitFor(() => {
      expect(screen.getByText('my-plugin.zip')).toBeInTheDocument();
    });
  });
});
