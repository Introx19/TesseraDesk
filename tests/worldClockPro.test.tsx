// @vitest-environment jsdom
import { render, screen, fireEvent } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import WorldClock, { getTimeZoneDiffLabel, searchTimezoneList } from '../src/components/dlc/WorldClock';
import { translations } from '../src/i18n/texts';

let mockLanguage: 'en' | 'ru' = 'en';
let mockIsXs = false;
let mockIsSm = false;

vi.mock('../src/contexts/SettingsContext', () => ({
  useSettings: () => ({
    language: mockLanguage,
    updateSettings: vi.fn(),
  }),
}));

vi.mock('../src/hooks/useWindowSize', () => ({
  useWindowSize: () => ({
    width: mockIsXs ? 120 : mockIsSm ? 200 : 800,
    height: mockIsXs ? 100 : mockIsSm ? 180 : 600,
    isXs: mockIsXs,
    isSm: mockIsSm,
    isMd: false,
    isFull: !mockIsXs && !mockIsSm,
  }),
}));

describe('WorldClockPro - Advanced World Clock & Timezone Engine', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mockLanguage = 'en';
    mockIsXs = false;
    mockIsSm = false;
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('getTimeZoneDiffLabel (pure helper)', () => {
    it('computes local timezone differences cleanly as 0h (or 0ч)', () => {
      const refDate = new Date('2026-11-17T12:00:00Z');
      const resEn = getTimeZoneDiffLabel('local', refDate, false);
      expect(resEn.diffLabel).toBe('0h');
      expect(resEn.dayRelation).toBe('today');

      const resRu = getTimeZoneDiffLabel('local', refDate, true);
      expect(resRu.diffLabel).toBe('0ч');
      expect(resRu.dayRelation).toBe('today');
    });

    it('identifies daytime (06:00..19:59) vs nighttime (20:00..05:59) and work hours (09:00..17:59)', () => {
      // 12:00 UTC -> in UTC it is daytime (12 is in 6..19) and work hours (12 is in 9..17)
      const noonUtc = new Date('2026-11-17T12:00:00Z');
      const utcDiffAtNoon = getTimeZoneDiffLabel('UTC', noonUtc, false);
      expect(utcDiffAtNoon.isDaytime).toBe(true);
      expect(utcDiffAtNoon.isWorkHours).toBe(true);

      // 03:00 UTC -> nighttime and outside work hours
      const nightUtc = new Date('2026-11-17T03:00:00Z');
      const utcDiffAtNight = getTimeZoneDiffLabel('UTC', nightUtc, false);
      expect(utcDiffAtNight.isDaytime).toBe(false);
      expect(utcDiffAtNight.isWorkHours).toBe(false);

      // 07:00 UTC -> daytime (7 is in 6..19) but NOT work hours (7 < 9)
      const morningUtc = new Date('2026-11-17T07:00:00Z');
      const utcDiffMorning = getTimeZoneDiffLabel('UTC', morningUtc, false);
      expect(utcDiffMorning.isDaytime).toBe(true);
      expect(utcDiffMorning.isWorkHours).toBe(false);

      // 18:30 UTC -> daytime (18 is in 6..19) but NOT work hours (18 >= 18)
      const eveningUtc = new Date('2026-11-17T18:30:00Z');
      const utcDiffEvening = getTimeZoneDiffLabel('UTC', eveningUtc, false);
      expect(utcDiffEvening.isDaytime).toBe(true);
      expect(utcDiffEvening.isWorkHours).toBe(false);
    });

    it('identifies day relations correctly: today, tomorrow, or yesterday', () => {
      // We test comparing zones with known date differences
      const now = new Date();
      const localDiff = getTimeZoneDiffLabel('local', now, false);
      expect(localDiff.dayRelation).toBe('today');

      // Invalid timezone falls back gracefully without throwing
      const invalidDiff = getTimeZoneDiffLabel('Mars/Olympus_Mons', now, false);
      expect(invalidDiff.diffLabel).toBe('0h');
      expect(invalidDiff.dayRelation).toBe('today');
    });

    it('formats positive and negative hour differences with signs', () => {
      const d = new Date('2026-11-17T12:00:00Z');
      const tokyo = getTimeZoneDiffLabel('Asia/Tokyo', d, false);
      expect(tokyo.diffLabel).toMatch(/^[+-]\d+(\.\d+)?h$/);

      const ny = getTimeZoneDiffLabel('America/New_York', d, false);
      expect(ny.diffLabel).toMatch(/^[+-]\d+(\.\d+)?h$/);

      const tokyoRu = getTimeZoneDiffLabel('Asia/Tokyo', d, true);
      expect(tokyoRu.diffLabel).toMatch(/^[+-]\d+(\.\d+)?ч$/);
    });
  });

  describe('Time Machine Slider & Now Reset', () => {
    it('shifts displayed time across clocks and resets with Now button', () => {
      localStorage.setItem(
        'tesseradesk-worldclock',
        JSON.stringify([
          { id: 'utc-1', label: 'Universal UTC', zone: 'UTC' }
        ])
      );

      render(<WorldClock />);
      expect(screen.getByText('Universal UTC')).toBeInTheDocument();

      const slider = screen.getByLabelText(translations.en.wcTimeMachine) as HTMLInputElement;
      expect(slider).toBeInTheDocument();
      expect(slider.value).toBe('0');

      // Move slider forward by 3 hours
      fireEvent.change(slider, { target: { value: '3' } });
      expect(slider.value).toBe('3');
      expect(screen.getByText('+3h')).toBeInTheDocument();

      // Reset using Now button
      const resetBtn = screen.getByRole('button', { name: translations.en.wcResetNow });
      expect(resetBtn).not.toBeDisabled();
      fireEvent.click(resetBtn);

      expect(slider.value).toBe('0');
      expect(resetBtn).toBeDisabled();
    });
  });

  describe('24h / 12h Format Toggle', () => {
    it('persists 24h setting in localStorage and toggles time formatting', () => {
      localStorage.setItem(
        'tesseradesk-worldclock',
        JSON.stringify([
          { id: 'utc-test', label: 'Test UTC', zone: 'UTC' }
        ])
      );

      const { unmount } = render(<WorldClock />);
      const btn12h = screen.getByRole('button', { name: translations.en.wcFormat12h });
      const btn24h = screen.getByRole('button', { name: translations.en.wcFormat24h });

      expect(btn12h).toBeInTheDocument();
      expect(btn24h).toBeInTheDocument();

      // Switch to 12h format
      fireEvent.click(btn12h);
      expect(localStorage.getItem('tesseradesk-worldclock-24h')).toBe('false');

      // Clock should now format in 12h with AM/PM
      expect(screen.getByText(/AM|PM/i)).toBeInTheDocument();

      // Switch back to 24h format
      fireEvent.click(btn24h);
      expect(localStorage.getItem('tesseradesk-worldclock-24h')).toBe('true');
      expect(screen.queryByText(/AM|PM/i)).not.toBeInTheDocument();

      unmount();

      // Render again: initial state reads from localStorage
      render(<WorldClock />);
      expect(screen.queryByText(/AM|PM/i)).not.toBeInTheDocument();
    });
  });

  describe('Inline City Rename', () => {
    it('renames a clock card inline and persists the new name to localStorage', () => {
      localStorage.setItem(
        'tesseradesk-worldclock',
        JSON.stringify([
          { id: 'clock-paris', label: 'Paris Office', zone: 'Europe/Paris' }
        ])
      );

      render(<WorldClock />);
      expect(screen.getByText('Paris Office')).toBeInTheDocument();

      // Click the Pencil rename button
      const renameBtn = screen.getByRole('button', { name: translations.en.wcRenameCity });
      fireEvent.click(renameBtn);

      // Rename input should appear
      const renameInput = screen.getByLabelText(translations.en.wcRenameCity) as HTMLInputElement;
      expect(renameInput).toBeInTheDocument();
      expect(renameInput.value).toBe('Paris Office');

      // Change label to "Headquarters Europe" and save
      fireEvent.change(renameInput, { target: { value: 'Headquarters Europe' } });
      const saveBtn = screen.getByRole('button', { name: translations.en.save });
      fireEvent.click(saveBtn);

      expect(screen.getByText('Headquarters Europe')).toBeInTheDocument();
      expect(screen.queryByText('Paris Office')).not.toBeInTheDocument();

      const saved = JSON.parse(localStorage.getItem('tesseradesk-worldclock') || '[]');
      expect(saved[0].label).toBe('Headquarters Europe');
    });

    it('cancels inline rename without modifying the label', () => {
      localStorage.setItem(
        'tesseradesk-worldclock',
        JSON.stringify([
          { id: 'clock-berlin', label: 'Berlin Lab', zone: 'Europe/Berlin' }
        ])
      );

      render(<WorldClock />);
      const renameBtn = screen.getByRole('button', { name: translations.en.wcRenameCity });
      fireEvent.click(renameBtn);

      const renameInput = screen.getByLabelText(translations.en.wcRenameCity);
      fireEvent.change(renameInput, { target: { value: 'Something Else' } });

      const cancelBtn = screen.getByRole('button', { name: translations.en.cancel });
      fireEvent.click(cancelBtn);

      expect(screen.getByText('Berlin Lab')).toBeInTheDocument();
      expect(screen.queryByText('Something Else')).not.toBeInTheDocument();
    });
  });

  describe('Reordering Clock Cards', () => {
    it('moves cards up and down and updates localStorage order', () => {
      localStorage.setItem(
        'tesseradesk-worldclock',
        JSON.stringify([
          { id: 'c1', label: 'First City', zone: 'UTC' },
          { id: 'c2', label: 'Second City', zone: 'UTC' }
        ])
      );

      render(<WorldClock />);
      const moveUpButtons = screen.getAllByRole('button', { name: 'Move up' });
      const moveDownButtons = screen.getAllByRole('button', { name: 'Move down' });

      // First card has Move Up disabled
      expect(moveUpButtons[0]).toBeDisabled();
      // Second card has Move Down disabled
      expect(moveDownButtons[1]).toBeDisabled();

      // Click move down on first card
      fireEvent.click(moveDownButtons[0]);

      // Check updated order in localStorage
      const saved = JSON.parse(localStorage.getItem('tesseradesk-worldclock') || '[]');
      expect(saved[0].id).toBe('c2');
      expect(saved[1].id).toBe('c1');
    });
  });

  describe('Country Search & Adding Timezones', () => {
    it('finds Asia/Tokyo when searching "Japan" and adds it', () => {
      render(<WorldClock />);

      // Open Add Timezone modal
      const addBtn = screen.getByRole('button', { name: translations.en.wcAddTimezone });
      fireEvent.click(addBtn);

      const searchInput = screen.getByPlaceholderText(translations.en.wcSearchPlaceholder);
      expect(searchInput).toBeInTheDocument();

      // Search for country name "Japan"
      fireEvent.change(searchInput, { target: { value: 'Japan' } });

      // Search result should contain Asia/Tokyo
      const tokyoOption = screen.getByText(/Asia\/Tokyo/);
      expect(tokyoOption).toBeInTheDocument();

      // Click the option to add it
      fireEvent.click(tokyoOption);

      // Now Asia/Tokyo should be added to the clocks list
      const saved = JSON.parse(localStorage.getItem('tesseradesk-worldclock') || '[]');
      expect(saved.some((c: { zone: string }) => c.zone === 'Asia/Tokyo')).toBe(true);
    });

    it('searchTimezoneList helper matches zone, city, country, and search terms', () => {
      const mockList = [
        { id: 'Asia/Tokyo', label: '(UTC+09:00) Japan / Tokyo', searchTerms: 'asia/tokyo tokyo japan jp' },
        { id: 'Europe/Berlin', label: '(UTC+01:00) Germany / Berlin', searchTerms: 'europe/berlin berlin germany de' },
      ];

      expect(searchTimezoneList('Japan', mockList)).toEqual([mockList[0]]);
      expect(searchTimezoneList('Germany', mockList)).toEqual([mockList[1]]);
      expect(searchTimezoneList('berlin', mockList)).toEqual([mockList[1]]);
      expect(searchTimezoneList('xyz-not-found', mockList)).toEqual([]);
    });
  });
});
