// @vitest-environment jsdom
import { render, screen, fireEvent, act } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import Converter, { formatConvertedValue } from '../src/components/dlc/Converter';
import PeriodicTable from '../src/components/dlc/PeriodicTable';
import Formulas from '../src/components/dlc/Formulas';
import Integrals from '../src/components/dlc/Integrals';
import Graphs from '../src/components/dlc/Graphs';
import { translations } from '../src/i18n/texts';

let mockLanguage: 'en' | 'ru' = 'en';

vi.mock('../src/contexts/SettingsContext', () => ({
  useSettings: () => ({ language: mockLanguage }),
}));

describe('Math & Science DLC Tools', () => {
  let setTransformSpy: ReturnType<typeof vi.fn>;
  let scaleSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mockLanguage = 'en';

    vi.spyOn(console, 'warn').mockImplementation(() => {});

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({}),
      })
    );

    setTransformSpy = vi.fn();
    scaleSpy = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      (() =>
        ({
          fillStyle: '',
          strokeStyle: '',
          lineWidth: 1,
          font: '',
          fillRect: vi.fn(),
          beginPath: vi.fn(),
          moveTo: vi.fn(),
          lineTo: vi.fn(),
          stroke: vi.fn(),
          fillText: vi.fn(),
          setTransform: setTransformSpy,
          scale: scaleSpy,
        }) as unknown as CanvasRenderingContext2D) as typeof HTMLCanvasElement.prototype.getContext
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe('Converter', () => {
    it('formats very small, very large, zero, and non-finite values cleanly', () => {
      expect(formatConvertedValue(0)).toBe('0');
      expect(formatConvertedValue(-0)).toBe('0');
      expect(formatConvertedValue(Number.NaN)).toBe('0');
      expect(formatConvertedValue(Number.POSITIVE_INFINITY)).toBe('0');
      expect(formatConvertedValue(1 / 9460730472580800)).toBe('1.057e-16');
      expect(formatConvertedValue(1e12)).toBe('1000000000000');
      expect(formatConvertedValue(12.3456789)).toBe('12.345679');
    });

    it('falls back cleanly when localStorage contains corrupted category or target units', () => {
      localStorage.setItem('converter_cat', 'not_a_real_category');
      localStorage.setItem('converter_unit1', 'invalid_unit');
      localStorage.setItem('converter_targetUnits', '{broken-json');

      const { unmount } = render(<Converter />);
      expect(screen.getByText('Meters')).toBeInTheDocument();
      expect(screen.getByText('Kilometers')).toBeInTheDocument();
      expect(screen.getByDisplayValue('0.001')).toBeInTheDocument();
      unmount();

      localStorage.setItem('converter_cat', 'length');
      localStorage.setItem('converter_targetUnits', '[]');
      const { unmount: unmountEmpty } = render(<Converter />);
      expect(screen.getByText('Kilometers')).toBeInTheDocument();
      unmountEmpty();

      localStorage.setItem('converter_targetUnits', JSON.stringify(['m', 'km', 'cm', 'mm', 'in', 'ft']));
      render(<Converter />);
      expect(screen.getByText('Kilometers')).toBeInTheDocument();
    });

    it('converts 1 m to ly in scientific notation instead of rounding to 0', () => {
      localStorage.setItem('converter_cat', 'length');
      localStorage.setItem('converter_val1', '1');
      localStorage.setItem('converter_unit1', 'm');
      localStorage.setItem('converter_targetUnits', JSON.stringify(['ly']));

      render(<Converter />);

      expect(screen.getByText('Light Years')).toBeInTheDocument();
      const inputs = screen.getAllByRole('textbox') as HTMLInputElement[];
      expect(inputs[1].value).not.toBe('0');
      expect(inputs[1].value).toBe('1.057e-16');
    });
  });

  describe('PeriodicTable', () => {
    it('renders correct Russian spelling "Неметалл" and closes element modal on Escape', () => {
      mockLanguage = 'ru';
      render(<PeriodicTable />);

      expect(screen.getByText('Неметалл')).toBeInTheDocument();
      expect(screen.queryByText('Неметтал')).not.toBeInTheDocument();

      fireEvent.click(screen.getByText('He'));
      const dialog = screen.getByRole('dialog');
      expect(dialog).toBeInTheDocument();
      expect(screen.getByText('Закрыть (Esc)')).toBeInTheDocument();

      fireEvent.keyDown(window, { key: 'Escape' });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('filters elements by search and legend category, and navigates between elements in modal', () => {
      mockLanguage = 'en';
      render(<PeriodicTable />);

      // Search for Gold (Au)
      const searchInput = screen.getByPlaceholderText(translations.en.ptSearchPlaceholder);
      fireEvent.change(searchInput, { target: { value: 'Au' } });
      expect(screen.getByText('Au').closest('button')).toHaveStyle({ opacity: '1' });
      expect(screen.getByText('H').closest('button')).toHaveStyle({ opacity: '0.2' });

      fireEvent.change(searchInput, { target: { value: '' } });

      // Legend category filter
      fireEvent.click(screen.getByRole('button', { name: translations.en.ptCatNobleGas }));
      expect(screen.getByText('He').closest('button')).toHaveStyle({ opacity: '1' });
      expect(screen.getByText('H').closest('button')).toHaveStyle({ opacity: '0.2' });
      fireEvent.click(screen.getByRole('button', { name: translations.en.ptResetFilter }));
      expect(screen.getByText('H').closest('button')).toHaveStyle({ opacity: '1' });

      // Open Hydrogen modal and navigate to Helium via Next button + check K (°C)
      fireEvent.click(screen.getByText('H'));
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getAllByText(/\(.*°C\)/).length).toBeGreaterThanOrEqual(2);
      fireEvent.click(screen.getByRole('button', { name: translations.en.ptNextElement }));
      expect(screen.getByText('Helium')).toBeInTheDocument();
    }, 20000);

    it('expands element preview card on sustained hover and hides on mouseLeave', () => {
      vi.useFakeTimers();
      try {
        mockLanguage = 'en';
        render(<PeriodicTable />);

        const ironBtn = screen.getByText('Fe').closest('button')!;
        fireEvent.mouseEnter(ironBtn);
        expect(screen.queryByTestId('element-hover-card')).not.toBeInTheDocument();

        act(() => {
          vi.advanceTimersByTime(450);
        });

        const hoverCard = screen.getByTestId('element-hover-card');
        expect(hoverCard).toBeInTheDocument();
        expect(hoverCard).toHaveTextContent('Iron');

        fireEvent.mouseLeave(ironBtn);
        expect(screen.queryByTestId('element-hover-card')).not.toBeInTheDocument();
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('Formulas', () => {
    it('clears pending copy feedback timer on unmount without errors', () => {
      vi.useFakeTimers();
      try {
        Object.assign(navigator, {
          clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
        });
        const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout');

        const { unmount } = render(<Formulas />);
        const copyButtons = screen.getAllByTitle('Copy');
        fireEvent.click(copyButtons[0]);
        fireEvent.click(copyButtons[1]);
        expect(clearTimeoutSpy).toHaveBeenCalled();

        unmount();
        vi.runAllTimers();
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('Integrals', () => {
    it('shows bounds error in definite mode when bounds are empty and does not fall back to indefinite integral', () => {
      render(<Integrals />);

      const exprInput = screen.getByPlaceholderText('Example: 2*x^2 + sin(x)');
      fireEvent.change(exprInput, { target: { value: 'x^2' } });

      const definiteCheckbox = screen.getByRole('checkbox');
      fireEvent.click(definiteCheckbox);

      fireEvent.click(screen.getByTitle('Integrate'));

      expect(
        screen.getByText('Enter valid lower and upper bounds for a definite integral')
      ).toBeInTheDocument();
      expect(screen.queryByText('Integration Result:')).not.toBeInTheDocument();
    });

    it('computes definite integral when bounds include 0 and rejects non-numeric bounds', () => {
      render(<Integrals />);

      fireEvent.change(screen.getByPlaceholderText('Example: 2*x^2 + sin(x)'), {
        target: { value: 'x' },
      });
      fireEvent.click(screen.getByRole('checkbox'));

      const lowerInput = screen.getByPlaceholderText('a');
      const upperInput = screen.getByPlaceholderText('b');
      fireEvent.change(lowerInput, { target: { value: '0' } });
      fireEvent.change(upperInput, { target: { value: '2' } });
      fireEvent.click(screen.getByTitle('Integrate'));

      expect(screen.getByText('Integration Result:')).toBeInTheDocument();

      fireEvent.change(upperInput, { target: { value: 'abc' } });
      fireEvent.click(screen.getByTitle('Integrate'));
      expect(
        screen.getByText('Enter valid lower and upper bounds for a definite integral')
      ).toBeInTheDocument();
    });

    it('shows error when expression exceeds 200 characters', () => {
      render(<Integrals />);

      const exprInput = screen.getByPlaceholderText('Example: 2*x^2 + sin(x)');
      fireEvent.change(exprInput, { target: { value: 'x+'.repeat(105) + '1' } });
      fireEvent.click(screen.getByTitle('Integrate'));

      expect(screen.getByText('Expression is too long (max 200 characters)')).toBeInTheDocument();
    });
  });

  describe('Graphs', () => {
    it('falls back to default equation when localStorage data is corrupted and uses setTransform for DPI', () => {
      const corruptedPayloads = [
        '{broken json',
        'null',
        '[]',
        JSON.stringify({ id: '1', expr: 'x', color: '#fff' }),
        JSON.stringify([{ id: '1', expr: 123, color: '#fff' }]),
        JSON.stringify([{ id: '', expr: 'x', color: '#fff' }]),
      ];

      for (const payload of corruptedPayloads) {
        localStorage.setItem('tesseradesk-graphs', payload);
        const { unmount } = render(<Graphs />);
        expect(screen.getByDisplayValue('x^2 - 4')).toBeInTheDocument();
        unmount();
      }

      expect(setTransformSpy).toHaveBeenCalled();
      expect(scaleSpy).not.toHaveBeenCalled();
    });

    it('rejects expressions longer than 200 characters with localized error', () => {
      render(<Graphs />);
      const input = screen.getByDisplayValue('x^2 - 4');
      fireEvent.change(input, { target: { value: 'x+'.repeat(105) + '1' } });

      expect(screen.getByText('Expression is too long (max 200 characters)')).toBeInTheDocument();
    });
  });
});
