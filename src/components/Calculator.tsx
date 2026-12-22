import { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { useWindowSize } from '../hooks/useWindowSize';
import { Settings2, History, Copy, Check, Trash2 } from 'lucide-react';
import { t, type Lang } from '../i18n/texts';
import { useSettings } from '../contexts/SettingsContext';
import { formatExpression, evaluateMath, significantBefore, caretAfterSignificant } from '../utils/calcHelpers';

export default function Calculator({ visible = true }: { visible?: boolean } = {}) {
  const { isXs, isSm, width } = useWindowSize();
  const { language } = useSettings();
  const lang: Lang = language === 'ru' ? 'ru' : 'en';
  const [prevLang, setPrevLang] = useState<Lang>(lang);
  const [display, setDisplay] = useState('0');
  if (prevLang !== lang) {
    setPrevLang(lang);
    if (display !== 'Error') {
      const normalized = prevLang === 'ru' ? display.replace(/[ \u00A0]/g, '') : display.replace(/,/g, '');
      setDisplay(formatExpression(normalized, lang));
    }
  }
  const [isScientific, setIsScientific] = useState(() => localStorage.getItem('calc-mode') === 'sci');
  const [history, setHistory] = useState<string[]>(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem('calc-history') || '[]');
      return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
    } catch {
      return [];
    }
  });
  const [showHistory, setShowHistory] = useState(false);
  const [isRadians, setIsRadians] = useState(() => localStorage.getItem('calc-radians') !== 'false');
  const [justCalculated, setJustCalculated] = useState(false);
  const [lastAns, setLastAns] = useState('0');
  const [memory, setMemory] = useState<number | null>(null);
  const [isSecondFn, setIsSecondFn] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    try { localStorage.setItem('calc-mode', isScientific ? 'sci' : 'std'); } catch { /* ignore storage errors */ }
  }, [isScientific]);

  useEffect(() => {
    try { localStorage.setItem('calc-radians', String(isRadians)); } catch { /* ignore storage errors */ }
  }, [isRadians]);

  useEffect(() => {
    try { localStorage.setItem('calc-history', JSON.stringify(history)); } catch { /* ignore storage errors */ }
  }, [history]);

  const inputRef = useRef<HTMLInputElement>(null);
  // Куда нужно поставить каретку после следующего рендера (позиция уже в ОТФОРМАТИРОВАННОЙ строке)
  const caretRef = useRef<number | null>(null);

  // Единая точка записи нового значения: форматируем разделителями разрядов (пробел для ru, запятая для en) и сохраняем позицию каретки.
  // Позицию считаем по "значимым" символам (без разделителей), поэтому появление разделителя каретку не сдвигает.
  const commit = (raw: string, caretInRaw: number) => {
    const formatted = formatExpression(raw, lang);
    caretRef.current = caretAfterSignificant(formatted, significantBefore(raw, caretInRaw, lang), lang);
    setDisplay(formatted);
  };

  // Без массива зависимостей: выполняется после каждого рендера, но работает только если есть отложенная позиция
  useLayoutEffect(() => {
    if (caretRef.current !== null && inputRef.current) {
      inputRef.current.setSelectionRange(caretRef.current, caretRef.current);
      inputRef.current.focus();
      caretRef.current = null;
    }
  });

  const appendNum = (num: string) => {
    // Всё, что начинается с оператора (+ - * / ^, а также ^2, ^3 и постфиксные ! %) продолжает текущее выражение
    const isOperator = /^[/*+\-^]/.test(num) || num === '!' || num === '%';

    if (justCalculated) {
      setJustCalculated(false);
      // После "=": оператор продолжает результат, всё остальное начинает новое выражение
      const raw = isOperator ? display + num : num;
      commit(raw, raw.length);
      return;
    }

    if (display === 'Error' || (display === '0' && !isOperator && num !== '.')) {
      commit(num, num.length);
      return;
    }

    // На нулевом экране оператор и точка дописываются после нуля, независимо от положения каретки
    if (display === '0') {
      commit(display + num, display.length + num.length);
      return;
    }

    const input = inputRef.current;
    const start = input?.selectionStart ?? display.length;
    const end = input?.selectionEnd ?? start;
    commit(display.slice(0, start) + num + display.slice(end), start + num.length);
  };

  const backspace = () => {
    if (display === 'Error') {
      setDisplay('0');
      return;
    }
    const input = inputRef.current;
    let start = input?.selectionStart ?? display.length;
    const end = input?.selectionEnd ?? start;

    if (start === end) {
      if (start === 0) return;
      // Слева разделитель разрядов: удаляем цифру перед ним (сам разделитель пересчитается при форматировании)
      const isSep = lang === 'ru'
        ? display[start - 1] === ' ' || display[start - 1] === '\u00A0'
        : display[start - 1] === ',';
      start -= isSep ? 2 : 1;
      if (start < 0) start = 0;
    }

    const raw = display.slice(0, start) + display.slice(end);
    const hasSignificant = lang === 'ru' ? raw.replace(/[ \u00A0]/g, '') : raw.replace(/,/g, '');
    if (!hasSignificant) {
      setDisplay('0');
      return;
    }
    commit(raw, start);
  };

  const toggleSign = () => {
    if (display === 'Error') {
      setDisplay('0');
      return;
    }
    if (display === '0') return;

    if (justCalculated) {
      setJustCalculated(false);
    }

    const isWrappedNeg = (s: string): boolean => {
      if (!s.startsWith('-(') || !s.endsWith(')')) return false;
      let depth = 0;
      for (let i = 1; i < s.length; i++) {
        if (s[i] === '(') depth++;
        else if (s[i] === ')') {
          depth--;
          if (depth === 0) return i === s.length - 1;
        }
      }
      return false;
    };

    const stripped = lang === 'ru' ? display.replace(/[ \u00A0]/g, '') : display.replace(/,/g, '');
    if (isWrappedNeg(stripped)) {
      const inner = stripped.slice(2, -1);
      commit(inner, inner.length);
    } else if (/^-\d+(\.\d+)?$/.test(stripped)) {
      const inner = stripped.slice(1);
      commit(inner, inner.length);
    } else if (/^\d+(\.\d+)?$/.test(stripped)) {
      commit('-' + stripped, stripped.length + 1);
    } else {
      commit('-(' + stripped + ')', stripped.length + 3);
    }
  };

  const calculate = () => {
    if (!display.trim()) return;
    const { rawResult, formattedResult, isError } = evaluateMath(display, isRadians, lang, lastAns);

    if (isError) {
      setDisplay('Error');
    } else {
      setLastAns(rawResult);
      setHistory(prev => [`${display} = ${formattedResult}`, ...prev].slice(0, 10));
      if (document.activeElement === inputRef.current) {
        caretRef.current = formattedResult.length;
      }
      setDisplay(formattedResult);
      setJustCalculated(true);
    }
  };

  const clear = () => {
    setDisplay('0');
    setJustCalculated(false);
  };

  const handleCopy = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(display);
      }
    } catch {
      // fallback
    }
    setCopied(true);
    if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
    copyTimeoutRef.current = setTimeout(() => {
      setCopied(false);
    }, 2000);
  };

  // Глобальный обработчик регистрируется один раз, поэтому обращается к актуальным функциям через ref
  // (иначе он вечно видел бы display === '0' и justCalculated === false из первого рендера)
  const api = useRef({ appendNum, calculate, clear, backspace });
  // Калькулятор остаётся в памяти, когда его вкладка скрыта, поэтому клавиши нужно обрабатывать только пока он виден
  const visibleRef = useRef(visible);
  useEffect(() => {
    api.current = { appendNum, calculate, clear, backspace };
    visibleRef.current = visible;
  });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Клавиши обрабатываем только пока вкладка видна, фокус не в поле ввода и не нажата комбинация (Ctrl+C не должна очищать экран)
      if (!visibleRef.current || e.ctrlKey || e.metaKey || e.altKey) return;
      const active = document.activeElement as HTMLElement | null;
      if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT' || active.isContentEditable || !!active.closest('[contenteditable=""], [contenteditable="true"]'))) return;

      const validKeys = ['0','1','2','3','4','5','6','7','8','9','/','*','-','+','.','(',')','^','%', '!'];
      if (validKeys.includes(e.key)) {
        api.current.appendNum(e.key);
      } else if (e.key === ',') {
        api.current.appendNum('.');
      } else if (e.key === 'Enter' || e.key === '=') {
        e.preventDefault();
        api.current.calculate();
      } else if (e.key === 'Escape' || e.key === 'c' || e.key === 'C') {
        api.current.clear();
      } else if (e.key === 'Backspace') {
        api.current.backspace();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const fontSize = Math.max(1.2, Math.min(2, width * 0.06)) + 'rem';

  if (isXs) {
    return (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', padding: '8px' }}>
        <div className="selectable" style={{ fontSize: fontSize, fontWeight: 700, fontFamily: 'monospace', color: 'var(--accent)', textAlign: 'right', width: '100%', overflow: 'hidden', whiteSpace: 'nowrap' }}>
          {display}
        </div>
      </div>
    );
  }

  return (
    <div className="panel" style={{ width: '100%', height: '100%', margin: '0 auto', gap: isSm ? '6px' : '15px', padding: isSm ? '4px' : undefined, display: 'flex', flexDirection: 'column' }}>
      {!isSm && (
        <div className="panel-header">
          <h2>{t(language as Lang, 'calc')}</h2>
          <div style={{ display: 'flex', gap: '5px' }}>
            <button
              className="btn"
              title={copied ? t(lang, 'calcCopied') : t(lang, 'calcCopyResult')}
              aria-label={copied ? t(lang, 'calcCopied') : t(lang, 'calcCopyResult')}
              onClick={handleCopy}
              style={{ padding: '6px' }}
            >
              {copied ? <Check size={16} /> : <Copy size={16} />}
            </button>
            <button 
              className={`btn ${showHistory ? 'btn-primary' : ''}`}
              title={t(language as Lang, 'calcHistory')}
              aria-label={t(language as Lang, 'calcHistory')}
              onClick={() => setShowHistory(!showHistory)}
              style={{ padding: '6px' }}
            >
              <History size={16} />
            </button>
            {isScientific && (
              <button 
                className="btn"
                onClick={() => setIsRadians(!isRadians)}
                style={{ padding: '6px 10px', fontSize: '0.8em', fontWeight: 'bold' }}
              >
                {isRadians ? 'RAD' : 'DEG'}
              </button>
            )}
            <button 
              className={`btn ${isScientific ? 'btn-primary' : ''}`}
              title={t(language as Lang, 'scientificMode')}
              aria-label={t(language as Lang, 'scientificMode')}
              onClick={() => setIsScientific(!isScientific)}
              style={{ padding: '6px' }}
            >
              <Settings2 size={16} />
            </button>
          </div>
        </div>
      )}

      <div style={{ 
        background: 'var(--bg-card)', 
        border: '1px solid var(--glass-border)',
        boxShadow: 'inset 0 1px 3px rgba(0, 0, 0, 0.06)',
        padding: isSm ? '8px' : '15px', 
        borderRadius: '8px', 
        marginBottom: isSm ? '4px' : '10px',
        display: 'flex'
      }}>
        <input
          ref={inputRef}
          type="text"
          className="selectable"
          value={display}
          onChange={(e) => {
            setJustCalculated(false);
            // Если на экране было "Error", набранный символ заменяет его, а не дописывается к слову
            const rawFull = e.target.value;
            const rawNoErr = rawFull.replace(/^Error/, '');
            const raw = lang === 'ru' ? rawNoErr.replace(/,/g, '.') : rawNoErr;
            const caret = (e.target.selectionStart ?? raw.length) - (rawFull.length - raw.length);
            commit(raw, Math.max(0, caret));
          }}
          onKeyDown={(e) => {
             if (e.key === 'Enter' || e.key === '=') {
               e.preventDefault();
               calculate();
             } else if (e.key === 'Escape') {
               e.preventDefault();
               clear();
             } else if (e.key === 'Backspace') {
               // Свой Backspace: корректно удаляет цифру, если слева стоит запятая-разделитель
               e.preventDefault();
               backspace();
             }
          }}
          style={{
            width: '100%',
            background: 'transparent',
            border: 'none',
            textAlign: 'right',
            fontSize: fontSize,
            color: 'var(--accent)',
            fontFamily: 'monospace',
            fontWeight: 700,
            outline: 'none'
          }}
        />
      </div>

      {showHistory ? (
        <div className="custom-scrollbar selectable" style={{ flex: 1, background: 'var(--bg-card)', borderRadius: '8px', padding: '10px', overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <span style={{ fontWeight: 600, fontSize: '0.9em' }}>{t(lang, 'calcHistory')}</span>
            {history.length > 0 && (
              <button
                className="btn"
                title={t(lang, 'calcClearHistory')}
                aria-label={t(lang, 'calcClearHistory')}
                onClick={() => setHistory([])}
                style={{ padding: '4px 8px', fontSize: '0.8em', display: 'flex', alignItems: 'center', gap: '4px' }}
              >
                <Trash2 size={13} />
                <span>{t(lang, 'calcClearHistory')}</span>
              </button>
            )}
          </div>
          {history.length === 0 && (
            <div style={{ color: 'var(--text-muted)', textAlign: 'center', marginTop: '20px' }}>
              {t(language as Lang, 'calcHistoryEmpty')}
            </div>
          )}
          {history.map((item, i) => (
            <div
              key={i}
              className="selectable"
              style={{
                padding: '8px 5px',
                borderBottom: '1px solid var(--glass-border)',
                cursor: 'pointer',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontFamily: 'monospace',
                fontSize: '1.1em'
              }}
              onClick={() => {
                const parts = item.split(' = ');
                if (parts.length < 2) return;
                const val = parts[parts.length - 1].trim();
                if (!val) return;
                const normalized = val.replace(/[ ,\u00A0]/g, '');
                setDisplay(formatExpression(normalized, lang));
                setJustCalculated(true);
                setShowHistory(false);
              }}
            >
              <button
                className="btn"
                title={t(lang, 'remove')}
                aria-label={t(lang, 'remove')}
                onClick={(e) => {
                  e.stopPropagation();
                  setHistory((prev) => prev.filter((_, idx) => idx !== i));
                }}
                style={{ padding: '4px', border: 'none', background: 'transparent', opacity: 0.7 }}
              >
                <Trash2 size={14} />
              </button>
              <span>{item}</span>
            </div>
          ))}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: isSm ? '4px' : '8px', flex: 1 }}>
          {/* Memory Bar in Scientific mode */}
          {isScientific && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: isSm ? '4px' : '8px' }}>
              <button
                className="btn"
                title={t(lang, 'calcMemoryClear')}
                onClick={() => setMemory(null)}
                style={{ padding: isSm ? '4px' : '6px', fontSize: '0.85em', fontWeight: 600, opacity: memory !== null ? 1 : 0.6 }}
              >
                MC
              </button>
              <button
                className="btn"
                title={t(lang, 'calcMemoryRecall')}
                onClick={() => {
                  if (memory !== null) {
                    const memStr = String(memory);
                    if (justCalculated || display === '0' || display === 'Error') {
                      setJustCalculated(false);
                      commit(memStr, memStr.length);
                    } else {
                      appendNum(memStr);
                    }
                  }
                }}
                style={{ padding: isSm ? '4px' : '6px', fontSize: '0.85em', fontWeight: 600, opacity: memory !== null ? 1 : 0.6 }}
              >
                MR
              </button>
              <button
                className="btn"
                title={t(lang, 'calcMemoryAdd')}
                onClick={() => {
                  const res = evaluateMath(display, isRadians, lang, lastAns);
                  if (!res.isError && res.rawResult !== '') {
                    const val = Number(res.rawResult);
                    if (Number.isFinite(val)) {
                      setMemory((prev) => (prev ?? 0) + val);
                    }
                  }
                }}
                style={{ padding: isSm ? '4px' : '6px', fontSize: '0.85em', fontWeight: 600 }}
              >
                M+
              </button>
              <button
                className="btn"
                title={t(lang, 'calcMemorySub')}
                onClick={() => {
                  const res = evaluateMath(display, isRadians, lang, lastAns);
                  if (!res.isError && res.rawResult !== '') {
                    const val = Number(res.rawResult);
                    if (Number.isFinite(val)) {
                      setMemory((prev) => (prev ?? 0) - val);
                    }
                  }
                }}
                style={{ padding: isSm ? '4px' : '6px', fontSize: '0.85em', fontWeight: 600 }}
              >
                M-
              </button>
            </div>
          )}

          <div style={{ display: 'flex', gap: '10px', flex: 1 }}>
            {/* Scientific panel */}
            {isScientific && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gridTemplateRows: 'repeat(6, 1fr)', gap: isSm ? '4px' : '8px', flex: 1.4 }}>
                {/* Row 1 */}
                <button
                  className={`btn ${isSecondFn ? 'btn-primary' : ''}`}
                  style={{ padding: '0', fontSize: '0.9em', width: '100%', height: '100%' }}
                  onClick={() => setIsSecondFn(!isSecondFn)}
                  title={t(lang, 'calcSecondFn')}
                >
                  2nd
                </button>
                <button
                  className="btn"
                  style={{ padding: '0', fontSize: '0.9em', width: '100%', height: '100%' }}
                  onClick={() => appendNum('abs(')}
                >
                  |x|
                </button>
                <button
                  className="btn"
                  style={{ padding: '0', fontSize: '0.9em', width: '100%', height: '100%' }}
                  onClick={() => appendNum('1/(')}
                >
                  1/x
                </button>

                {/* Row 2 */}
                <button
                  className="btn"
                  style={{ padding: '0', fontSize: '0.9em', width: '100%', height: '100%' }}
                  onClick={() => appendNum(isSecondFn ? 'asin(' : 'sin(')}
                >
                  {isSecondFn ? 'asin' : 'sin'}
                </button>
                <button
                  className="btn"
                  style={{ padding: '0', fontSize: '0.9em', width: '100%', height: '100%' }}
                  onClick={() => appendNum(isSecondFn ? 'acos(' : 'cos(')}
                >
                  {isSecondFn ? 'acos' : 'cos'}
                </button>
                <button
                  className="btn"
                  style={{ padding: '0', fontSize: '0.9em', width: '100%', height: '100%' }}
                  onClick={() => appendNum(isSecondFn ? 'atan(' : 'tan(')}
                >
                  {isSecondFn ? 'atan' : 'tan'}
                </button>

                {/* Row 3 */}
                <button
                  className="btn"
                  style={{ padding: '0', fontSize: '0.9em', width: '100%', height: '100%' }}
                  onClick={() => appendNum('ln(')}
                >
                  ln
                </button>
                <button
                  className="btn"
                  style={{ padding: '0', fontSize: '0.9em', width: '100%', height: '100%' }}
                  onClick={() => appendNum('log(')}
                >
                  log
                </button>
                <button
                  className="btn"
                  style={{ padding: '0', fontSize: '0.9em', width: '100%', height: '100%' }}
                  onClick={() => appendNum('!')}
                >
                  n!
                </button>

                {/* Row 4 */}
                <button
                  className="btn"
                  style={{ padding: '0', fontSize: '0.9em', width: '100%', height: '100%' }}
                  onClick={() => appendNum('e^')}
                >
                  e^
                </button>
                <button
                  className="btn"
                  style={{ padding: '0', fontSize: '0.9em', width: '100%', height: '100%' }}
                  onClick={() => appendNum('10^')}
                >
                  10^
                </button>
                <button
                  className="btn"
                  style={{ padding: '0', fontSize: '0.9em', width: '100%', height: '100%' }}
                  onClick={() => appendNum('%')}
                >
                  %
                </button>

                {/* Row 5 */}
                <button
                  className="btn"
                  style={{ padding: '0', fontSize: '0.9em', width: '100%', height: '100%' }}
                  onClick={() => appendNum('π')}
                >
                  π
                </button>
                <button
                  className="btn"
                  style={{ padding: '0', fontSize: '0.9em', width: '100%', height: '100%' }}
                  onClick={() => appendNum('e')}
                >
                  e
                </button>
                <button
                  className="btn"
                  style={{ padding: '0', fontSize: '0.9em', width: '100%', height: '100%' }}
                  onClick={() => appendNum('Ans')}
                >
                  Ans
                </button>

                {/* Row 6 */}
                <button
                  className="btn"
                  style={{ padding: '0', fontSize: '0.9em', width: '100%', height: '100%' }}
                  onClick={() => appendNum('h')}
                  title={t(language as Lang, 'calcPlanckConst')}
                >
                  h
                </button>
                <button
                  className="btn"
                  style={{ padding: '0', fontSize: '0.9em', width: '100%', height: '100%' }}
                  onClick={() => appendNum('c')}
                  title={t(language as Lang, 'calcSpeedOfLight')}
                >
                  c
                </button>
                <button
                  className="btn"
                  style={{ padding: '0', fontSize: '0.9em', width: '100%', height: '100%' }}
                  onClick={toggleSign}
                >
                  ±
                </button>
              </div>
            )}

            {/* Numpad */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gridTemplateRows: 'repeat(6, 1fr)', gap: isSm ? '4px' : '8px', flex: isScientific ? 2 : 1 }}>
              {['C', '(', ')', '←'].map(btn => (
                <button key={btn} className={`btn ${btn === 'C' || btn === '←' ? 'btn-primary' : ''}`} style={{ padding: '0', width: '100%', height: '100%', fontSize: '1.2em' }} onClick={() => {
                  if (btn === 'C') clear();
                  else if (btn === '←') backspace();
                  else appendNum(btn);
                }}>{btn}</button>
              ))}
              {['√', 'x²', 'x³', '^'].map(btn => (
                <button key={btn} className="btn" style={{ padding: '0', width: '100%', height: '100%', fontSize: '1.2em' }} onClick={() => {
                  if (btn === '√') appendNum('√(');
                  else if (btn === 'x²') appendNum('^2');
                  else if (btn === 'x³') appendNum('^3');
                  else appendNum('^');
                }}>{btn}</button>
              ))}
              {['7', '8', '9', '/'].map(btn => <button key={btn} className="btn" style={{ padding: '0', width: '100%', height: '100%', fontSize: '1.2em' }} onClick={() => appendNum(btn)}>{btn}</button>)}
              {['4', '5', '6', '*'].map(btn => <button key={btn} className="btn" style={{ padding: '0', width: '100%', height: '100%', fontSize: '1.2em' }} onClick={() => appendNum(btn)}>{btn}</button>)}
              {['1', '2', '3', '-'].map(btn => <button key={btn} className="btn" style={{ padding: '0', width: '100%', height: '100%', fontSize: '1.2em' }} onClick={() => appendNum(btn)}>{btn}</button>)}
              {['0', '.', '+', '='].map(btn => (
                <button key={btn} className={`btn ${btn === '=' ? 'btn-primary' : ''}`} style={{ padding: '0', width: '100%', height: '100%', fontSize: '1.2em' }} onClick={() => {
                   if (btn === '=') calculate();
                   else appendNum(btn);
                }}>{btn}</button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
