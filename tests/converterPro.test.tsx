// @vitest-environment jsdom
import { render, screen, fireEvent, act } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import Converter, {
  convert,
  convertBase,
  isValidBaseString,
  formatConvertedValue,
} from '../src/components/dlc/Converter';

let mockLanguage: 'en' | 'ru' = 'en';

vi.mock('../src/contexts/SettingsContext', () => ({
  useSettings: () => ({ language: mockLanguage }),
}));

describe('Converter Pro Upgrades', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mockLanguage = 'en';
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ rates: { USD: 1, EUR: 0.85 }, time_last_update_unix: 1700000000 }),
      })
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe('Pure Conversions', () => {
    it('Pressure: converts 1 bar to 100000 Pa correctly', () => {
      const res = convert(1, 'bar', 'Pa', 'pressure', {});
      expect(res).toBe(100000);
      expect(formatConvertedValue(res)).toBe('100000');
      expect(convert(100000, 'Pa', 'bar', 'pressure', {})).toBe(1);
      expect(convert(100, 'kPa', 'bar', 'pressure', {})).toBe(1);
      expect(convert(1, 'atm', 'Pa', 'pressure', {})).toBe(101325);
    });

    it('Energy: converts 1 kWh to 3600 kJ correctly', () => {
      expect(convert(1, 'kWh', 'kJ', 'energy', {})).toBe(3600);
      expect(convert(3600, 'kJ', 'kWh', 'energy', {})).toBe(1);
      expect(convert(1, 'Wh', 'J', 'energy', {})).toBe(3600);
      expect(convert(1, 'cal', 'J', 'energy', {})).toBeCloseTo(4.184, 3);
      expect(convert(1, 'kcal', 'kJ', 'energy', {})).toBeCloseTo(4.184, 3);
    });

    it('Angle: converts 180 deg to pi rad correctly', () => {
      const rad = convert(180, 'deg', 'rad', 'angle', {});
      expect(rad).toBeCloseTo(Math.PI, 6);
      expect(convert(Math.PI, 'rad', 'deg', 'angle', {})).toBeCloseTo(180, 6);
      expect(convert(1, 'turn', 'deg', 'angle', {})).toBeCloseTo(360, 6);
      expect(convert(200, 'grad', 'deg', 'angle', {})).toBeCloseTo(180, 6);
    });

    it('Number Base: converts 255 dec <-> FF hex <-> 11111111 bin <-> 377 oct cleanly', () => {
      expect(convertBase('255', 'dec', 'hex')).toBe('FF');
      expect(convertBase('255', 'dec', 'bin')).toBe('11111111');
      expect(convertBase('255', 'dec', 'oct')).toBe('377');

      expect(convertBase('FF', 'hex', 'dec')).toBe('255');
      expect(convertBase('ff', 'hex', 'bin')).toBe('11111111');
      expect(convertBase('FF', 'hex', 'oct')).toBe('377');

      expect(convertBase('11111111', 'bin', 'dec')).toBe('255');
      expect(convertBase('11111111', 'bin', 'hex')).toBe('FF');
      expect(convertBase('11111111', 'bin', 'oct')).toBe('377');

      expect(convertBase('377', 'oct', 'dec')).toBe('255');
      expect(convertBase('377', 'oct', 'hex')).toBe('FF');
      expect(convertBase('377', 'oct', 'bin')).toBe('11111111');
    });

    it('Number Base: handles edge cases like 0, negative integers, and invalid characters', () => {
      expect(convertBase('0', 'dec', 'hex')).toBe('0');
      expect(convertBase('-255', 'dec', 'hex')).toBe('-FF');
      expect(convertBase('-FF', 'hex', 'dec')).toBe('-255');
      expect(convertBase('FF', 'hex', 'hex')).toBe('FF');
      expect(convertBase('', 'dec', 'hex')).toBe('');
      expect(convertBase('invalid', 'hex', 'dec')).toBe('');
      expect(convertBase('102', 'bin', 'dec')).toBe(''); // '2' is invalid in binary
      expect(convertBase('89', 'oct', 'dec')).toBe(''); // '8','9' invalid in octal
    });

    it('isValidBaseString validates input according to the unit radix', () => {
      expect(isValidBaseString('10101', 'bin')).toBe(true);
      expect(isValidBaseString('10201', 'bin')).toBe(false);
      expect(isValidBaseString('753', 'oct')).toBe(true);
      expect(isValidBaseString('789', 'oct')).toBe(false);
      expect(isValidBaseString('1234567890', 'dec')).toBe(true);
      expect(isValidBaseString('12A', 'dec')).toBe(false);
      expect(isValidBaseString('DeadBeef', 'hex')).toBe(true);
      expect(isValidBaseString('DeadG', 'hex')).toBe(false);
      expect(isValidBaseString('-', 'hex')).toBe(true);
      expect(isValidBaseString('', 'hex')).toBe(true);
    });
  });

  describe('UI Component Integration', () => {
    it('renders Pressure category and converts 1 bar to 100,000 Pa in UI', () => {
      localStorage.setItem('converter_cat', 'pressure');
      localStorage.setItem('converter_val1', '1');
      localStorage.setItem('converter_unit1', 'bar');
      localStorage.setItem('converter_targetUnits', JSON.stringify(['Pa']));

      render(<Converter />);

      const inputs = screen.getAllByRole('textbox') as HTMLInputElement[];
      expect(inputs[0].value).toBe('1');
      expect(inputs[1].value).toBe('100,000');
    });

    it('renders Energy category and converts 1 kWh to 3,600 kJ in UI', () => {
      localStorage.setItem('converter_cat', 'energy');
      localStorage.setItem('converter_val1', '1');
      localStorage.setItem('converter_unit1', 'kWh');
      localStorage.setItem('converter_targetUnits', JSON.stringify(['kJ']));

      render(<Converter />);

      const inputs = screen.getAllByRole('textbox') as HTMLInputElement[];
      expect(inputs[0].value).toBe('1');
      expect(inputs[1].value).toBe('3,600');
    });

    it('renders Angle category and converts 180 deg to pi rad in UI', () => {
      localStorage.setItem('converter_cat', 'angle');
      localStorage.setItem('converter_val1', '180');
      localStorage.setItem('converter_unit1', 'deg');
      localStorage.setItem('converter_targetUnits', JSON.stringify(['rad']));

      render(<Converter />);

      const inputs = screen.getAllByRole('textbox') as HTMLInputElement[];
      expect(inputs[0].value).toBe('180');
      expect(parseFloat(inputs[1].value)).toBeCloseTo(Math.PI, 4);
    });

    it('renders Number Base category and converts 255 dec to FF hex in UI', () => {
      localStorage.setItem('converter_cat', 'base');
      localStorage.setItem('converter_val1', '255');
      localStorage.setItem('converter_unit1', 'dec');
      localStorage.setItem('converter_targetUnits', JSON.stringify(['hex']));

      render(<Converter />);

      const inputs = screen.getAllByRole('textbox') as HTMLInputElement[];
      expect(inputs[0].value).toBe('255');
      expect(inputs[1].value).toBe('FF');
    });

    it('supports two-way target editing for standard physical units', () => {
      localStorage.setItem('converter_cat', 'pressure');
      localStorage.setItem('converter_val1', '1');
      localStorage.setItem('converter_unit1', 'bar');
      localStorage.setItem('converter_targetUnits', JSON.stringify(['Pa']));

      render(<Converter />);

      const inputs = screen.getAllByRole('textbox') as HTMLInputElement[];
      expect(inputs[0].value).toBe('1');
      expect(inputs[1].value).toBe('100,000');

      // Edit target Pa to 200000 -> source bar should reverse-convert to 2
      fireEvent.change(inputs[1], { target: { value: '200000' } });

      expect(inputs[0].value).toBe('2');
      expect(inputs[1].value).toBe('200000');

      // Blurring formats the target field with commas
      fireEvent.blur(inputs[1]);
      expect(inputs[1].value).toBe('200,000');
    });

    it('supports two-way target editing in Number Base mode', () => {
      localStorage.setItem('converter_cat', 'base');
      localStorage.setItem('converter_val1', '10');
      localStorage.setItem('converter_unit1', 'dec');
      localStorage.setItem('converter_targetUnits', JSON.stringify(['hex']));

      render(<Converter />);

      const inputs = screen.getAllByRole('textbox') as HTMLInputElement[];
      // Change hex target to FF -> dec source should become 255
      fireEvent.change(inputs[1], { target: { value: 'FF' } });

      expect(inputs[0].value).toBe('255');
      expect(inputs[1].value).toBe('FF');
    });

    it('supports 1-click Copy button with copied feedback and clipboard interaction', async () => {
      const writeTextMock = vi.fn().mockResolvedValue(undefined);
      Object.assign(navigator, {
        clipboard: {
          writeText: writeTextMock,
        },
      });

      localStorage.setItem('converter_cat', 'base');
      localStorage.setItem('converter_val1', '255');
      localStorage.setItem('converter_unit1', 'dec');
      localStorage.setItem('converter_targetUnits', JSON.stringify(['hex']));

      const { unmount } = render(<Converter />);

      const copyBtn = screen.getByTitle('Copy value');
      expect(copyBtn).toBeInTheDocument();

      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(writeTextMock).toHaveBeenCalledWith('FF');

      // Unmount cleanly without timeout leakage
      unmount();
    });

    it('shows quick amount chips in non-base mode and updates value on click', () => {
      localStorage.setItem('converter_cat', 'length');
      localStorage.setItem('converter_val1', '1');

      render(<Converter />);

      const chip10 = screen.getByRole('button', { name: '10' });
      const chip100 = screen.getByRole('button', { name: '100' });
      const chip1000 = screen.getByRole('button', { name: '1000' });

      expect(chip10).toBeInTheDocument();
      expect(chip100).toBeInTheDocument();
      expect(chip1000).toBeInTheDocument();

      fireEvent.click(chip100);

      const inputs = screen.getAllByRole('textbox') as HTMLInputElement[];
      expect(inputs[0].value).toBe('100');
    });

    it('hides quick amount chips in base mode', () => {
      localStorage.setItem('converter_cat', 'base');

      render(<Converter />);

      expect(screen.queryByRole('button', { name: '1000' })).not.toBeInTheDocument();
    });

    it('handles manual currency rate refresh and displays offline cache badge on failure', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockRejectedValue(new Error('Network error / offline'))
      );

      localStorage.setItem('converter_cat', 'currency');

      render(<Converter />);

      const refreshBtn = screen.getByTitle('Refresh rates');
      expect(refreshBtn).toBeInTheDocument();

      await act(async () => {
        fireEvent.click(refreshBtn);
      });

      expect(screen.getByText('Cached / Offline')).toBeInTheDocument();
    });

    it('allows pinning favorites and jumping back with 1 click', () => {
      localStorage.setItem('converter_cat', 'pressure');
      localStorage.setItem('converter_val1', '1');
      localStorage.setItem('converter_unit1', 'bar');
      localStorage.setItem('converter_targetUnits', JSON.stringify(['Pa']));

      render(<Converter />);

      const starBtn = screen.getByTitle('Pin favorite');
      expect(starBtn).toBeInTheDocument();

      // Pin favorite
      fireEvent.click(starBtn);

      const saved = localStorage.getItem('tesseradesk-converter-favs');
      expect(saved).not.toBeNull();
      expect(JSON.parse(saved!)).toEqual([{ cat: 'pressure', unit1: 'bar', targetUnit: 'Pa' }]);

      // Favorite chip is now visible
      const favChip = screen.getByRole('button', { name: 'bar → Pa' });
      expect(favChip).toBeInTheDocument();

      // Switch to length category
      const lengthBtn = screen.getByRole('button', { name: 'Length' });
      fireEvent.click(lengthBtn);

      expect(screen.getByText('Meters')).toBeInTheDocument();

      // Click favorite chip to jump back to pressure (bar -> Pa)
      fireEvent.click(favChip);

      expect(screen.getByText('Bar')).toBeInTheDocument();
      expect(screen.getByText('Pascals')).toBeInTheDocument();
    });
  });
});
