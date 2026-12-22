/* eslint-disable react-refresh/only-export-components */
import InfoButton from '../InfoButton';
import { useState, useMemo, useRef, useEffect } from 'react';
import { Search, Copy, CheckCircle2, Star, Plus, Trash2, Code, X, ChevronDown } from 'lucide-react';
import { useWindowSize } from '../../hooks/useWindowSize';
import formulasData from './formulas.json';
import { useSettings } from '../../contexts/SettingsContext';
import { t, type Lang } from '../../i18n/texts';
import katex from 'katex';
import 'katex/dist/katex.min.css';

export interface FormulaItem {
  id?: string;
  name: string;
  formula: string;
  latex?: string;
  description: string;
}

export interface FormulaCategory {
  category: string;
  items: FormulaItem[];
}

export const STORAGE_FAVS_KEY = 'tesseradesk-formulas-favs';
export const STORAGE_CUSTOM_KEY = 'tesseradesk-formulas-custom';

const SUP_MAP: Record<string, string> = {
  '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4',
  '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
  '⁺': '+', '⁻': '-', 'ᵐ': 'm', 'ⁿ': 'n', 'ᵃ': 'a',
  'ᵇ': 'b', 'ᵗ': 't', 'ˣ': 'x', 'ʸ': 'y', 'ᵏ': 'k',
};

const SUB_MAP: Record<string, string> = {
  '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4',
  '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9',
  'ₙ': 'n', 'ₐ': 'a', 'ₖ': 'k', 'ₚ': 'p', 'ᵢ': 'i',
  'ⱼ': 'j', 'ᵣ': 'r', 'ₛ': 's', 'ₜ': 't', 'ᵤ': 'u',
  'ᵥ': 'v', 'ₓ': 'x', 'ₘ': 'm',
};

function replaceSqrt(str: string): string {
  let res = '';
  let i = 0;
  while (i < str.length) {
    let matchLen = 0;
    if (str.startsWith('sqrt(', i)) matchLen = 5;
    else if (str.startsWith('√(', i)) matchLen = 2;

    if (matchLen > 0) {
      let depth = 1;
      let j = i + matchLen;
      while (j < str.length && depth > 0) {
        if (str[j] === '(') depth++;
        else if (str[j] === ')') depth--;
        j++;
      }
      if (depth === 0) {
        const inner = str.slice(i + matchLen, j - 1);
        res += `\\sqrt{${replaceSqrt(inner)}}`;
        i = j;
        continue;
      }
    }
    if (str[i] === '√') {
      let j = i + 1;
      while (j < str.length && /[a-zA-Z0-9]/.test(str[j])) j++;
      if (j > i + 1) {
        res += `\\sqrt{${str.slice(i + 1, j)}}`;
        i = j;
        continue;
      }
    }
    res += str[i];
    i++;
  }
  return res;
}

