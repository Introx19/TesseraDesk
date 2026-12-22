import { evaluate, format } from 'mathjs';
import type { Lang } from '../i18n/texts';

const groupIntPart = (intPart: string, sep: string): string =>
  intPart.replace(/\B(?=(\d{3})+(?!\d))/g, sep);

const getSeparator = (lang: Lang): string => (lang === 'ru' ? ' ' : ',');

export const formatExpression = (expr: string, lang: Lang = 'en'): string => {
  const sep = getSeparator(lang);
  const stripped =
    lang === 'ru'
      ? expr.replace(/[ \u00A0]/g, '').replace(/,/g, '.')
      : expr.replace(/,/g, '');
  return stripped.replace(/\b\d+(\.\d+)?\b/g, (match) => {
    const parts = match.split('.');
    parts[0] = groupIntPart(parts[0], sep);
    return parts.join('.');
  });
};

/**
 * Сколько "значимых" символов (без разделителей разрядов) находится левее позиции pos.
 * Нужен, чтобы после автоматической расстановки разделителей вернуть каретку на то же место.
 */
export const significantBefore = (s: string, pos: number, lang: Lang = 'en'): number => {
  const slice = s.slice(0, pos);
  return (lang === 'ru' ? slice.replace(/[ \u00A0]/g, '') : slice.replace(/,/g, '')).length;
};

/**
 * Позиция каретки в отформатированной строке так, чтобы слева от неё
 * стояло ровно `count` значимых символов (разделители разрядов не считаются).
 */
export const caretAfterSignificant = (formatted: string, count: number, lang: Lang = 'en'): number => {
  if (count <= 0) return 0;
  const isSep = (ch: string) => (lang === 'ru' ? ch === ' ' || ch === '\u00A0' : ch === ',');
  let seen = 0;
  for (let i = 0; i < formatted.length; i++) {
    if (!isSep(formatted[i])) seen++;
    if (seen === count) return i + 1;
  }
  return formatted.length;
};

/** Группирует разряды только у "простых" чисел. Экспоненциальную запись, Infinity и т.п. не трогает. */
const groupDigits = (raw: string, lang: Lang = 'en'): string => {
  if (!/^-?\d+(\.\d+)?$/.test(raw)) return raw;
  const [intPart, fracPart] = raw.split('.');
  const grouped = groupIntPart(intPart, getSeparator(lang));
  return fracPart !== undefined ? `${grouped}.${fracPart}` : grouped;
};

const MAX_EXPR_LENGTH = 200;
const MAX_FACTORIAL_OPERAND = 170;
const MAX_EXPONENT = 10000;

