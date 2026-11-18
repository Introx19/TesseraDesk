import { describe, it, expect } from 'vitest';
import {
  formatExpression,
  evaluateMath,
  significantBefore,
  caretAfterSignificant,
} from '../src/utils/calcHelpers';

describe('calcHelpers', () => {
  describe('formatExpression', () => {
    it('should format numbers with commas', () => {
      expect(formatExpression('1000')).toBe('1,000');
      expect(formatExpression('1000000')).toBe('1,000,000');
      expect(formatExpression('1000.55')).toBe('1,000.55');
    });

    it('should not add commas to decimal parts', () => {
      expect(formatExpression('1000.12345')).toBe('1,000.12345');
    });

    it('should format complex expressions', () => {
      expect(formatExpression('1000+2000')).toBe('1,000+2,000');
      expect(formatExpression('1000*2')).toBe('1,000*2');
      expect(formatExpression('(1000+500)/2')).toBe('(1,000+500)/2');
    });
    
    it('should strip existing commas before re-formatting', () => {
      expect(formatExpression('1,000,000+1000')).toBe('1,000,000+1,000');
    });
  });

  describe('caret helpers (cursor must not jump when commas appear)', () => {
    it('counts only significant characters left of the caret', () => {
      expect(significantBefore('6889', 4)).toBe(4);
      expect(significantBefore('6,889', 5)).toBe(4);
      expect(significantBefore('1,000', 2)).toBe(1);
      expect(significantBefore('', 0)).toBe(0);
    });

    it('keeps the caret after the typed digit: 6889 -> 6,889|', () => {
      const raw = '6889';
      const formatted = formatExpression(raw);
      expect(formatted).toBe('6,889');
      const caret = caretAfterSignificant(formatted, significantBefore(raw, 4));
      expect(caret).toBe(5); // в конце, а не 6,88|9
    });

    it('keeps the caret in the middle when typing inside a number', () => {
      // "1,000" -> вставили "5" после первой цифры -> "15,000", каретка сразу после "5"
      const raw = '15000';
      const formatted = formatExpression(raw);
      expect(formatted).toBe('15,000');
      expect(caretAfterSignificant(formatted, significantBefore(raw, 2))).toBe(2);
    });

    it('handles edge positions', () => {
      expect(caretAfterSignificant('1,000', 0)).toBe(0);
      expect(caretAfterSignificant('1,000', 1)).toBe(1);
      expect(caretAfterSignificant('1,000', 99)).toBe(5);
      expect(caretAfterSignificant('', 3)).toBe(0);
    });
  });

  describe('evaluateMath', () => {
    it('should calculate simple math correctly', () => {
      const res1 = evaluateMath('2+2', true);
      expect(res1.rawResult).toBe('4');
      expect(res1.formattedResult).toBe('4');
      expect(res1.isError).toBe(false);

      const res2 = evaluateMath('1000*2', true);
      expect(res2.rawResult).toBe('2000');
      expect(res2.formattedResult).toBe('2,000');
    });

    it('should strip commas before evaluating', () => {
      const res = evaluateMath('1,000+2,000', true);
      expect(res.rawResult).toBe('3000');
      expect(res.formattedResult).toBe('3,000');
    });

    it('should handle special constants (pi, c, h, sqrt)', () => {
      const resPi = evaluateMath('π', true);
      expect(Number(resPi.rawResult)).toBeCloseTo(Math.PI, 5);

      const resSqrt = evaluateMath('√(9)', true);
      expect(resSqrt.rawResult).toBe('3');
    });

    it('should substitute c and h only as standalone constants', () => {
      expect(evaluateMath('c', true).rawResult).toBe('299792458');
      expect(evaluateMath('c', true).formattedResult).toBe('299,792,458');
      expect(evaluateMath('2*c', true).rawResult).toBe('599584916');
      expect(Number(evaluateMath('h', true).rawResult)).toBeCloseTo(6.62607015e-34, 40);
    });

    it('should not break functions that contain the letters c or h (cos, cbrt, acos)', () => {
      expect(Number(evaluateMath('cos(0)', true).rawResult)).toBeCloseTo(1, 10);
      expect(evaluateMath('cbrt(27)', true).rawResult).toBe('3');
      expect(Number(evaluateMath('acos(1)', true).rawResult)).toBeCloseTo(0, 10);
      expect(Number(evaluateMath('cos(60)', false).rawResult)).toBeCloseTo(0.5, 10);
    });

    it('should handle trigonometry in radians', () => {
      const res = evaluateMath('sin(pi/2)', true);
      expect(Number(res.rawResult)).toBeCloseTo(1, 5);
    });

    it('should handle trigonometry in degrees', () => {
      const res = evaluateMath('sin(90)', false);
      expect(Number(res.rawResult)).toBeCloseTo(1, 5);
    });

    it('should clamp near-zero DEG trig values to 0 and return Error for undefined tan(90)', () => {
      const sin180 = evaluateMath('sin(180)', false);
      expect(sin180.isError).toBe(false);
      expect(sin180.rawResult).toBe('0');
      expect(sin180.formattedResult).toBe('0');

      const cos90 = evaluateMath('cos(90)', false);
      expect(cos90.isError).toBe(false);
      expect(cos90.rawResult).toBe('0');
      expect(cos90.formattedResult).toBe('0');

      const tan90 = evaluateMath('tan(90)', false);
      expect(tan90.isError).toBe(true);
      expect(tan90.rawResult).toBe('Error');
      expect(tan90.formattedResult).toBe('Error');

      const tan270 = evaluateMath('tan(270)', false);
      expect(tan270.isError).toBe(true);
      expect(tan270.rawResult).toBe('Error');
    });

    it('should not show tiny results as 0', () => {
      const resRad = evaluateMath('1/10000000', true);
      expect(resRad.isError).toBe(false);
      expect(resRad.formattedResult).not.toBe('0');
      expect(resRad.rawResult).toBe('0.0000001');
      expect(Number(resRad.rawResult)).toBeCloseTo(1e-7, 12);

      const resDeg = evaluateMath('1/10000000', false);
      expect(resDeg.isError).toBe(false);
      expect(resDeg.formattedResult).not.toBe('0');
      expect(resDeg.rawResult).toBe('0.0000001');
      expect(Number(resDeg.rawResult)).toBeCloseTo(1e-7, 12);
    });

    it('should reject heavy or DoS expressions before evaluation', () => {
      expect(evaluateMath('999999!', true)).toEqual({
        rawResult: 'Error',
        formattedResult: 'Error',
        isError: true,
      });
      expect(evaluateMath('3.5!', true)).toEqual({
        rawResult: 'Error',
        formattedResult: 'Error',
        isError: true,
      });
      expect(evaluateMath('1:1000000', true)).toEqual({
        rawResult: 'Error',
        formattedResult: 'Error',
        isError: true,
      });
      expect(evaluateMath('10^10^10', true)).toEqual({
        rawResult: 'Error',
        formattedResult: 'Error',
        isError: true,
      });
      expect(evaluateMath('2^10001', true)).toEqual({
        rawResult: 'Error',
        formattedResult: 'Error',
        isError: true,
      });

      const longExpr = '1+'.repeat(124) + '1';
      expect(longExpr.length).toBeGreaterThan(200);
      expect(evaluateMath(longExpr, true)).toEqual({
        rawResult: 'Error',
        formattedResult: 'Error',
        isError: true,
      });

      // Legitimate factorial <= 170 and separate non-chained exponents remain allowed
      expect(evaluateMath('5!', true).rawResult).toBe('120');
      expect(evaluateMath('2^3 + 3^2', true).rawResult).toBe('17');
    });

    it('should hide floating point noise', () => {
      expect(evaluateMath('0.1+0.2', true).rawResult).toBe('0.3');
      expect(evaluateMath('0.1+0.2', true).formattedResult).toBe('0.3');
    });

    it('should keep the sign and group big negative numbers', () => {
      expect(evaluateMath('0-1234567', true).formattedResult).toBe('-1,234,567');
    });

    it('should return error for invalid expressions', () => {
      const res = evaluateMath('2+/2', true);
      expect(res.isError).toBe(true);
      expect(res.rawResult).toBe('Error');
    });

    it('should return error for undefined results like 0/0', () => {
      const res = evaluateMath('0/0', true);
      expect(res.isError).toBe(true);
    });

    it('should handle empty or whitespace expressions', () => {
      const res = evaluateMath('   ', true);
      expect(res.isError).toBe(false);
      expect(res.rawResult).toBe('');
    });

    it('uses space thousands grouping in ru locale and accepts both comma and dot decimals (Л9)', () => {
      expect(formatExpression('6889', 'ru')).toBe('6 889');
      expect(formatExpression('1000,55', 'ru')).toBe('1 000.55');
      expect(significantBefore('6 889', 5, 'ru')).toBe(4);
      expect(caretAfterSignificant('6 889', 4, 'ru')).toBe(5);

      const res = evaluateMath('1 000,5 + 2 000.25', true, 'ru');
      expect(res.isError).toBe(false);
      expect(res.rawResult).toBe('3000.75');
      expect(res.formattedResult).toBe('3 000.75');
    });

    it('computes scientific logarithms: log(100)=2 and ln(e)=1', () => {
      const logRes = evaluateMath('log(100)', true);
      expect(logRes.isError).toBe(false);
      expect(logRes.rawResult).toBe('2');

      const logDeg = evaluateMath('log(100)', false);
      expect(logDeg.isError).toBe(false);
      expect(logDeg.rawResult).toBe('2');

      const lnRes = evaluateMath('ln(e)', true);
      expect(lnRes.isError).toBe(false);
      expect(lnRes.rawResult).toBe('1');

      const lnDeg = evaluateMath('ln(e)', false);
      expect(lnDeg.isError).toBe(false);
      expect(lnDeg.rawResult).toBe('1');

      expect(evaluateMath('log(0)', true).isError).toBe(true);
      expect(evaluateMath('ln(-1)', true).isError).toBe(true);
    });

    it('computes abs(-42)=42 in both RAD and DEG modes', () => {
      const absRad = evaluateMath('abs(-42)', true);
      expect(absRad.isError).toBe(false);
      expect(absRad.rawResult).toBe('42');

      const absDeg = evaluateMath('abs(-42)', false);
      expect(absDeg.isError).toBe(false);
      expect(absDeg.rawResult).toBe('42');
    });

    it('supports percentage expressions', () => {
      const addPercent = evaluateMath('200+10%', true);
      expect(addPercent.isError).toBe(false);
      expect(addPercent.rawResult).toBe('220');

      const subPercent = evaluateMath('200-10%', true);
      expect(subPercent.isError).toBe(false);
      expect(subPercent.rawResult).toBe('180');

      const mulPercent = evaluateMath('200*10%', true);
      expect(mulPercent.isError).toBe(false);
      expect(mulPercent.rawResult).toBe('20');

      const standalone = evaluateMath('50%', true);
      expect(standalone.isError).toBe(false);
      expect(standalone.rawResult).toBe('0.5');
    });

    it('supports Ans substitution with default 0 and custom ansValue', () => {
      const defaultAns = evaluateMath('Ans', true);
      expect(defaultAns.isError).toBe(false);
      expect(defaultAns.rawResult).toBe('0');

      const ansPlus = evaluateMath('Ans+5', true, 'en', '10');
      expect(ansPlus.isError).toBe(false);
      expect(ansPlus.rawResult).toBe('15');

      const ansMul = evaluateMath('Ans*2', true, 'en', '21');
      expect(ansMul.isError).toBe(false);
      expect(ansMul.rawResult).toBe('42');

      const ansWithSep = evaluateMath('Ans+100', true, 'en', '1,000');
      expect(ansWithSep.isError).toBe(false);
      expect(ansWithSep.rawResult).toBe('1100');

      const ansRu = evaluateMath('Ans + 1 000', true, 'ru', '1 000');
      expect(ansRu.isError).toBe(false);
      expect(ansRu.rawResult).toBe('2000');
    });

    it('ensures abs, log, ln, asin, acos, atan, sin, cos, tan, cbrt work cleanly in both RAD and DEG modes', () => {
      // DEG mode
      expect(evaluateMath('sin(90)', false).rawResult).toBe('1');
      expect(evaluateMath('cos(0)', false).rawResult).toBe('1');
      expect(evaluateMath('tan(45)', false).rawResult).toBe('1');
      expect(evaluateMath('asin(1)', false).rawResult).toBe('90');
      expect(evaluateMath('acos(1)', false).rawResult).toBe('0');
      expect(evaluateMath('atan(1)', false).rawResult).toBe('45');
      expect(evaluateMath('cbrt(27)', false).rawResult).toBe('3');
      expect(evaluateMath('cbrt(-8)', false).rawResult).toBe('-2');

      // RAD mode
      expect(Number(evaluateMath('sin(pi/2)', true).rawResult)).toBeCloseTo(1, 5);
      expect(Number(evaluateMath('cos(0)', true).rawResult)).toBeCloseTo(1, 5);
      expect(Number(evaluateMath('tan(0)', true).rawResult)).toBeCloseTo(0, 5);
      expect(Number(evaluateMath('asin(1)', true).rawResult)).toBeCloseTo(Math.PI / 2, 5);
      expect(Number(evaluateMath('acos(1)', true).rawResult)).toBeCloseTo(0, 5);
      expect(Number(evaluateMath('atan(1)', true).rawResult)).toBeCloseTo(Math.PI / 4, 5);
      expect(evaluateMath('cbrt(27)', true).rawResult).toBe('3');
      expect(evaluateMath('cbrt(-8)', true).rawResult).toBe('-2');
    });
  });
});
