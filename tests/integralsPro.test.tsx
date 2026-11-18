// @vitest-environment jsdom
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import Integrals, {
  isNonElementaryResult,
  simpsonIntegrate,
  preprocessExpr,
} from '../src/components/dlc/Integrals';

let mockLanguage: 'en' | 'ru' = 'en';

vi.mock('../src/contexts/SettingsContext', () => ({
  useSettings: () => ({ language: mockLanguage }),
}));

describe('Integrals Pro & Non-Elementary Integration', () => {
  let clipboardText = '';

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mockLanguage = 'en';
    clipboardText = '';

    vi.spyOn(console, 'warn').mockImplementation(() => {});

    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockImplementation((text: string) => {
          clipboardText = text;
          return Promise.resolve();
        }),
      },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Pure Helpers', () => {
    it('isNonElementaryResult correctly detects unevaluated integrals and special functions', () => {
      // Unevaluated integration calls
      expect(isNonElementaryResult('integrate(e^(x^2), x)')).toBe(true);
      expect(isNonElementaryResult('24*integrate(log(x)^(-5), x) + x')).toBe(true);
      expect(isNonElementaryResult('defint(sin(x)/x, 0, 1, x)')).toBe(true);

      // Special non-elementary functions
      expect(isNonElementaryResult('0.5*erf(i*x)*i^(-1)*sqrt(pi)')).toBe(true);
      expect(isNonElementaryResult('Si(x)')).toBe(true);
      expect(isNonElementaryResult('Ci(x)')).toBe(true);
      expect(isNonElementaryResult('Ei(x)')).toBe(true);
      expect(isNonElementaryResult('li(x)')).toBe(true);
      expect(isNonElementaryResult('FresnelS(x)')).toBe(true);
      expect(isNonElementaryResult('FresnelC(x)')).toBe(true);
      expect(isNonElementaryResult('erfi(x)')).toBe(true);
      expect(isNonElementaryResult('erfc(x)')).toBe(true);

      // Elementary results should return false
      expect(isNonElementaryResult('x^3/3 + C')).toBe(false);
      expect(isNonElementaryResult('sin(x) + cos(x)')).toBe(false);
      expect(isNonElementaryResult('log(x)*x - x')).toBe(false);
      expect(isNonElementaryResult('2')).toBe(false);
      expect(isNonElementaryResult('0.333333333333333333')).toBe(false);
      expect(isNonElementaryResult('')).toBe(false);
    });

    it('preprocessExpr normalizes e^x^2, ln, roots, and constants cleanly', () => {
      expect(preprocessExpr('e^x^2')).toBe('e^(x^2)');
      expect(preprocessExpr('e^-x^2')).toBe('e^(-(x^2))');
      expect(preprocessExpr('ln(x)')).toBe('log(x)');
      expect(preprocessExpr('1/ln(x)')).toBe('1/log(x)');
      expect(preprocessExpr('√16 + √x')).toBe('sqrt(16) + sqrt(x)');
      expect(preprocessExpr('2*π')).toBe('2*pi');
      expect(preprocessExpr('e^(x^2)')).toBe('e^(x^2)');
    });

    it('simpsonIntegrate evaluates definite integrals numerically with composite Simpsons rule', () => {
      // Standard Gaussian integral e^(x^2) on [0, 1] ≈ 1.4626517...
      const resExp = simpsonIntegrate('e^(x^2)', 'x', 0, 1);
      expect(resExp).not.toBeNull();
      expect(resExp!).toBeCloseTo(1.46265, 4);

      // Handles non-normalized e^x^2 internally
      const resExpRaw = simpsonIntegrate('e^x^2', 'x', 0, 1);
      expect(resExpRaw).not.toBeNull();
      expect(resExpRaw!).toBeCloseTo(1.46265, 4);

      // Handles a > b by negating
      const resNeg = simpsonIntegrate('e^(x^2)', 'x', 1, 0);
      expect(resNeg).not.toBeNull();
      expect(resNeg!).toBeCloseTo(-1.46265, 4);

      // Identical bounds return 0
      expect(simpsonIntegrate('e^(x^2)', 'x', 1, 1)).toBe(0);

      // sin(x)/x on [0, 1] ≈ 0.94608
      const resSinc = simpsonIntegrate('sin(x)/x', 'x', 0, 1);
      expect(resSinc).not.toBeNull();
      expect(resSinc!).toBeCloseTo(0.94608, 4);

      // Standard polynomial x^2 on [0, 3] = 9
      const resPoly = simpsonIntegrate('x^2', 'x', 0, 3);
      expect(resPoly).not.toBeNull();
      expect(resPoly!).toBeCloseTo(9, 6);

      // Non-numeric or invalid syntax returns null
      expect(simpsonIntegrate('x+++', 'x', 0, 1)).toBeNull();
      expect(simpsonIntegrate('x', 'x', Number.NaN, 1)).toBeNull();
    });
  });

  describe('UI Component Integration', () => {
    it('shows non-elementary notice for e^(x^2) and sin(x)/x in indefinite mode without pretending it is solved', () => {
      render(<Integrals />);

      const input = screen.getByPlaceholderText('Example: 2*x^2 + sin(x)');
      const integrateBtn = screen.getByTitle('Integrate');

      // Test e^(x^2)
      fireEvent.change(input, { target: { value: 'e^(x^2)' } });
      fireEvent.click(integrateBtn);

      expect(screen.getByText('Cannot be expressed in elementary functions')).toBeInTheDocument();
      expect(
        screen.getByText('Tip: Switch to Definite Integral to compute a numerical value on [a, b].')
      ).toBeInTheDocument();
      expect(screen.queryByTestId('integral-result-tex')).not.toBeInTheDocument();
      expect(screen.queryByText(/integrate\(e\^\(x\^2\)/i)).not.toBeInTheDocument();

      // Test sin(x)/x
      fireEvent.change(input, { target: { value: 'sin(x)/x' } });
      fireEvent.click(integrateBtn);

      expect(screen.getByText('Cannot be expressed in elementary functions')).toBeInTheDocument();
      expect(screen.queryByTestId('integral-result-tex')).not.toBeInTheDocument();
      expect(screen.queryByText(/Si\(x\)/i)).not.toBeInTheDocument();
    });

    it('normalizes e^x^2 and detects non-elementary in indefinite mode', () => {
      render(<Integrals />);

      const input = screen.getByPlaceholderText('Example: 2*x^2 + sin(x)');
      fireEvent.change(input, { target: { value: 'e^x^2' } });
      fireEvent.click(screen.getByTitle('Integrate'));

      expect(screen.getByText('Cannot be expressed in elementary functions')).toBeInTheDocument();
    });

    it('computes definite integral of e^(x^2) from 0 to 1 via numerical fallback with numerical note', () => {
      render(<Integrals />);

      const definiteCheckbox = screen.getByRole('checkbox');
      fireEvent.click(definiteCheckbox);

      const input = screen.getByPlaceholderText('Example: 2*x^2 + sin(x)');
      fireEvent.change(input, { target: { value: 'e^(x^2)' } });

      const lowerInput = screen.getByPlaceholderText('a');
      const upperInput = screen.getByPlaceholderText('b');
      fireEvent.change(lowerInput, { target: { value: '0' } });
      fireEvent.change(upperInput, { target: { value: '1' } });

      fireEvent.click(screen.getByTitle('Integrate'));

      expect(screen.getByText('Integration Result:')).toBeInTheDocument();
      const resContainer = screen.getByTestId('integral-result-tex');
      expect(resContainer.textContent).toContain('1.46265');
      expect(
        screen.getByText('Computed numerically (no elementary antiderivative)')
      ).toBeInTheDocument();
    });

    it('computes 2nd Derivative cleanly using diff(diff(expr, v), v)', () => {
      render(<Integrals />);

      const input = screen.getByPlaceholderText('Example: 2*x^2 + sin(x)');
      fireEvent.change(input, { target: { value: 'x^4' } });

      const secondDerivBtn = screen.getByRole('button', { name: /2nd Derivative/i });
      fireEvent.click(secondDerivBtn);

      expect(screen.getByText('Second Derivative Result:')).toBeInTheDocument();
      const resContainer = screen.getByTestId('integral-result-tex');
      expect(resContainer.textContent).toMatch(/12.*x.*2/);
    });

    it('computes Simplify cleanly using nerdamer simplify', () => {
      render(<Integrals />);

      const input = screen.getByPlaceholderText('Example: 2*x^2 + sin(x)');
      fireEvent.change(input, { target: { value: '(x^2 - 1)/(x - 1)' } });

      const simplifyBtn = screen.getByRole('button', { name: /Simplify/i });
      fireEvent.click(simplifyBtn);

      expect(screen.getByText('Simplified Expression:')).toBeInTheDocument();
      const resContainer = screen.getByTestId('integral-result-tex');
      expect(resContainer.textContent).toMatch(/x\s*\+\s*1|1\s*\+\s*x/);
    });

    it('copies LaTeX representation when Copy LaTeX button is clicked', async () => {
      render(<Integrals />);

      const input = screen.getByPlaceholderText('Example: 2*x^2 + sin(x)');
      fireEvent.change(input, { target: { value: 'x^2' } });

      const secondDerivBtn = screen.getByRole('button', { name: /2nd Derivative/i });
      fireEvent.click(secondDerivBtn);

      const copyLatexBtn = screen.getByRole('button', { name: /Copy LaTeX/i });
      fireEvent.click(copyLatexBtn);

      await waitFor(() => {
        expect(navigator.clipboard.writeText).toHaveBeenCalled();
        expect(clipboardText).toBe('2');
      });
    });

    it('tracks history in localStorage, loads expression on click, and clears history', () => {
      render(<Integrals />);

      const input = screen.getByPlaceholderText('Example: 2*x^2 + sin(x)') as HTMLInputElement;

      fireEvent.change(input, { target: { value: 'x^3 + 2' } });
      fireEvent.click(screen.getByTitle('Integrate'));

      expect(screen.getByText('History')).toBeInTheDocument();
      expect(screen.getByTitle('x^3 + 2')).toBeInTheDocument();

      // Clear input
      fireEvent.change(input, { target: { value: '' } });
      expect(input.value).toBe('');

      // Click history chip to reload into input
      fireEvent.click(screen.getByTitle('x^3 + 2'));
      expect(input.value).toBe('x^3 + 2');

      // Click clear history
      const clearBtn = screen.getByTitle('Clear');
      fireEvent.click(clearBtn);

      expect(screen.queryByTitle('x^3 + 2')).not.toBeInTheDocument();
      expect(localStorage.getItem('tesseradesk-integrals-history')).toBeNull();
    });
  });
});
