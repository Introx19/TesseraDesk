// @vitest-environment jsdom
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import { translations } from '../src/i18n/texts';
import DevTools from '../src/components/dlc/DevTools';

const h = vi.hoisted(() => ({
  language: 'en' as 'en' | 'ru',
  isXs: false,
  isSm: false,
}));

vi.mock('../src/contexts/SettingsContext', () => ({
  useSettings: () => ({
    language: h.language,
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

describe('DevTools Pro Upgrades', () => {
  let clipboardWriteTextMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    h.language = 'en';
    h.isXs = false;
    h.isSm = false;

    clipboardWriteTextMock = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, {
      clipboard: {
        writeText: clipboardWriteTextMock,
      },
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  describe('Time / URL Tab', () => {
    it('converts Unix timestamp 1700000000 (seconds) and ISO dates accurately with copy buttons and Now button', () => {
      render(<DevTools />);

      // Switch to Time / URL tab
      fireEvent.click(screen.getByText(translations.en.devTools_timeUrlTitle));

      const timeInput = screen.getByPlaceholderText(translations.en.dtUnixPlaceholder) as HTMLInputElement;
      expect(timeInput).toBeInTheDocument();

      // Test 1700000000 conversion (seconds)
      fireEvent.change(timeInput, { target: { value: '1700000000' } });

      expect(screen.getByText('2023-11-14T22:13:20.000Z')).toBeInTheDocument();
      expect(screen.getByText('1700000000')).toBeInTheDocument();
      expect(screen.getByText('1700000000000')).toBeInTheDocument();
      expect(screen.getByText(new Date(1700000000000).toLocaleString())).toBeInTheDocument();

      // Test copy on UTC ISO
      const copyButtons = screen.getAllByTitle(translations.en.copy);
      fireEvent.click(copyButtons[0]);
      expect(clipboardWriteTextMock).toHaveBeenCalled();

      // Test Now button
      const nowBtn = screen.getByRole('button', { name: translations.en.dtUnixNow });
      fireEvent.click(nowBtn);
      expect(/^\d{10}$/.test(timeInput.value)).toBe(true);

      // Test ISO string parsing
      fireEvent.change(timeInput, { target: { value: '2025-01-01T00:00:00.000Z' } });
      expect(screen.getByText('1735689600')).toBeInTheDocument();
      expect(screen.getByText('1735689600000')).toBeInTheDocument();
    });

    it('parses URL into protocol, host, pathname, hash, and decoded searchParams table with copy support', () => {
      render(<DevTools />);

      fireEvent.click(screen.getByText(translations.en.devTools_timeUrlTitle));

      const urlInput = screen.getByPlaceholderText(translations.en.dtUrlPlaceholder);
      const testUrl = 'https://flowdesk.dev:9000/api/v2/items?filter=active&sort=desc&tag=tool#section-overview';
      fireEvent.change(urlInput, { target: { value: testUrl } });

      // Protocol, host, pathname, hash checks
      expect(screen.getByText('https:')).toBeInTheDocument();
      expect(screen.getByText('flowdesk.dev:9000')).toBeInTheDocument();
      expect(screen.getByText('/api/v2/items')).toBeInTheDocument();
      expect(screen.getByText('#section-overview')).toBeInTheDocument();

      // Search parameters table
      expect(screen.getByText('Search Parameters (3)')).toBeInTheDocument();
      expect(screen.getByText('filter')).toBeInTheDocument();
      expect(screen.getByText('active')).toBeInTheDocument();
      expect(screen.getByText('sort')).toBeInTheDocument();
      expect(screen.getByText('desc')).toBeInTheDocument();
      expect(screen.getByText('tag')).toBeInTheDocument();
      expect(screen.getByText('tool')).toBeInTheDocument();

      // Copying search parameter value
      const copyParamButtons = screen.getAllByTitle(translations.en.copy);
      fireEvent.click(copyParamButtons[copyParamButtons.length - 1]);
      expect(clipboardWriteTextMock).toHaveBeenCalledWith('tool');
    });

    it('shows error gracefully when invalid URL is entered', () => {
      render(<DevTools />);

      fireEvent.click(screen.getByText(translations.en.devTools_timeUrlTitle));
      const urlInput = screen.getByPlaceholderText(translations.en.dtUrlPlaceholder);
      fireEvent.change(urlInput, { target: { value: 'not-a-valid-url' } });

      expect(screen.queryByText('Search Parameters')).not.toBeInTheDocument();
    });
  });

  describe('Text / JSON Tab Upgrades', () => {
    it('converts case properly: hello_world -> camelCase, snake_case, kebab-case, UPPER, lower', () => {
      render(<DevTools />);

      const input = screen.getByPlaceholderText(translations.en.dtInputPlaceholder);
      const output = screen.getByPlaceholderText(translations.en.dtOutputPlaceholder) as HTMLTextAreaElement;

      fireEvent.change(input, { target: { value: 'hello_world' } });

      // camelCase
      fireEvent.click(screen.getByRole('button', { name: 'camelCase' }));
      expect(output.value).toBe('helloWorld');

      // snake_case
      fireEvent.click(screen.getByRole('button', { name: 'snake_case' }));
      expect(output.value).toBe('hello_world');

      // kebab-case
      fireEvent.click(screen.getByRole('button', { name: 'kebab-case' }));
      expect(output.value).toBe('hello-world');

      // UPPER
      fireEvent.click(screen.getByRole('button', { name: 'UPPER' }));
      expect(output.value).toBe('HELLO_WORLD');

      // lower
      fireEvent.click(screen.getByRole('button', { name: 'lower' }));
      expect(output.value).toBe('hello_world');
    });

    it('toggles collapsible Text Diff panel and renders line-by-line additions and removals with status background styling', () => {
      render(<DevTools />);

      // Diff panel initially not visible
      expect(screen.queryByPlaceholderText(translations.en.dtDiffOriginal)).not.toBeInTheDocument();

      // Open diff panel
      fireEvent.click(screen.getByRole('button', { name: translations.en.dtDiffTitle }));
      const originalInput = screen.getByPlaceholderText(translations.en.dtDiffOriginal);
      const modifiedInput = screen.getByPlaceholderText(translations.en.dtDiffModified);
      expect(originalInput).toBeInTheDocument();
      expect(modifiedInput).toBeInTheDocument();

      fireEvent.change(originalInput, { target: { value: 'lineA\nlineOld\nlineC' } });
      fireEvent.change(modifiedInput, { target: { value: 'lineA\nlineNew\nlineC\nlineExtra' } });

      // Unchanged line
      expect(screen.getByText('lineA')).toBeInTheDocument();
      expect(screen.getByText('lineC')).toBeInTheDocument();

      // Removal line
      const oldElement = screen.getByText('lineOld').closest('div');
      expect(oldElement).toHaveTextContent('- lineOld');
      expect(oldElement).toHaveStyle({ background: 'var(--status-danger-bg)' });

      // Addition lines
      const newElement = screen.getByText('lineNew').closest('div');
      expect(newElement).toHaveTextContent('+ lineNew');
      expect(newElement).toHaveStyle({ background: 'var(--status-success-bg)' });

      const extraElement = screen.getByText('lineExtra').closest('div');
      expect(extraElement).toHaveTextContent('+ lineExtra');
      expect(extraElement).toHaveStyle({ background: 'var(--status-success-bg)' });

      // Toggle diff panel closed
      fireEvent.click(screen.getByRole('button', { name: translations.en.dtDiffTitle }));
      expect(screen.queryByPlaceholderText(translations.en.dtDiffOriginal)).not.toBeInTheDocument();
    });
  });

  describe('Hash / UUID Tab Upgrade', () => {
    it('generates secure password respecting length setting and symbols toggle', () => {
      render(<DevTools />);

      // Switch to Hash / UUID tab
      fireEvent.click(screen.getByText(translations.en.devTools_hashTitle));

      const generateBtn = screen.getByRole('button', { name: translations.en.dtPasswordGen });
      expect(generateBtn).toBeInTheDocument();

      const numberInput = screen.getByRole('spinbutton');
      const symbolsCheckbox = screen.getByLabelText(translations.en.dtPasswordSymbols) as HTMLInputElement;
      const outputTextarea = screen.getByPlaceholderText(translations.en.dtOutputPlaceholder) as HTMLTextAreaElement;

      // Test length 32 with symbols
      fireEvent.change(numberInput, { target: { value: '32' } });
      fireEvent.click(generateBtn);
      expect(outputTextarea.value.length).toBe(32);

      // Test length 20 without symbols (alphanumeric only)
      fireEvent.change(numberInput, { target: { value: '20' } });
      if (symbolsCheckbox.checked) {
        fireEvent.click(symbolsCheckbox);
      }
      expect(symbolsCheckbox.checked).toBe(false);

      fireEvent.click(generateBtn);
      expect(outputTextarea.value.length).toBe(20);
      expect(/^[A-Za-z0-9]+$/.test(outputTextarea.value)).toBe(true);
    });
  });

  describe('Russian localization check', () => {
    it('displays tabs and labels correctly in Russian', () => {
      h.language = 'ru';
      render(<DevTools />);

      expect(screen.getByText(translations.ru.devTools_timeUrlTitle)).toBeInTheDocument();
      fireEvent.click(screen.getByText(translations.ru.devTools_timeUrlTitle));
      expect(screen.getByRole('button', { name: translations.ru.dtUnixNow })).toBeInTheDocument();
      expect(screen.getByPlaceholderText(translations.ru.dtUnixPlaceholder)).toBeInTheDocument();
      expect(screen.getByPlaceholderText(translations.ru.dtUrlPlaceholder)).toBeInTheDocument();
    });
  });
});
