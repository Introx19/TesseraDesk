// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import SuperHumanizer from '../src/components/dlc/SuperHumanizer';
import { translations } from '../src/i18n/texts';

const updateSettingsMock = vi.fn();

vi.mock('../src/contexts/SettingsContext', () => ({
  useSettings: () => ({
    geminiApiKey: 'test-key',
    geminiModel: 'gemini-3.6-flash',
    superHumanizerLanguage: 'en',
    panicHotkey: 'F9',
    updateSettings: updateSettingsMock,
  }),
}));

vi.mock('../src/hooks/useWindowSize', () => ({
  useWindowSize: () => ({ isSm: false, width: 1200, height: 800 }),
}));

vi.mock('../src/components/Notes', () => ({
  default: () => <div>Notes Disguise</div>,
}));

describe('SuperHumanizer UI Upgrades', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.setItem('sh_eula_accepted', '1');
    Object.assign(window, {
      electronAPI: {
        analyzeText: vi.fn().mockResolvedValue({ result: 'Analysis OK', logs: ['[log] analyze'] }),
        humanizeText: vi.fn().mockResolvedValue({
          result: 'Humanized output text',
          usedModel: 'gemini-3.6-flash',
          logs: ['[log] humanize'],
        }),
      },
    });
    Object.assign(navigator, {
      clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
    });
  });

  it('displays active model pill, transfers result to input, and closes settings modal on Escape', async () => {
    render(<SuperHumanizer />);

    expect(screen.getByText('gemini-3.6-flash')).toBeInTheDocument();

    const textarea = screen.getByPlaceholderText(translations.en.shScanPrompt) as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: 'AI generated draft text' } });
    fireEvent.click(screen.getByRole('button', { name: translations.en.shHumanize }));

    await waitFor(() => {
      expect(screen.getByDisplayValue('Humanized output text')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: translations.en.shUseAsInput }));
    expect(textarea.value).toBe('Humanized output text');

    fireEvent.click(screen.getByRole('button', { name: translations.en.shSettingsTooltip }));
    expect(screen.getByText(translations.en.shAppConfig)).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByText(translations.en.shAppConfig)).not.toBeInTheDocument();
  });
});
