// @vitest-environment jsdom
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import Formulas, {
  formulaToLatex,
  renderFormulaHtml,
  getFormulaId,
  STORAGE_FAVS_KEY,
  STORAGE_CUSTOM_KEY,
  type FormulaItem,
} from '../src/components/dlc/Formulas';
import { translations } from '../src/i18n/texts';
import katex from 'katex';
import formulasData from '../src/components/dlc/formulas.json';

let mockLanguage: 'en' | 'ru' = 'en';
let mockIsSm = false;

vi.mock('../src/contexts/SettingsContext', () => ({
  useSettings: () => ({ language: mockLanguage }),
}));

vi.mock('../src/hooks/useWindowSize', () => ({
  useWindowSize: () => ({ isSm: mockIsSm }),
}));

describe('Formulas Pro Component & Helpers', () => {
  let clipboardText = '';

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mockLanguage = 'en';
    mockIsSm = false;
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

  describe('formulaToLatex pure helper', () => {
    it('handles empty, null or undefined input cleanly', () => {
      expect(formulaToLatex('')).toBe('');
      expect(formulaToLatex('   ')).toBe('');
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      expect(formulaToLatex(null as any)).toBe('');
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      expect(formulaToLatex(undefined as any)).toBe('');
    });

    it('converts common formula patterns cleanly to LaTeX', () => {
      // Powers and superscripts
      expect(formulaToLatex('E = m * c^2')).toBe('E = m \\cdot c^{2}');
      expect(formulaToLatex('ax² + bx + c = 0')).toBe('ax^{2} + bx + c = 0');
      expect(formulaToLatex('aᵐ · aⁿ = aᵐ⁺ⁿ')).toBe('a^{m} \\cdot a^{n} = a^{m+n}');

      // Square roots
      expect(formulaToLatex('sqrt(x) + √(y)')).toBe('\\sqrt{x} + \\sqrt{y}');
      expect(formulaToLatex('S = √(p(p-a)(p-b)(p-c))')).toBe('S = \\sqrt{p(p-a)(p-b)(p-c)}');
      expect(formulaToLatex('x = (-b ± √D) / 2a')).toContain('\\sqrt{D}');

      // Greek letters (names and symbols)
      expect(formulaToLatex('pi * r^2')).toBe('\\pi \\cdot r^{2}');
      expect(formulaToLatex('2 * pi * f')).toBe('2 \\cdot \\pi \\cdot f');
      expect(formulaToLatex('alpha + beta + gamma = 180')).toBe('\\alpha + \\beta + \\gamma = 180');
      expect(formulaToLatex('sin²α + cos²α = 1')).toBe('sin^{2}\\alpha + cos^{2}\\alpha = 1');
      expect(formulaToLatex('omega = 2*pi*f')).toBe('\\omega = 2 \\cdot \\pi \\cdot f');

      // Multiplication: * and · -> \cdot
      expect(formulaToLatex('F = m * a')).toBe('F = m \\cdot a');
      expect(formulaToLatex('F = m · a')).toBe('F = m \\cdot a');

      // Fractions where safe
      expect(formulaToLatex('1/2 * a * h')).toBe('\\frac{1}{2} \\cdot a \\cdot h');
      expect(formulaToLatex('(a + b) / (c + d)')).toBe('\\frac{a + b}{c + d}');
      expect(formulaToLatex('I = U / R')).toBe('I = \\frac{U}{R}');
      expect(formulaToLatex('T = 2π√(L/g)')).toBe('T = 2\\pi \\sqrt{\\frac{L}{g}}');

      // Escapes percent sign
      expect(formulaToLatex('100%')).toContain('\\%');
    });

    it('renders LaTeX with KaTeX without throwing', () => {
      const sample = 'S = 1/2 · a · h';
      const latex = formulaToLatex(sample);
      const html = renderFormulaHtml(sample);
      expect(latex).toBe('S = \\frac{1}{2} \\cdot a \\cdot h');
      expect(html).toContain('katex');
      expect(html).toContain('class="katex');
    });

    it('renderFormulaHtml provides graceful fallback on invalid input', () => {
      expect(renderFormulaHtml('')).toBe('');
      const result = renderFormulaHtml('some random text $ % &');
      expect(typeof result).toBe('string');
      expect(result.length).toBeGreaterThan(0);
    });

    it('getFormulaId returns custom id when present or name when absent', () => {
      const customItem: FormulaItem = { id: 'custom-42', name: 'My Rule', formula: 'x=1', description: 'desc' };
      expect(getFormulaId(customItem)).toBe('custom-42');

      const builtInItem: FormulaItem = { name: 'Pythagoras', formula: 'a^2+b^2=c^2', description: 'desc' };
      expect(getFormulaId(builtInItem)).toBe('Pythagoras');
    });

    it('renderFormulaHtml prefers explicit latex when provided', () => {
      const html = renderFormulaHtml('fallback', '\\int_a^b f(x)\\,dx = F(b) - F(a)');
      expect(html).toContain('katex');
      expect(html).not.toContain('fallback');
    });

    it('validates all ru and en formulas.json entries have matching IDs and valid KaTeX', () => {
      const ru = formulasData.ru as Array<{ category: string; items: FormulaItem[] }>;
      const en = formulasData.en as Array<{ category: string; items: FormulaItem[] }>;
      expect(ru.length).toBe(en.length);
      expect(ru.length).toBeGreaterThanOrEqual(16);

      const seenRu = new Set<string>();
      const seenEn = new Set<string>();

      ru.forEach((ruCat, catIdx) => {
        const enCat = en[catIdx];
        expect(ruCat.items.length).toBe(enCat.items.length);
        ruCat.items.forEach((ruItem, itemIdx) => {
          const enItem = enCat.items[itemIdx];
          expect(ruItem.id).toBeTruthy();
          expect(enItem.id).toBe(ruItem.id);
          expect(seenRu.has(ruItem.id!)).toBe(false);
          expect(seenEn.has(enItem.id!)).toBe(false);
          seenRu.add(ruItem.id!);
          seenEn.add(enItem.id!);

          const ruLatex = ruItem.latex?.trim() || formulaToLatex(ruItem.formula);
          const enLatex = enItem.latex?.trim() || formulaToLatex(enItem.formula);
          expect(() => katex.renderToString(ruLatex, { throwOnError: true })).not.toThrow();
          expect(() => katex.renderToString(enLatex, { throwOnError: true })).not.toThrow();
        });
      });
    });
  });

  describe('Formulas UI and Features', () => {
    it('renders panel header, search input, and KaTeX rendered formulas', () => {
      render(<Formulas />);

      expect(screen.getByText(translations.en.formulas)).toBeInTheDocument();
      expect(screen.getByPlaceholderText(translations.en.formulasSearch)).toBeInTheDocument();

      // Formula cards should be rendered
      const cards = document.querySelectorAll('.formula-card');
      expect(cards.length).toBeGreaterThan(0);

      // KaTeX elements should be present inside .selectable
      const selectable = document.querySelectorAll('.selectable');
      expect(selectable.length).toBeGreaterThan(0);
      expect(document.querySelector('.katex')).toBeInTheDocument();
    }, 20000);

    it('filters formulas via search input and shows empty message when not found', () => {
      render(<Formulas />);

      const searchInput = screen.getByPlaceholderText(translations.en.formulasSearch);

      // Search for Quadratic
      fireEvent.change(searchInput, { target: { value: 'Quadratic' } });
      expect(screen.getAllByText(/Quadratic/i).length).toBeGreaterThan(0);

      // Search for non-existent formula
      fireEvent.change(searchInput, { target: { value: 'zzzz_non_existent_formula_xyz' } });
      expect(screen.getByText(translations.en.formulasNoResults)).toBeInTheDocument();
    }, 20000);

    it('supports expandable category drawer (All, Favorites, Custom, built-in) and closes on outside click', () => {
      render(<Formulas />);

      // Drawer is collapsed initially
      expect(screen.queryByTestId('category-drawer-panel')).not.toBeInTheDocument();

      // Open drawer
      fireEvent.click(screen.getByTestId('category-drawer-toggle'));
      expect(screen.getByTestId('category-drawer-panel')).toBeInTheDocument();

      // Click Favorites chip when no favorites exist (drawer closes on selection)
      fireEvent.click(screen.getByTestId('category-chip-favorites'));
      expect(screen.queryByTestId('category-drawer-panel')).not.toBeInTheDocument();
      expect(screen.getByText(translations.en.formulasNoResults)).toBeInTheDocument();

      // Reopen drawer and select Custom chip
      fireEvent.click(screen.getByTestId('category-drawer-toggle'));
      fireEvent.click(screen.getByTestId('category-chip-custom'));
      expect(screen.getByText(translations.en.formulasNoResults)).toBeInTheDocument();

      // Reopen drawer and select All to restore
      fireEvent.click(screen.getByTestId('category-drawer-toggle'));
      fireEvent.click(screen.getByTestId('category-chip-all'));
      expect(document.querySelectorAll('.formula-card').length).toBeGreaterThan(0);

      // Open drawer and click outside -> closes drawer
      fireEvent.click(screen.getByTestId('category-drawer-toggle'));
      expect(screen.getByTestId('category-drawer-panel')).toBeInTheDocument();
      fireEvent.mouseDown(document.body);
      expect(screen.queryByTestId('category-drawer-panel')).not.toBeInTheDocument();
    }, 20000);

    it('toggles favorites with Star button, persists in localStorage, and pins in favorites view', () => {
      render(<Formulas />);

      const starButtons = screen.getAllByTestId(/^star-btn-/);
      expect(starButtons.length).toBeGreaterThan(0);

      const firstBtn = starButtons[0];
      expect(firstBtn).toHaveAttribute('aria-pressed', 'false');

      // Click star to favorite
      fireEvent.click(firstBtn);
      expect(firstBtn).toHaveAttribute('aria-pressed', 'true');

      // Check localStorage
      const storedFavs = JSON.parse(localStorage.getItem(STORAGE_FAVS_KEY) || '[]');
      expect(storedFavs.length).toBe(1);

      // Open drawer, switch to Favorites chip and confirm the favorited card is visible
      fireEvent.click(screen.getByTestId('category-drawer-toggle'));
      fireEvent.click(screen.getByTestId('category-chip-favorites'));

      const cardsInFavs = document.querySelectorAll('.formula-card');
      expect(cardsInFavs.length).toBe(1);

      // Unstar from within Favorites view
      const favStarBtn = screen.getByTestId(/^star-btn-/);
      fireEvent.click(favStarBtn);

      // localStorage should now be empty
      const updatedFavs = JSON.parse(localStorage.getItem(STORAGE_FAVS_KEY) || '[]');
      expect(updatedFavs.length).toBe(0);

      // View now shows no results
      expect(screen.getByText(translations.en.formulasNoResults)).toBeInTheDocument();
    }, 20000);

    it('adds a new custom formula with live preview, persists in localStorage, and supports deletion', async () => {
      render(<Formulas />);

      // Open Add formula form
      const addBtn = screen.getByTestId('add-formula-btn');
      fireEvent.click(addBtn);

      // Form inputs should be visible via direct test-ids
      const nameInput = screen.getByTestId('custom-name-input');
      const exprInput = screen.getByTestId('custom-expr-input');
      const descInput = screen.getByTestId('custom-desc-input');

      fireEvent.change(nameInput, { target: { value: 'Einstein Energy' } });
      fireEvent.change(exprInput, { target: { value: 'E = m * c^2' } });
      fireEvent.change(descInput, { target: { value: 'Mass-energy equivalence' } });

      // Live KaTeX preview should appear
      expect(screen.getByText('Preview:')).toBeInTheDocument();

      // Save custom formula via test-id
      const saveBtn = screen.getByTestId('save-formula-btn');
      fireEvent.click(saveBtn);

      // Form should close and card should appear
      await waitFor(() => {
        expect(screen.getByText('Einstein Energy')).toBeInTheDocument();
      });

      // Verify localStorage
      const customInStorage = JSON.parse(localStorage.getItem(STORAGE_CUSTOM_KEY) || '[]');
      expect(customInStorage.length).toBe(1);
      expect(customInStorage[0].name).toBe('Einstein Energy');
      expect(customInStorage[0].formula).toBe('E = m * c^2');

      // The custom card should have a delete button
      const deleteBtn = screen.getByTestId(/^delete-custom-/);
      expect(deleteBtn).toBeInTheDocument();

      // Delete the custom formula
      fireEvent.click(deleteBtn);

      // It should be removed
      expect(screen.queryByText('Einstein Energy')).not.toBeInTheDocument();
      const afterDeleteStorage = JSON.parse(localStorage.getItem(STORAGE_CUSTOM_KEY) || '[]');
      expect(afterDeleteStorage.length).toBe(0);
    }, 20000);

    it('copies raw formula and LaTeX to clipboard when copy buttons are clicked', async () => {
      render(<Formulas />);

      const copyFormulaBtns = screen.getAllByTestId('copy-formula-btn');
      const copyLatexBtns = screen.getAllByTestId('copy-latex-btn');

      expect(copyFormulaBtns.length).toBeGreaterThan(0);
      expect(copyLatexBtns.length).toBeGreaterThan(0);

      // Click Copy Formula
      fireEvent.click(copyFormulaBtns[0]);
      expect(navigator.clipboard.writeText).toHaveBeenCalled();
      const firstFormulaCopied = clipboardText;
      expect(firstFormulaCopied.length).toBeGreaterThan(0);

      // Click Copy LaTeX
      fireEvent.click(copyLatexBtns[0]);
      expect(navigator.clipboard.writeText).toHaveBeenCalled();
      const latexCopied = clipboardText;
      expect(latexCopied.length).toBeGreaterThan(0);
    }, 20000);

    it('renders nicely on small screen (isSm: true)', () => {
      mockIsSm = true;
      render(<Formulas />);

      // On small screens, "+ Add formula" button is still available
      const addBtn = screen.getByTestId('add-formula-btn');
      expect(addBtn).toBeInTheDocument();
    }, 20000);

    it('works cleanly in Russian language mode', () => {
      mockLanguage = 'ru';
      render(<Formulas />);

      expect(screen.getByText(translations.ru.formulas)).toBeInTheDocument();
      expect(screen.getByPlaceholderText(translations.ru.formulasSearch)).toBeInTheDocument();
      fireEvent.click(screen.getByTestId('category-drawer-toggle'));
      expect(screen.getByTestId('category-chip-all')).toBeInTheDocument();
      expect(screen.getByTestId('category-chip-favorites')).toBeInTheDocument();
    }, 20000);
  });
});