const hasUnsafeExpression = (parsedExpr: string): boolean => {
  if (parsedExpr.includes(':')) return true;
  if (/\b(zeros|ones|identity|eye|range|matrix|resize|subset|createUnit|import|evaluate)\s*\(/i.test(parsedExpr)) {
    return true;
  }

  for (const match of parsedExpr.matchAll(/(\d+(?:\.\d+)?)!/g)) {
    const operand = Number(match[1]);
    if (!Number.isInteger(operand) || operand > MAX_FACTORIAL_OPERAND) return true;
  }
  if (/\)\s*!/.test(parsedExpr)) return true;

  for (const match of parsedExpr.matchAll(/\bfactorial\s*\(([^()]+)\)/gi)) {
    const inner = match[1].trim();
    if (!/^\d+$/.test(inner) || Number(inner) > MAX_FACTORIAL_OPERAND) return true;
  }

  if (/\^[^+\-*/]*\^/.test(parsedExpr)) return true;

  for (const match of parsedExpr.matchAll(/\^\s*\(*\s*(\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g)) {
    const exponent = Number(match[1]);
    if (!Number.isFinite(exponent) || exponent > MAX_EXPONENT) return true;
  }

  return false;
};

export const evaluateMath = (
  expr: string,
  isRadians: boolean = true,
  lang: Lang = 'en',
  ansValue?: string
): { rawResult: string; formattedResult: string; isError: boolean } => {
  try {
    if (expr.length > MAX_EXPR_LENGTH) {
      return { rawResult: 'Error', formattedResult: 'Error', isError: true };
    }
    if (!expr.trim()) return { rawResult: '', formattedResult: '', isError: false };

    let parsedExpr = expr;
    const safeAns = ansValue !== undefined && ansValue.trim() !== '' ? ansValue.trim() : '0';
    parsedExpr = parsedExpr.replace(/\bAns\b/gi, `(${safeAns})`);

    parsedExpr =
      lang === 'ru'
        ? parsedExpr.replace(/[ \u00A0]/g, '').replace(/,/g, '.')
        : parsedExpr.replace(/[ \u00A0,]/g, '');
    parsedExpr = parsedExpr.replace(/√/g, 'sqrt');
    parsedExpr = parsedExpr.replace(/π/g, 'pi');
    // Константы подставляем только как отдельные "слова", иначе ломаются cos(), cbrt(), acos() и т.д.
    parsedExpr = parsedExpr.replace(/(?<![A-Za-z_])h(?![A-Za-z_])/g, '(6.62607015e-34)');
    parsedExpr = parsedExpr.replace(/(?<![A-Za-z_])c(?![A-Za-z_])/g, '(299792458)');

    if (hasUnsafeExpression(parsedExpr)) {
      return { rawResult: 'Error', formattedResult: 'Error', isError: true };
    }

    const clampZero = (v: number): number => (Math.abs(v) < 1e-12 ? 0 : v);

    const commonScope: Record<string, (x: unknown) => number> = {
      log: (x: unknown) => {
        const val = Number(x);
        if (val <= 0) throw new Error('Invalid log argument');
        return clampZero(Math.log10(val));
      },
      ln: (x: unknown) => {
        const val = Number(x);
        if (val <= 0) throw new Error('Invalid ln argument');
        return clampZero(Math.log(val));
      },
      abs: (x: unknown) => Math.abs(Number(x)),
      cbrt: (x: unknown) => Math.cbrt(Number(x)),
    };

    const radScope: Record<string, (x: unknown) => number> = {
      ...commonScope,
      sin: (x: unknown) => clampZero(Math.sin(Number(x))),
      cos: (x: unknown) => clampZero(Math.cos(Number(x))),
      tan: (x: unknown) => {
        const rad = Number(x);
        const c = Math.cos(rad);
        if (Math.abs(c) < 1e-12) throw new Error('Undefined tan');
        return clampZero(Math.tan(rad));
      },
      asin: (x: unknown) => {
        const val = Number(x);
        if (val < -1 || val > 1) throw new Error('asin out of domain');
        return clampZero(Math.asin(val));
      },
      acos: (x: unknown) => {
        const val = Number(x);
        if (val < -1 || val > 1) throw new Error('acos out of domain');
        return clampZero(Math.acos(val));
      },
      atan: (x: unknown) => clampZero(Math.atan(Number(x))),
    };

    let scope: Record<string, (x: unknown) => number> = radScope;
    if (!isRadians) {
      scope = {
        ...commonScope,
        sin: (x: unknown) => clampZero((Math.sin((Number(x) * Math.PI) / 180))),
        cos: (x: unknown) => clampZero((Math.cos((Number(x) * Math.PI) / 180))),
        tan: (x: unknown) => {
          const rad = (Number(x) * Math.PI) / 180;
          const c = Math.cos(rad);
          if (Math.abs(c) < 1e-12) throw new Error('Undefined tan');
          return clampZero(Math.tan(rad));
        },
        asin: (x: unknown) => {
          const val = Number(x);
          if (val < -1 || val > 1) throw new Error('asin out of domain');
          return clampZero((Math.asin(val) * 180) / Math.PI);
        },
        acos: (x: unknown) => {
          const val = Number(x);
          if (val < -1 || val > 1) throw new Error('acos out of domain');
          return clampZero((Math.acos(val) * 180) / Math.PI);
        },
        atan: (x: unknown) => clampZero((Math.atan(Number(x)) * 180) / Math.PI),
      };
    }

    const result = evaluate(parsedExpr, scope);
    if (typeof result !== 'number' || !Number.isFinite(result)) {
      throw new Error('Invalid math result');
    }

    // precision: 14 убирает шум вида 0.30000000000000004; lowerExp: -9 не превращает 1e-7 в "0"
    const rawResult = format(result, { precision: 14, lowerExp: -9, upperExp: 15 });
    const formattedResult = groupDigits(rawResult, lang);

    return { rawResult, formattedResult, isError: false };
  } catch {
    // Evaluation error (syntax, undefined trig, NaN, etc.)
    return { rawResult: 'Error', formattedResult: 'Error', isError: true };
  }
};
