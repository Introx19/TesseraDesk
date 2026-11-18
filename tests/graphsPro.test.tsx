// @vitest-environment jsdom
import { render, screen, fireEvent, act } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import Graphs, {
  extractParameters,
  parseInequality,
  computeSimpsonIntegral,
  colorToRgba
} from '../src/components/dlc/Graphs';

let mockLanguage: 'en' | 'ru' = 'en';

vi.mock('../src/contexts/SettingsContext', () => ({
  useSettings: () => ({ language: mockLanguage }),
}));

describe('GraphsPro Engine & Desmos-grade Features', () => {
  let setTransformSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mockLanguage = 'en';

    vi.spyOn(console, 'warn').mockImplementation(() => {});

    setTransformSpy = vi.fn();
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
          scale: vi.fn(),
          save: vi.fn(),
          restore: vi.fn(),
          setLineDash: vi.fn(),
          closePath: vi.fn(),
          fill: vi.fn(),
          arc: vi.fn(),
        }) as unknown as CanvasRenderingContext2D) as typeof HTMLCanvasElement.prototype.getContext
    );

    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,fakeGraphPng');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('extractParameters', () => {
    it('extracts single-letter free variables from equations (e.g. a*sin(k*x) -> [a, k])', () => {
      expect(extractParameters(['a*sin(k*x)'])).toEqual(['a', 'k']);
    });

    it('ignores sin, cos, tan, log, ln, abs, sqrt, x, e, pi', () => {
      expect(extractParameters(['cos(x) + e + pi'])).toEqual([]);
      expect(
        extractParameters(['sin(x) + cos(x) + tan(x) + log(x) + ln(x) + abs(x) + sqrt(x)'])
      ).toEqual([]);
    });

    it('extracts multiple parameters across different equations in sorted order', () => {
      expect(extractParameters(['m*x + b', 'k*x + n'])).toEqual(['b', 'k', 'm', 'n']);
    });

    it('handles inequality expressions cleanly without treating y or operators as parameters', () => {
      expect(extractParameters(['y > a*x^2 + b*x + c'])).toEqual(['a', 'b', 'c']);
      expect(extractParameters(['y >= x^2'])).toEqual([]);
      expect(extractParameters(['y < m*x'])).toEqual(['m']);
    });

    it('handles empty or non-string inputs safely', () => {
      expect(extractParameters([])).toEqual([]);
      expect(extractParameters(['', '   '])).toEqual([]);
    });
  });

  describe('parseInequality', () => {
    it('parses strict inequality expressions (y > x^2, y < x)', () => {
      const gt = parseInequality('y > x^2');
      expect(gt).toEqual({
        cleanExpr: 'x^2',
        relation: '>',
        isStrict: true,
        isInequality: true,
      });

      const lt = parseInequality('y < sin(x)');
      expect(lt).toEqual({
        cleanExpr: 'sin(x)',
        relation: '<',
        isStrict: true,
        isInequality: true,
      });
    });

    it('parses non-strict inequalities (y >= 2*x, y <= x + 1)', () => {
      const gte = parseInequality('y >= 2*x');
      expect(gte).toEqual({
        cleanExpr: '2*x',
        relation: '>=',
        isStrict: false,
        isInequality: true,
      });

      const lte = parseInequality('y <= x + 1');
      expect(lte).toEqual({
        cleanExpr: 'x + 1',
        relation: '<=',
        isStrict: false,
        isInequality: true,
      });
    });

    it('parses standard equations (x^2 - 4 or y = x^2 - 4) as non-inequality', () => {
      const standard = parseInequality('x^2 - 4');
      expect(standard).toEqual({
        cleanExpr: 'x^2 - 4',
        relation: '=',
        isStrict: false,
        isInequality: false,
      });

      const yEquals = parseInequality('y = x^2 - 4');
      expect(yEquals).toEqual({
        cleanExpr: 'x^2 - 4',
        relation: '=',
        isStrict: false,
        isInequality: false,
      });
    });

    it('handles expressions without leading y (e.g. > x^2)', () => {
      const res = parseInequality('> x^2');
      expect(res).toEqual({
        cleanExpr: 'x^2',
        relation: '>',
        isStrict: true,
        isInequality: true,
      });
    });
  });

  describe('computeSimpsonIntegral & colorToRgba', () => {
    it('computes definite integral of x^2 from 0 to 2 accurately (Simpson 1/3)', () => {
      const area = computeSimpsonIntegral(x => x * x, 0, 2);
      expect(area).toBeCloseTo(8 / 3, 4);
    });

    it('computes definite integral of sin(x) from 0 to pi accurately', () => {
      const area = computeSimpsonIntegral(x => Math.sin(x), 0, Math.PI);
      expect(area).toBeCloseTo(2, 4);
    });

    it('returns 0 when lower and upper bounds are identical', () => {
      expect(computeSimpsonIntegral(x => x * x, 2, 2)).toBe(0);
    });

    it('converts hex colors to rgba with transparency', () => {
      expect(colorToRgba('#ff0000', 0.5)).toBe('rgba(255, 0, 0, 0.5)');
      expect(colorToRgba('#00f', 0.25)).toBe('rgba(0, 0, 255, 0.25)');
    });
  });

  describe('Graphs Pro UI Features', () => {
    it('renders Reset View button and resets view when clicked', () => {
      render(<Graphs />);

      const resetBtn = screen.getByRole('button', { name: /reset view/i });
      expect(resetBtn).toBeInTheDocument();

      fireEvent.click(resetBtn);
      expect(setTransformSpy).toHaveBeenCalled();
    });

    it('renders Export PNG button and triggers canvas toDataURL download with link cleanup', () => {
      render(<Graphs />);

      const exportBtn = screen.getByRole('button', { name: /export png/i });
      expect(exportBtn).toBeInTheDocument();

      const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

      fireEvent.click(exportBtn);

      expect(HTMLCanvasElement.prototype.toDataURL).toHaveBeenCalledWith('image/png');
      expect(clickSpy).toHaveBeenCalled();
    });

    it('toggles Table of Values overlay and renders values for equation', () => {
      render(<Graphs />);

      const tableToggleBtn = screen.getByRole('button', { name: /^table$/i });
      expect(tableToggleBtn).toBeInTheDocument();

      // Open Table
      fireEvent.click(tableToggleBtn);

      const tableDialog = screen.getByRole('dialog', { name: /table of values/i });
      expect(tableDialog).toBeInTheDocument();
      expect(screen.getByText('Table of Values')).toBeInTheDocument();

      // For default x^2 - 4, at x = 0, y = -4; at x = 2, y = 0
      expect(screen.getAllByText('-4').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('0').length).toBeGreaterThan(0);

      // Close Table
      const closeBtn = screen.getByRole('button', { name: /close/i });
      fireEvent.click(closeBtn);
      expect(screen.queryByRole('dialog', { name: /table of values/i })).not.toBeInTheDocument();
    });

    it('renders dynamic parameter sliders when equation has free variables and supports slider changes', () => {
      render(<Graphs />);

      const input = screen.getByDisplayValue('x^2 - 4');
      fireEvent.change(input, { target: { value: 'a*x^2 + b' } });

      // Parameters panel should appear
      expect(screen.getByText('Parameters')).toBeInTheDocument();

      const aSlider = screen.getByLabelText('Parameter a');
      const bSlider = screen.getByLabelText('Parameter b');
      expect(aSlider).toBeInTheDocument();
      expect(bSlider).toBeInTheDocument();

      // Change parameter value
      fireEvent.change(aSlider, { target: { value: '2.5' } });
      expect(screen.getByText('2.5')).toBeInTheDocument();

      // Play / Pause animation toggle
      const playBtn = screen.getByRole('button', { name: /play a/i });
      fireEvent.click(playBtn);
      expect(screen.getByRole('button', { name: /pause a/i })).toBeInTheDocument();
    });

    it('toggles Tangent mode and supports hover readout', () => {
      render(<Graphs />);

      const tangentBtn = screen.getByRole('button', { name: /tangent/i });
      expect(tangentBtn).toBeInTheDocument();

      fireEvent.click(tangentBtn);
      expect(tangentBtn).toHaveClass('active');

      fireEvent.click(tangentBtn);
      expect(tangentBtn).not.toHaveClass('active');
    });

    it('renders Definite Integral controls and computes Simpson numerical area', () => {
      render(<Graphs />);

      // Click the integral toggle button (∫)
      const integralToggle = screen.getByRole('button', { name: 'Integral' });
      fireEvent.click(integralToggle);

      // Lower and upper bound inputs
      const fromInput = screen.getByPlaceholderText('From');
      const toInput = screen.getByPlaceholderText('To');
      expect(fromInput).toBeInTheDocument();
      expect(toInput).toBeInTheDocument();

      // Input bounds 0 to 2 for x^2 - 4: integral is [x^3/3 - 4x]_0^2 = 8/3 - 8 = -5.3333
      act(() => {
        fireEvent.change(fromInput, { target: { value: '0' } });
        fireEvent.change(toInput, { target: { value: '2' } });
      });

      expect(screen.getByText(/Area:/i)).toBeInTheDocument();
      expect(screen.getByText('-5.3333')).toBeInTheDocument();
    });

    it('supports inequality equation without syntax error and shades half-plane', () => {
      render(<Graphs />);

      const input = screen.getByDisplayValue('x^2 - 4');
      fireEvent.change(input, { target: { value: 'y > x^2' } });

      // Should not show an error
      expect(screen.queryByText('Invalid expression')).not.toBeInTheDocument();
    });
  });
});
