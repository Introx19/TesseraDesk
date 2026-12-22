/* eslint-disable react-refresh/only-export-components */
import InfoButton from '../InfoButton';
import { useState, useRef, useEffect } from 'react';
import { Copy } from 'lucide-react';
import nerdamer from 'nerdamer';
import 'nerdamer/Algebra';
import 'nerdamer/Calculus';
import { compile } from 'mathjs';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { useSettings } from '../../contexts/SettingsContext';
import { t, type Lang } from '../../i18n/texts';

const NON_ELEMENTARY_REGEX = /\b(erf|erfi|erfc|Si|Ci|Ei|li|Shi|Chi|FresnelS|FresnelC)\s*\(/i;
const UNEVALUATED_REGEX = /\b(integrate|defint)\s*\(/i;

export function isNonElementaryResult(text: string): boolean {
  if (!text) return false;
  return UNEVALUATED_REGEX.test(text) || NON_ELEMENTARY_REGEX.test(text);
}

function rewriteLog10(input: string): string {
  let result = input;
  const regex = /\blog10\(/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(result)) !== null) {
    const start = match.index;
    let idx = start + match[0].length;
    let depth = 1;
    while (idx < result.length && depth > 0) {
      if (result[idx] === '(') depth++;
      else if (result[idx] === ')') depth--;
      idx++;
    }
    if (depth !== 0) break;
    const inner = result.slice(start + match[0].length, idx - 1);
    const replacement = `(log(${inner})/log(10))`;
    result = result.slice(0, start) + replacement + result.slice(idx);
    regex.lastIndex = start + replacement.length;
  }
  return result;
}

export const preprocessExpr = (rawExpr: string): string =>
  rewriteLog10(
    rawExpr
      .replace(/√\(/g, 'sqrt(')
      .replace(/√(\d+|\w+)/g, 'sqrt($1)')
      .replace(/π/g, 'pi')
      .replace(/\bln\(/g, 'log(')
      .replace(/\be\^-([a-zA-Z0-9_]+)\^([a-zA-Z0-9_]+)/g, (_m, p1, p2) => `e^(-(${p1}^${p2}))`)
      .replace(/\be\^([a-zA-Z0-9_]+)\^([a-zA-Z0-9_]+)/g, (_m, p1, p2) => `e^(${p1}^${p2})`)
  );

function parseBound(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const val = Number(compile(preprocessExpr(trimmed)).evaluate({ pi: Math.PI, e: Math.E }));
    return Number.isFinite(val) ? val : null;
  } catch {
    return null;
  }
}

export function simpsonIntegrate(
  expr: string,
  variable: string,
  a: number,
  b: number,
  n = 200
): number | null {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  if (a === b) return 0;

  try {
    const safeExpr = preprocessExpr(expr);
    const compiled = compile(safeExpr);
    const sign = a > b ? -1 : 1;
    const x0 = Math.min(a, b);
    const x1 = Math.max(a, b);
    const steps = n % 2 === 0 ? Math.max(2, n) : Math.max(2, n + 1);
    const h = (x1 - x0) / steps;

    const evalAt = (xVal: number): number | null => {
      try {
        let v = Number(compiled.evaluate({ [variable]: xVal, e: Math.E, pi: Math.PI }));
        if (!Number.isFinite(v)) {
          // Removable singularity perturbation (e.g. sin(x)/x at 0)
          const vPlus = Number(compiled.evaluate({ [variable]: xVal + 1e-9, e: Math.E, pi: Math.PI }));
          const vMinus = Number(compiled.evaluate({ [variable]: xVal - 1e-9, e: Math.E, pi: Math.PI }));
          if (!Number.isFinite(vPlus) || !Number.isFinite(vMinus)) return null;
          if (Math.abs(vPlus) > 1e7 || Math.abs(vMinus) > 1e7) return null;
          if (Math.abs(vPlus - vMinus) > Math.max(1, Math.abs(vPlus), Math.abs(vMinus)) * 0.5) return null;
          v = (vPlus + vMinus) / 2;
        }
        return Number.isFinite(v) && Math.abs(v) <= 1e12 ? v : null;
      } catch {
        return null;
      }
    };

    const y0 = evalAt(x0);
    const yn = evalAt(x1);
    if (y0 === null || yn === null) return null;

    let sum = y0 + yn;
    for (let i = 1; i < steps; i++) {
      const xi = x0 + i * h;
      const yi = evalAt(xi);
      if (yi === null) return null;
      const weight = i % 2 === 0 ? 2 : 4;
      sum += weight * yi;
    }

    const integral = sign * (sum * h / 3);
    return Number.isFinite(integral) ? integral : null;
  } catch {
    return null;
  }
}

export default function Integrals() {
  const { language } = useSettings();
  const [expr, setExpr] = useState('');
  const [variable, setVariable] = useState('x');
  const [lowerBound, setLowerBound] = useState('');
  const [upperBound, setUpperBound] = useState('');
  const [result, setResult] = useState<string | null>(null);
  const [resultTeX, setResultTeX] = useState<string | null>(null);
  const [resultLabel, setResultLabel] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDefinite, setIsDefinite] = useState(false);
  const [isNonElementary, setIsNonElementary] = useState(false);
  const [isNumerical, setIsNumerical] = useState(false);

  const [history, setHistory] = useState<string[]>(() => {
    try {
      const stored = localStorage.getItem('tesseradesk-integrals-history');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          return parsed
            .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
            .slice(0, 10);
        }
      }
    } catch {
      // ignore
    }
    return [];
  });

  const inputRef = useRef<HTMLInputElement>(null);
  const insertTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (insertTimerRef.current !== null) {
        clearTimeout(insertTimerRef.current);
      }
    };
  }, []);

  const addToHistory = (item: string) => {
    const trimmed = item.trim();
    if (!trimmed) return;
    setHistory((prev) => {
      const filtered = prev.filter((x) => x !== trimmed);
      const next = [trimmed, ...filtered].slice(0, 10);
      try {
        localStorage.setItem('tesseradesk-integrals-history', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const clearHistory = () => {
    setHistory([]);
    try {
      localStorage.removeItem('tesseradesk-integrals-history');
    } catch {
      // ignore
    }
  };

  const sanitizeVariable = (rawVar: string): string => {
    const trimmed = rawVar.trim();
    return /^[a-zA-Z]$/.test(trimmed) ? trimmed : 'x';
  };

  const calculateInt = () => {
    const trimmedExpr = expr.trim();
    if (!trimmedExpr) return;
    if (trimmedExpr.length > 200) {
      setError(t(language as Lang, 'intExprTooLong'));
      setResult(null);
      setResultTeX(null);
      setIsNonElementary(false);
      setIsNumerical(false);
      return;
    }

    addToHistory(trimmedExpr);
    const safeVar = sanitizeVariable(variable);
    const lowerTrimmed = lowerBound.trim();
    const upperTrimmed = upperBound.trim();

    if (isDefinite) {
      const lowerNum = parseBound(lowerTrimmed);
      const upperNum = parseBound(upperTrimmed);
      if (lowerNum === null || upperNum === null) {
        setError(t(language as Lang, 'intBoundsError'));
        setResult(null);
        setResultTeX(null);
        setIsNonElementary(false);
        setIsNumerical(false);
        return;
      }

      setError(null);
      const safeExpr = preprocessExpr(trimmedExpr);
      const safeLower = preprocessExpr(lowerTrimmed);
      const safeUpper = preprocessExpr(upperTrimmed);

      let solvedText: string | null = null;
      let solvedTeX: string | null = null;
      let needsNumerical = false;

      try {
        const solved = nerdamer(`defint(${safeExpr}, ${safeLower}, ${safeUpper}, ${safeVar})`);
        solvedText = solved.text();
        solvedTeX = solved.toTeX();
        if (isNonElementaryResult(solvedText)) {
          needsNumerical = true;
        }
      } catch {
        needsNumerical = true;
      }

      if (needsNumerical || !solvedText) {
        const numVal = simpsonIntegrate(safeExpr, safeVar, lowerNum, upperNum);
        if (numVal !== null) {
          const displayVal = Number.isInteger(numVal) ? String(numVal) : parseFloat(numVal.toFixed(6)).toString();
          setResult(`≈ ${displayVal}`);
          setResultTeX(`\\approx ${displayVal}`);
          setIsNumerical(true);
          setIsNonElementary(false);
          setResultLabel(t(language as Lang, 'integralsResult'));
          return;
        } else {
          setError(t(language as Lang, 'intErrorIntegrate'));
          setResult(null);
          setResultTeX(null);
          setIsNonElementary(false);
          setIsNumerical(false);
          return;
        }
      }

      setIsNumerical(false);
      setIsNonElementary(false);
      setResult(solvedText);
      setResultTeX(solvedTeX);
      setResultLabel(t(language as Lang, 'integralsResult'));
    } else {
      setError(null);
      const safeExpr = preprocessExpr(trimmedExpr);

      let solvedText = '';
      let solvedTeX = '';
      let isNonElem = false;

      try {
        const solved = nerdamer(`integrate(${safeExpr}, ${safeVar})`);
        solvedText = solved.text();
        solvedTeX = solved.toTeX();
        if (isNonElementaryResult(solvedText)) {
          isNonElem = true;
        }
      } catch {
        try {
          nerdamer(safeExpr);
          isNonElem = true;
        } catch {
          setError(t(language as Lang, 'intErrorIntegrate'));
          setResult(null);
          setResultTeX(null);
          setIsNonElementary(false);
          setIsNumerical(false);
          return;
        }
      }

      if (isNonElem) {
        setIsNonElementary(true);
        setIsNumerical(false);
        setResult(null);
        setResultTeX(null);
        return;
      }

      setIsNonElementary(false);
      setIsNumerical(false);
      setResult(solvedText + ' + C');
      setResultTeX(solvedTeX + ' + C');
      setResultLabel(t(language as Lang, 'integralsResult'));
    }
  };

  const handleDerivative = () => {
    const trimmedExpr = expr.trim();
    if (!trimmedExpr) return;
    if (trimmedExpr.length > 200) {
      setError(t(language as Lang, 'intExprTooLong'));
      setResult(null);
      setResultTeX(null);
      setIsNonElementary(false);
      setIsNumerical(false);
      return;
    }
    addToHistory(trimmedExpr);
    const safeVar = sanitizeVariable(variable);
    try {
      setError(null);
      setIsNonElementary(false);
      setIsNumerical(false);
      const safeExpr = preprocessExpr(trimmedExpr);

      const solved = nerdamer(`diff(${safeExpr}, ${safeVar})`);
      setResult(solved.text());
      setResultTeX(solved.toTeX());
      setResultLabel(t(language as Lang, 'intDerivativeResult'));
    } catch {
      setError(t(language as Lang, 'intErrorDerivative'));
      setResult(null);
      setResultTeX(null);
      setIsNonElementary(false);
      setIsNumerical(false);
    }
  };

  const handleSecondDerivative = () => {
    const trimmedExpr = expr.trim();
    if (!trimmedExpr) return;
    if (trimmedExpr.length > 200) {
      setError(t(language as Lang, 'intExprTooLong'));
      setResult(null);
      setResultTeX(null);
      setIsNonElementary(false);
      setIsNumerical(false);
      return;
    }
    addToHistory(trimmedExpr);
    const safeVar = sanitizeVariable(variable);
    try {
      setError(null);
      setIsNonElementary(false);
      setIsNumerical(false);
      const safeExpr = preprocessExpr(trimmedExpr);

      const solved = nerdamer(`diff(diff(${safeExpr}, ${safeVar}), ${safeVar})`);
      setResult(solved.text());
      setResultTeX(solved.toTeX());
      setResultLabel(t(language as Lang, 'intSecondDerivResult'));
    } catch {
      setError(t(language as Lang, 'intErrorDerivative'));
      setResult(null);
      setResultTeX(null);
      setIsNonElementary(false);
      setIsNumerical(false);
    }
  };

  const handleExpand = () => {
    const trimmedExpr = expr.trim();
    if (!trimmedExpr) return;
    if (trimmedExpr.length > 200) {
      setError(t(language as Lang, 'intExprTooLong'));
      setResult(null);
      setResultTeX(null);
      setIsNonElementary(false);
      setIsNumerical(false);
      return;
    }
    addToHistory(trimmedExpr);
    try {
      setError(null);
      setIsNonElementary(false);
      setIsNumerical(false);
      const safeExpr = preprocessExpr(trimmedExpr);

      const solved = nerdamer(`expand(${safeExpr})`);
      setResult(solved.text());
      setResultTeX(solved.toTeX());
      setResultLabel(t(language as Lang, 'intExpansionResult'));
    } catch {
      setError(t(language as Lang, 'intErrorExpand'));
      setResult(null);
      setResultTeX(null);
      setIsNonElementary(false);
      setIsNumerical(false);
    }
  };

  const handleSimplify = () => {
    const trimmedExpr = expr.trim();
    if (!trimmedExpr) return;
    if (trimmedExpr.length > 200) {
      setError(t(language as Lang, 'intExprTooLong'));
      setResult(null);
      setResultTeX(null);
      setIsNonElementary(false);
      setIsNumerical(false);
      return;
    }
    addToHistory(trimmedExpr);
    try {
      setError(null);
      setIsNonElementary(false);
      setIsNumerical(false);
      const safeExpr = preprocessExpr(trimmedExpr);

      const solved = nerdamer(`simplify(${safeExpr})`);
      setResult(solved.text());
      setResultTeX(solved.toTeX());
      setResultLabel(t(language as Lang, 'intSimplifyResult'));
    } catch {
      setError(t(language as Lang, 'intErrorExpand'));
      setResult(null);
      setResultTeX(null);
      setIsNonElementary(false);
      setIsNumerical(false);
    }
  };

  const insertText = (text: string) => {
    if (inputRef.current) {
      const start = inputRef.current.selectionStart || 0;
      const end = inputRef.current.selectionEnd || 0;
      const val = inputRef.current.value;
      const newValue = val.substring(0, start) + text + val.substring(end);
      setExpr(newValue);

      if (insertTimerRef.current !== null) {
        clearTimeout(insertTimerRef.current);
      }
      insertTimerRef.current = setTimeout(() => {
        insertTimerRef.current = null;
        if (inputRef.current) {
          inputRef.current.focus();
          const newCursor = start + text.length;
          if (text.includes('()')) {
            inputRef.current.setSelectionRange(newCursor - 1, newCursor - 1);
          } else {
            inputRef.current.setSelectionRange(newCursor, newCursor);
          }
        }
      }, 10);
    } else {
      setExpr((prev) => prev + text);
    }
  };

  // Allow enter to solve
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      calculateInt();
    }
  };

  const copyRes = () => {
    if (result) {
      void navigator.clipboard?.writeText(result)?.catch((err) => {
        console.warn('Failed to copy result:', err);
      });
    }
  };

  const copyTeX = () => {
    if (resultTeX) {
      void navigator.clipboard?.writeText(resultTeX)?.catch((err) => {
        console.warn('Failed to copy LaTeX:', err);
      });
    }
  };

  return (
    <div className="panel" style={{ height: '100%', padding: '15px', display: 'flex', flexDirection: 'column', gap: '15px', overflowY: 'auto' }}>
      <h2 style={{ margin: '0', color: 'var(--text-main)', fontSize: '1.2em', display: 'flex', alignItems: 'center', gap: '8px' }}>
        {t(language as Lang, 'integralsTitle')}
        <InfoButton text={t(language as Lang, 'integralsInfo')} />
      </h2>
      <p style={{ margin: 0, fontSize: '0.85em', color: 'var(--text-muted)' }}>{t(language as Lang, 'integralsDesc')}</p>
      
      <div style={{ background: 'var(--bg-card)', padding: '15px', borderRadius: '12px', border: '1px solid var(--glass-border)' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '15px' }}>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: '0.8em', color: 'var(--text-muted)', minWidth: '70px' }}>{t(language as Lang, 'intTemplates')}</span>
            <button className="win-btn" style={{ padding: '4px 10px' }} onClick={() => insertText('()')}>( )</button>
            <button className="win-btn" style={{ padding: '4px 10px' }} onClick={() => insertText('^')}>xⁿ</button>
            <button className="win-btn" style={{ padding: '4px 10px' }} onClick={() => insertText('√()')}>√</button>
            <button className="win-btn" style={{ padding: '4px 10px' }} onClick={() => insertText('abs()')}>|x|</button>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: '0.8em', color: 'var(--text-muted)', minWidth: '70px' }}>{t(language as Lang, 'intTrigLog')}</span>
            <button className="win-btn" style={{ padding: '4px 10px' }} onClick={() => insertText('sin()')}>sin</button>
            <button className="win-btn" style={{ padding: '4px 10px' }} onClick={() => insertText('cos()')}>cos</button>
            <button className="win-btn" style={{ padding: '4px 10px' }} onClick={() => insertText('tan()')}>tan</button>
            <button className="win-btn" style={{ padding: '4px 10px' }} onClick={() => insertText('log()')}>ln</button>
            <button className="win-btn" style={{ padding: '4px 10px' }} onClick={() => insertText('log10()')}>log₁₀</button>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: '0.8em', color: 'var(--text-muted)', minWidth: '70px' }}>{t(language as Lang, 'intConstants')}</span>
            <button className="win-btn" style={{ padding: '4px 10px' }} onClick={() => insertText('π')}>π</button>
            <button className="win-btn" style={{ padding: '4px 10px' }} onClick={() => insertText('e')}>e</button>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-start', marginBottom: '15px' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.9em' }}>
            <input 
              type="checkbox" 
              checked={isDefinite}
              onChange={(e) => {
                setIsDefinite(e.target.checked);
                setIsNonElementary(false);
                setIsNumerical(false);
                setError(null);
              }}
              style={{ accentColor: 'var(--accent)' }}
            />
            {t(language as Lang, 'intDefinite')}
          </label>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', marginRight: '5px' }}>
            {isDefinite ? (
              <input 
                type="text" 
                value={upperBound} 
                onChange={e => setUpperBound(e.target.value)} 
                onKeyDown={handleKeyDown}
                placeholder="b"
                style={{ width: '36px', textAlign: 'center', padding: '0', fontFamily: 'monospace', fontSize: '0.85em', color: 'var(--text-main)', marginBottom: '-5px', zIndex: 1, background: 'transparent', border: 'none', borderBottom: '1px solid var(--glass-border)', outline: 'none' }}
              />
            ) : <div style={{ height: '18px' }} />}
            <div style={{ fontSize: '2.5em', fontWeight: 300, color: 'var(--accent)', lineHeight: '0.8' }}>∫</div>
            {isDefinite ? (
              <input 
                type="text" 
                value={lowerBound} 
                onChange={e => setLowerBound(e.target.value)} 
                onKeyDown={handleKeyDown}
                placeholder="a"
                style={{ width: '36px', textAlign: 'center', padding: '0', fontFamily: 'monospace', fontSize: '0.85em', color: 'var(--text-main)', marginTop: '-5px', zIndex: 1, background: 'transparent', border: 'none', borderBottom: '1px solid var(--glass-border)', outline: 'none' }}
              />
            ) : <div style={{ height: '18px' }} />}
          </div>
          
          <input 
            ref={inputRef}
            type="text" 
            className="input"
            value={expr}
            onChange={(e) => setExpr(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={t(language as Lang, 'integralsEg')}
            style={{ flex: 1, minWidth: '180px', fontFamily: 'monospace', fontSize: '1.1em' }}
            autoFocus
          />

          <div style={{ display: 'flex', alignItems: 'center', gap: '2px', color: 'var(--accent)', fontWeight: 'bold' }}>
            d<input 
               type="text" 
               className="input" 
               value={variable} 
               maxLength={1}
               onChange={e => setVariable(e.target.value.slice(0, 1))}
               style={{ width: '40px', textAlign: 'center', padding: '5px', marginLeft: '2px', fontFamily: 'monospace' }}
            />
          </div>
          
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
            <button className="btn btn-primary" style={{ padding: '8px 12px', fontWeight: 'bold' }} onClick={calculateInt} title={t(language as Lang, 'intIntegrate')}>
              ∫ d{sanitizeVariable(variable)}
            </button>
            <button className="btn" style={{ padding: '8px 12px', fontWeight: 'bold' }} onClick={handleDerivative} title={t(language as Lang, 'intDerivative')}>
              d/d{sanitizeVariable(variable)}
            </button>
            <button className="btn" style={{ padding: '8px 12px', fontWeight: 'bold' }} onClick={handleSecondDerivative} title={t(language as Lang, 'intSecondDerivative')} aria-label={t(language as Lang, 'intSecondDerivative')}>
              {t(language as Lang, 'intSecondDerivative')}
            </button>
            <button className="btn" style={{ padding: '8px 12px', fontWeight: 'bold' }} onClick={handleExpand} title={t(language as Lang, 'intExpand')}>
              {t(language as Lang, 'intExpandBtn')}
            </button>
            <button className="btn" style={{ padding: '8px 12px', fontWeight: 'bold' }} onClick={handleSimplify} title={t(language as Lang, 'intSimplify')} aria-label={t(language as Lang, 'intSimplify')}>
              {t(language as Lang, 'intSimplify')}
            </button>
          </div>
        </div>

        <div style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px solid var(--glass-border)', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.8em', color: 'var(--text-muted)', fontWeight: 500 }}>
              {t(language as Lang, 'intHistory')}
            </span>
            <button
              className="win-btn"
              style={{ fontSize: '0.75em', padding: '2px 8px', opacity: history.length === 0 ? 0.5 : 1 }}
              onClick={clearHistory}
              disabled={history.length === 0}
              title={t(language as Lang, 'intClearHistory')}
            >
              {t(language as Lang, 'intClearHistory')}
            </button>
          </div>
          {history.length > 0 ? (
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', maxHeight: '60px', overflowY: 'auto' }} className="custom-scrollbar">
              {history.map((histExpr, idx) => (
                <button
                  key={`${histExpr}-${idx}`}
                  className="win-btn"
                  style={{ padding: '2px 8px', fontFamily: 'monospace', fontSize: '0.8em' }}
                  onClick={() => {
                    setExpr(histExpr);
                    inputRef.current?.focus();
                  }}
                  title={histExpr}
                >
                  {histExpr}
                </button>
              ))}
            </div>
          ) : (
            <div style={{ fontSize: '0.75em', color: 'var(--text-muted)', fontStyle: 'italic' }}>
              —
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className="selectable" style={{ padding: '10px', background: 'var(--status-danger-bg)', color: 'var(--status-danger)', borderRadius: 'var(--radius-md)', border: '1px solid var(--glass-border)', fontSize: '0.9em' }}>
          {error}
        </div>
      )}

      {isNonElementary && (
        <div 
          className="selectable" 
          style={{ 
            padding: '14px 16px', 
            background: 'var(--bg-card)', 
            border: '1px solid var(--accent)', 
            borderRadius: '12px', 
            display: 'flex', 
            flexDirection: 'column', 
            gap: '6px' 
          }}
        >
          <div style={{ fontWeight: 600, color: 'var(--text-main)', fontSize: '0.95em' }}>
            {t(language as Lang, 'intNonElementary')}
          </div>
          <div style={{ fontSize: '0.85em', color: 'var(--text-muted)', lineHeight: '1.4' }}>
            {t(language as Lang, 'intNonElementaryHint')}
          </div>
        </div>
      )}

      {result && (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            <span style={{ fontSize: '0.9em', color: 'var(--text-muted)' }}>
              {resultLabel || t(language as Lang, 'integralsResult')}
            </span>
            {isNumerical && (
              <span style={{ fontSize: '0.82em', color: 'var(--accent)', fontWeight: 500 }}>
                {t(language as Lang, 'intNumericalNote')}
              </span>
            )}
          </div>
          <div style={{ 
            background: 'var(--bg-main)', 
            border: '1px solid var(--accent)', 
            padding: '20px', 
            borderRadius: '12px',
            color: 'var(--text-main)',
            position: 'relative',
            overflowX: 'auto',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: '100px'
          }} className="custom-scrollbar selectable">
            {resultTeX && (
              <div 
                data-testid="integral-result-tex"
                dangerouslySetInnerHTML={{ __html: katex.renderToString(resultTeX, { displayMode: true, throwOnError: false }) }} 
              />
            )}
            <div style={{ position: 'absolute', right: '10px', top: '10px', display: 'flex', gap: '6px' }}>
              <button 
                className="win-btn" 
                onClick={copyRes} 
                title={t(language as Lang, 'copy')} 
                aria-label={t(language as Lang, 'copy')}
                style={{ padding: '4px 8px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              >
                <Copy size={16} />
              </button>
              <button 
                className="win-btn" 
                onClick={copyTeX} 
                title={t(language as Lang, 'intCopyLatex')} 
                aria-label={t(language as Lang, 'intCopyLatex')}
                style={{ padding: '4px 8px', fontSize: '0.8em', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              >
                <Copy size={14} />
                <span>{t(language as Lang, 'intCopyLatex')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