export function formulaToLatex(formula: string): string {
  if (!formula || typeof formula !== 'string') return '';
  let res = formula.trim();

  // Escape percent signs
  res = res.replace(/%/g, '\\%');

  // Unicode superscripts
  res = res.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ᵐⁿᵃᵇᵗˣʸᵏ]+/g, (m) => {
    const chars = Array.from(m).map(c => SUP_MAP[c] || c).join('');
    return `^{${chars}}`;
  });

  // Unicode subscripts
  res = res.replace(/[₀₁₂₃₄₅₆₇₈₉ₙₐₖₚᵢⱼᵣₛₜᵤᵥₓₘ]+/g, (m) => {
    const chars = Array.from(m).map(c => SUB_MAP[c] || c).join('');
    return `_{${chars}}`;
  });

  // Roots
  res = replaceSqrt(res);

  // Greek unicode
  res = res.replace(/π/g, '\\pi ')
           .replace(/α/g, '\\alpha ')
           .replace(/β/g, '\\beta ')
           .replace(/γ/g, '\\gamma ')
           .replace(/θ/g, '\\theta ')
           .replace(/ω/g, '\\omega ')
           .replace(/λ/g, '\\lambda ')
           .replace(/ν/g, '\\nu ')
           .replace(/ε/g, '\\varepsilon ')
           .replace(/η/g, '\\eta ')
           .replace(/Δ/g, '\\Delta ')
           .replace(/μ|µ/g, '\\mu ')
           .replace(/σ/g, '\\sigma ')
           .replace(/ρ/g, '\\rho ')
           .replace(/φ|ϕ/g, '\\phi ')
           .replace(/ψ/g, '\\psi ')
           .replace(/Ω/g, '\\Omega ')
           .replace(/±/g, '\\pm ')
           .replace(/∓/g, '\\mp ')
           .replace(/∫/g, '\\int ')
           .replace(/∞/g, '\\infty ')
           .replace(/≠/g, '\\neq ')
           .replace(/≈/g, '\\approx ')
           .replace(/≤/g, '\\le ')
           .replace(/≥/g, '\\ge ')
           .replace(/→/g, '\\to ')
           .replace(/×/g, '\\times ')
           .replace(/∑/g, '\\sum ')
           .replace(/−/g, '-')
           .replace(/ħ/g, '\\hbar ');

  // Greek word names if written in text (pi, alpha, etc.)
  res = res.replace(/(?<!\\)\b(alpha|beta|gamma|delta|Delta|theta|omega|pi|lambda|sigma|mu|rho|phi|psi|nu|eta|epsilon)\b/g, (m) => `\\${m} `);

  // Multiplication: * or · -> \cdot
  res = res.replace(/(\*|·)/g, ' \\cdot ');

  // Exponents and subscripts with parens: ^(expr) -> ^{expr}, _(expr) -> _{expr}
  res = res.replace(/\^\(([^()]+)\)/g, (_, a: string) => `^{${a}}`);
  res = res.replace(/_\(([^()]+)\)/g, (_, a: string) => `_{${a}}`);

  // Raw exponents / subscripts: e.g. x^2 -> x^{2}
  res = res.replace(/\^([a-zA-Z0-9]+)/g, (_, a: string) => `^{${a}}`);
  res = res.replace(/_([a-zA-Z0-9]+)/g, (_, a: string) => `_{${a}}`);

  // Fractions: safe simple fractions
  res = res.replace(/(?<![\\a-zA-Z0-9])([a-zA-Z0-9]*\([^()]+\)!?|\\[a-zA-Z]+|[a-zA-Z0-9_^{}!]+)\s*\/\s*([a-zA-Z0-9]*\([^()]+\)!?|\\[a-zA-Z]+|[a-zA-Z0-9_^{}!]+)(?![a-zA-Z0-9])/g, (_, a: string, b: string) => {
    let num = a;
    let den = b;
    if (num.startsWith('(') && num.endsWith(')')) num = num.slice(1, -1);
    if (den.startsWith('(') && den.endsWith(')')) den = den.slice(1, -1);
    return `\\frac{${num}}{${den}}`;
  });

  // Cyrillic words in math mode -> \text{...}
  res = res.replace(/([а-яА-ЯёЁ]+)/g, '\\text{$1}');

  // Normalize duplicate spaces
  res = res.replace(/ {2,}/g, ' ').trim();
  return res;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderFormulaHtml(formula: string, explicitLatex?: string): string {
  if (explicitLatex && typeof explicitLatex === 'string' && explicitLatex.trim()) {
    try {
      return katex.renderToString(explicitLatex.trim(), { throwOnError: false, displayMode: false });
    } catch {
      // Fallback to automatic conversion below
    }
  }
  if (!formula || typeof formula !== 'string') return '';
  const latex = formulaToLatex(formula);
  try {
    return katex.renderToString(latex, { throwOnError: false, displayMode: false });
  } catch {
    return `<span class="katex-fallback">${escapeHtml(formula)}</span>`;
  }
}

export function getFormulaId(item: FormulaItem): string {
  return item.id || item.name;
}

export default function Formulas() {
  const { isSm } = useWindowSize();
  const { language } = useSettings();
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [showCategories, setShowCategories] = useState(false);
  const categoryMenuRef = useRef<HTMLDivElement>(null);
  const [copiedIndex, setCopiedIndex] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Favorites state
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_FAVS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed as string[];
      }
    } catch (err) {
      console.warn('Failed to load formula favorites:', err);
    }
    return [];
  });

  // Custom user formulas state
  const [customFormulas, setCustomFormulas] = useState<FormulaItem[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_CUSTOM_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed as FormulaItem[];
      }
    } catch (err) {
      console.warn('Failed to load custom formulas:', err);
    }
    return [];
  });

  // Add formula form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customExpr, setCustomExpr] = useState('');
  const [customDesc, setCustomDesc] = useState('');

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!showCategories) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (categoryMenuRef.current && !categoryMenuRef.current.contains(e.target as Node)) {
        setShowCategories(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowCategories(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [showCategories]);

  const toggleFavorite = (id: string) => {
    setFavorites(prev => {
      const next = prev.includes(id) ? prev.filter(f => f !== id) : [...prev, id];
      try {
        localStorage.setItem(STORAGE_FAVS_KEY, JSON.stringify(next));
      } catch (err) {
        console.warn('Failed to save favorites:', err);
      }
      return next;
    });
  };

  const handleSaveCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = customName.trim();
    const trimmedExpr = customExpr.trim();
    if (!trimmedName || !trimmedExpr) return;

    const newItem: FormulaItem = {
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmedName,
      formula: trimmedExpr,
      description: customDesc.trim(),
    };

    setCustomFormulas(prev => {
      const next = [newItem, ...prev];
      try {
        localStorage.setItem(STORAGE_CUSTOM_KEY, JSON.stringify(next));
      } catch (err) {
        console.warn('Failed to save custom formula:', err);
      }
      return next;
    });

    setCustomName('');
    setCustomExpr('');
    setCustomDesc('');
    setShowAddForm(false);
  };

  const handleDeleteCustom = (id: string) => {
    setCustomFormulas(prev => {
      const next = prev.filter(f => f.id !== id);
      try {
        localStorage.setItem(STORAGE_CUSTOM_KEY, JSON.stringify(next));
      } catch (err) {
        console.warn('Failed to delete custom formula:', err);
      }
      return next;
    });

    setFavorites(prev => {
      if (!prev.includes(id)) return prev;
      const next = prev.filter(f => f !== id);
      try {
        localStorage.setItem(STORAGE_FAVS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const langData = useMemo(() => {
    const dataByLang = formulasData as unknown as Record<string, FormulaCategory[]>;
    return dataByLang[language] ?? dataByLang.ru ?? [];
  }, [language]);

  const effectiveCategory = useMemo(() => {
    if (
      selectedCategory === 'all' ||
      selectedCategory === 'favorites' ||
      selectedCategory === 'custom' ||
      langData.some(c => c.category === selectedCategory)
    ) {
      return selectedCategory;
    }
    return 'all';
  }, [selectedCategory, langData]);

  const chips = useMemo(() => {
    const list: Array<{ id: string; label: string; count?: number }> = [
      { id: 'all', label: t(language as Lang, 'formulasAllCategories') },
      { id: 'favorites', label: t(language as Lang, 'formulasFavorites'), count: favorites.length },
      { id: 'custom', label: t(language as Lang, 'formulasCustomCategory'), count: customFormulas.length },
    ];
    langData.forEach(cat => {
      list.push({ id: cat.category, label: cat.category, count: cat.items.length });
    });
    return list;
  }, [language, favorites.length, customFormulas.length, langData]);

  const filteredData = useMemo(() => {
    const favSet = new Set(favorites);

    const sortWithFavs = (items: FormulaItem[]) => {
      return [...items].sort((a, b) => {
        const aFav = favSet.has(getFormulaId(a)) ? 1 : 0;
        const bFav = favSet.has(getFormulaId(b)) ? 1 : 0;
        return bFav - aFav;
      });
    };

    const categories: FormulaCategory[] = [];

    if (effectiveCategory === 'all') {
      if (customFormulas.length > 0) {
        categories.push({
          category: t(language as Lang, 'formulasCustomCategory'),
          items: sortWithFavs(customFormulas),
        });
      }
      langData.forEach(cat => {
        categories.push({
          category: cat.category,
          items: sortWithFavs(cat.items),
        });
      });
    } else if (effectiveCategory === 'favorites') {
      const allItems = [
        ...customFormulas,
        ...langData.flatMap(c => c.items),
      ];
      const favItems = allItems.filter(item => favSet.has(getFormulaId(item)));
      if (favItems.length > 0) {
        categories.push({
          category: t(language as Lang, 'formulasFavorites'),
          items: favItems,
        });
      }
    } else if (effectiveCategory === 'custom') {
      if (customFormulas.length > 0) {
        categories.push({
          category: t(language as Lang, 'formulasCustomCategory'),
          items: sortWithFavs(customFormulas),
        });
      }
    } else {
      const found = langData.find(cat => cat.category === effectiveCategory);
      if (found) {
        categories.push({
          category: found.category,
          items: sortWithFavs(found.items),
        });
      }
    }

    if (!search.trim()) {
      return categories;
    }

    const query = search.toLowerCase();
    return categories
      .map(cat => ({
        ...cat,
        items: cat.items.filter(item =>
          item.name.toLowerCase().includes(query) ||
          item.formula.toLowerCase().includes(query) ||
          (item.description && item.description.toLowerCase().includes(query))
        ),
      }))
      .filter(cat => cat.items.length > 0);
  }, [effectiveCategory, customFormulas, langData, favorites, search, language]);

  const copyToClipboard = (text: string, id: string) => {
    void navigator.clipboard?.writeText(text)?.catch((err) => {
      console.warn('Failed to copy formula:', err);
    });
    setCopiedIndex(id);
    if (copyTimerRef.current !== null) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => {
      copyTimerRef.current = null;
      setCopiedIndex(null);
    }, 2000);
  };

  return (
    <div className="panel" style={{ height: '100%', padding: '0', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Header */}
      {!isSm && (
        <div style={{ padding: '15px 15px 10px', borderBottom: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
            {t(language as Lang, 'formulas')}
            <InfoButton text={t(language as Lang, 'formulasInfo')} />
          </h2>
          <button
            type="button"
            className="btn btn-sm"
            data-testid="add-formula-btn"
            onClick={() => setShowAddForm(prev => !prev)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.85em', padding: '6px 12px' }}
          >
            <Plus size={15} />
            <span>{t(language as Lang, 'formulasAddCustom')}</span>
          </button>
        </div>
      )}

      {/* Small Screen Add Button */}
      {isSm && (
        <div style={{ padding: '10px 15px 0', display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="btn btn-sm"
            data-testid="add-formula-btn"
            onClick={() => setShowAddForm(prev => !prev)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.85em', padding: '6px 12px' }}
          >
            <Plus size={15} />
            <span>{t(language as Lang, 'formulasAddCustom')}</span>
          </button>
        </div>
      )}

      {/* Add Custom Formula Form */}
      {showAddForm && (
        <form
          onSubmit={handleSaveCustom}
          style={{
            margin: '12px 15px',
            padding: '14px',
            background: 'var(--bg-card)',
            border: '1px solid var(--accent)',
            borderRadius: '8px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontWeight: 600, fontSize: '0.9em', color: 'var(--accent)' }}>
              {t(language as Lang, 'formulasAddCustom')}
            </span>
            <button
              type="button"
              className="win-btn"
              onClick={() => {
                setShowAddForm(false);
                setCustomName('');
                setCustomExpr('');
                setCustomDesc('');
              }}
              title={t(language as Lang, 'cancel')}
              aria-label={t(language as Lang, 'cancel')}
            >
              <X size={15} />
            </button>
          </div>

          <div>
            <label style={{ fontSize: '0.75em', fontWeight: 600, color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
              {t(language as Lang, 'formulasNameLabel')}
            </label>
            <input
              type="text"
              className="task-input"
              data-testid="custom-name-input"
              placeholder={t(language as Lang, 'formulasNameLabel')}
              value={customName}
              onChange={e => setCustomName(e.target.value)}
              style={{ width: '100%', height: '32px' }}
            />
          </div>

          <div>
            <label style={{ fontSize: '0.75em', fontWeight: 600, color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
              {t(language as Lang, 'formulasExprLabel')}
            </label>
            <input
              type="text"
              className="task-input"
              data-testid="custom-expr-input"
              placeholder={t(language as Lang, 'formulasExprLabel')}
              value={customExpr}
              onChange={e => setCustomExpr(e.target.value)}
              style={{ width: '100%', height: '32px' }}
            />
          </div>

          {customExpr.trim() && (
            <div style={{
              background: 'var(--hover-bg)',
              padding: '8px',
              borderRadius: '6px',
              overflowX: 'auto',
            }}>
              <div style={{ fontSize: '0.7em', color: 'var(--text-muted)', marginBottom: '4px' }}>{t(language as Lang, 'formulasPreview')}</div>
              <div
                className="selectable"
                dangerouslySetInnerHTML={{ __html: renderFormulaHtml(customExpr) }}
              />
            </div>
          )}

          <div>
            <label style={{ fontSize: '0.75em', fontWeight: 600, color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
              {t(language as Lang, 'formulasDescLabel')}
            </label>
            <input
              type="text"
              className="task-input"
              data-testid="custom-desc-input"
              placeholder={t(language as Lang, 'formulasDescLabel')}
              value={customDesc}
              onChange={e => setCustomDesc(e.target.value)}
              style={{ width: '100%', height: '32px' }}
            />
          </div>

          <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '4px' }}>
            <button
              type="button"
              className="btn"
              data-testid="cancel-formula-btn"
              onClick={() => {
                setShowAddForm(false);
                setCustomName('');
                setCustomExpr('');
                setCustomDesc('');
              }}
              style={{ padding: '6px 12px', fontSize: '0.85em' }}
            >
              {t(language as Lang, 'cancel')}
            </button>
            <button
              type="submit"
              className="btn"
              data-testid="save-formula-btn"
              disabled={!customName.trim() || !customExpr.trim()}
              style={{
                padding: '6px 14px',
                fontSize: '0.85em',
                background: (!customName.trim() || !customExpr.trim()) ? 'var(--bg-card)' : 'var(--accent)',
                color: (!customName.trim() || !customExpr.trim()) ? 'var(--text-muted)' : 'var(--on-accent)',
              }}
            >
              {t(language as Lang, 'save')}
            </button>
          </div>
        </form>
      )}

      {/* Custom Themed Search Bar & Expandable Categories Drawer */}
      <div style={{ padding: '12px 15px 10px', display: 'flex', flexDirection: 'column', gap: '8px', flexShrink: 0 }}>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <div style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none', display: 'flex' }}>
              <Search size={15} />
            </div>
            <input
              type="text"
              className="task-input"
              placeholder={t(language as Lang, 'formulasSearch')}
              value={search}
              onChange={e => setSearch(e.target.value)}
              style={{
                width: '100%',
                paddingLeft: '36px',
                paddingRight: search ? '32px' : '12px',
                height: '36px',
                background: 'var(--bg-card)',
                color: 'var(--text-main)',
                border: '1px solid var(--glass-border)',
                borderRadius: 'var(--radius-md)',
              }}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label={t(language as Lang, 'dpClear')}
                title={t(language as Lang, 'dpClear')}
                style={{
                  position: 'absolute',
                  right: '8px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  padding: '2px',
                  display: 'flex',
                }}
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div ref={categoryMenuRef} style={{ position: 'relative', flexShrink: 0 }}>
            {(() => {
              const activeChip = chips.find(c => c.id === effectiveCategory) || chips[0];
              return (
                <>
                  <button
                    type="button"
                    className="btn"
                    data-testid="category-drawer-toggle"
                    aria-expanded={showCategories}
                    onClick={() => setShowCategories(prev => !prev)}
                    style={{
                      height: '36px',
                      padding: '0 12px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      fontSize: '0.85em',
                      borderRadius: 'var(--radius-md)',
                      background: showCategories || effectiveCategory !== 'all' ? 'var(--accent)' : 'var(--bg-card)',
                      color: showCategories || effectiveCategory !== 'all' ? 'var(--on-accent)' : 'var(--text-main)',
                      border: `1px solid ${showCategories || effectiveCategory !== 'all' ? 'var(--accent)' : 'var(--glass-border)'}`,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {effectiveCategory === 'favorites' && (
                      <Star size={13} fill="currentColor" />
                    )}
                    <span>{activeChip?.label}</span>
                    {activeChip?.count !== undefined && (
                      <span style={{
                        fontSize: '0.85em',
                        opacity: 0.85,
                        background: showCategories || effectiveCategory !== 'all' ? 'rgba(0,0,0,0.18)' : 'var(--hover-bg)',
                        padding: '1px 6px',
                        borderRadius: '10px',
                      }}>
                        {activeChip.count}
                      </span>
                    )}
                    <ChevronDown
                      size={14}
                      style={{
                        transform: showCategories ? 'rotate(180deg)' : 'rotate(0deg)',
                        transition: 'transform 0.2s ease',
                      }}
                    />
                  </button>

                  {showCategories && (
                    <div
                      data-testid="category-drawer-panel"
                      className="custom-scrollbar"
                      style={{
                        position: 'absolute',
                        top: 'calc(100% + 6px)',
                        right: 0,
                        zIndex: 120,
                        width: 'min(440px, 85vw)',
                        maxHeight: '60vh',
                        overflowY: 'auto',
                        background: 'var(--bg-main)',
                        border: '1px solid var(--glass-border)',
                        borderRadius: 'var(--radius-lg)',
                        padding: '10px',
                        boxShadow: '0 12px 30px rgba(0, 0, 0, 0.35)',
                        backdropFilter: 'blur(14px)',
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '6px',
                        animation: 'scaleIn 0.15s ease',
                      }}
                    >
                      {chips.map(chip => {
                        const isSelected = effectiveCategory === chip.id;
                        return (
                          <button
                            key={chip.id}
                            type="button"
                            className="btn"
                            data-testid={`category-chip-${chip.id}`}
                            onClick={() => {
                              setSelectedCategory(chip.id);
                              setShowCategories(false);
                            }}
                            style={{
                              padding: '5px 10px',
                              fontSize: '0.8em',
                              borderRadius: '14px',
                              background: isSelected ? 'var(--accent)' : 'var(--bg-card)',
                              color: isSelected ? 'var(--on-accent)' : 'var(--text-main)',
                              border: `1px solid ${isSelected ? 'var(--accent)' : 'var(--glass-border)'}`,
                              cursor: 'pointer',
                              whiteSpace: 'nowrap',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              transition: 'all 0.15s ease',
                            }}
                          >
                            {chip.id === 'favorites' && (
                              <Star size={12} fill={isSelected ? 'currentColor' : '#eab308'} color={isSelected ? 'currentColor' : '#eab308'} />
                            )}
                            <span>{chip.label}</span>
                            {chip.count !== undefined && (
                              <span style={{
                                fontSize: '0.85em',
                                opacity: 0.85,
                                background: isSelected ? 'rgba(0,0,0,0.18)' : 'var(--hover-bg)',
                                padding: '1px 6px',
                                borderRadius: '10px',
                              }}>
                                {chip.count}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        </div>
      </div>

      {/* Formulas List */}
      <div className="custom-scrollbar" style={{ flex: 1, overflowY: 'auto', padding: '0 15px 15px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
        {filteredData.length === 0 ? (
          <div style={{ textAlign: 'center', color: 'var(--text-muted)', marginTop: '40px', fontSize: '0.9em' }}>
            {t(language as Lang, 'formulasNoResults')}
          </div>
        ) : (
          filteredData.map((cat, i) => (
            <div key={cat.category || i} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ fontSize: '0.85em', fontWeight: 600, color: 'var(--accent)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                {cat.category}
              </div>
              
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'stretch' }}>
                {cat.items.map((item, j) => {
                  const itemId = getFormulaId(item);
                  const uid = `${i}-${j}-${itemId}`;
                  const isFav = favorites.includes(itemId);

                  return (
                    <div key={itemId || j} style={{
                      flex: '1 1 auto',
                      minWidth: 'min(100%, 300px)',
                      maxWidth: '100%',
                      boxSizing: 'border-box',
                      background: 'var(--bg-card)',
                      border: '1px solid var(--glass-border)',
                      borderRadius: '8px',
                      padding: '12px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                      transition: 'border-color 0.2s',
                    }} className="formula-card">
                      {/* Card Header: Name + Copy/LaTeX + Favorite + Optional Delete */}
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', width: 0, minWidth: '100%' }}>
                        <div style={{ fontSize: '0.9em', fontWeight: 500, color: 'var(--text-main)', flex: 1, lineHeight: 1.3 }}>
                          {item.name}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                          {/* Copy Formula Button */}
                          <button
                            type="button"
                            className="win-btn"
                            data-testid="copy-formula-btn"
                            onClick={() => copyToClipboard(item.formula, `formula-${uid}`)}
                            title={t(language as Lang, 'copy')}
                            aria-label={t(language as Lang, 'copy')}
                            style={{
                              padding: '4px 6px',
                              background: copiedIndex === `formula-${uid}` ? 'rgba(16, 185, 129, 0.2)' : 'transparent',
                              color: copiedIndex === `formula-${uid}` ? '#10b981' : 'inherit',
                              display: 'flex',
                              alignItems: 'center',
                              cursor: 'pointer',
                            }}
                          >
                            {copiedIndex === `formula-${uid}` ? <CheckCircle2 size={14} /> : <Copy size={14} />}
                          </button>

                          {/* Copy LaTeX Button */}
                          <button
                            type="button"
                            className="win-btn"
                            data-testid="copy-latex-btn"
                            onClick={() => copyToClipboard(item.latex || formulaToLatex(item.formula), `latex-${uid}`)}
                            title={t(language as Lang, 'formulasCopyLatex')}
                            aria-label={t(language as Lang, 'formulasCopyLatex')}
                            style={{
                              padding: '4px 6px',
                              background: copiedIndex === `latex-${uid}` ? 'rgba(16, 185, 129, 0.2)' : 'transparent',
                              color: copiedIndex === `latex-${uid}` ? '#10b981' : 'inherit',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '3px',
                              fontSize: '11px',
                              fontWeight: 600,
                              cursor: 'pointer',
                            }}
                          >
                            {copiedIndex === `latex-${uid}` ? <CheckCircle2 size={14} /> : <Code size={14} />}
                            <span style={{ fontSize: '10px' }}>LaTeX</span>
                          </button>

                          <button
                            type="button"
                            className="win-btn"
                            data-testid={`star-btn-${itemId}`}
                            onClick={() => toggleFavorite(itemId)}
                            title={t(language as Lang, isFav ? 'formulasFavRemove' : 'formulasFavAdd')}
                            aria-label={t(language as Lang, isFav ? 'formulasFavRemove' : 'formulasFavAdd')}
                            aria-pressed={isFav}
                            style={{
                              padding: '4px',
                              color: isFav ? '#eab308' : 'var(--text-muted)',
                              cursor: 'pointer',
                            }}
                          >
                            <Star size={15} fill={isFav ? '#eab308' : 'none'} />
                          </button>
                          {item.id && customFormulas.some(cf => cf.id === item.id) && (
                            <button
                              type="button"
                              className="win-btn"
                              data-testid={`delete-custom-${item.id}`}
                              onClick={() => handleDeleteCustom(item.id!)}
                              title={t(language as Lang, 'dlcDeleteTitle')}
                              aria-label={t(language as Lang, 'dlcDeleteTitle')}
                              style={{ padding: '4px', color: 'var(--text-muted)', cursor: 'pointer' }}
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Formula Box: full-width KaTeX Display */}
                      <div
                        className="custom-scrollbar"
                        style={{
                          background: 'rgba(0,0,0,0.2)',
                          padding: '10px 14px',
                          borderRadius: '6px',
                          display: 'flex',
                          alignItems: 'center',
                          minHeight: '44px',
                          maxWidth: '100%',
                          boxSizing: 'border-box',
                          overflowX: 'auto',
                          overflowY: 'hidden',
                        }}
                      >
                        <div
                          className="selectable"
                          style={{
                            whiteSpace: 'nowrap',
                            padding: '4px 0',
                            lineHeight: 1.5,
                            fontSize: '0.95em',
                            width: 'max-content',
                            flexShrink: 0,
                          }}
                          dangerouslySetInnerHTML={{ __html: renderFormulaHtml(item.formula, item.latex) }}
                        />
                      </div>

                      {item.description && (
                        <div style={{ fontSize: '0.75em', color: 'var(--text-muted)', lineHeight: 1.4, width: 0, minWidth: '100%' }}>
                          {item.description}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
