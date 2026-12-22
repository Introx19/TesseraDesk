import { compile, type EvalFunction } from 'mathjs';
import nerdamer from 'nerdamer';
import 'nerdamer/Algebra';
import 'nerdamer/Calculus';
import 'nerdamer/Solve';
import 'nerdamer/Extra';

export interface InequalityInfo {
  cleanExpr: string;
  relation: '>' | '<' | '>=' | '<=' | '=';
  isStrict: boolean;
  isInequality: boolean;
}

export interface AnalysisResult {
  yInt?: string;
  roots?: string[];
  extrema?: string[];
  mins?: string[];
  maxs?: string[];
  intersections?: string[];
  intersectionsTex?: string[];
  intersectionsNum?: { x: number; y: number }[];
  error?: string;
}

export interface EquationConfig {
  id: string;
  expr: string;
  color: string;
  showAnalysis?: boolean;
  showIntegral?: boolean;
  integralFrom?: string;
  integralTo?: string;
}

export interface CompiledEquation extends EquationConfig {
  error?: string;
  compiled?: EvalFunction | null;
  analysis?: AnalysisResult;
  inequality?: InequalityInfo;
}

export interface HoverPos {
  px: number;
  py: number;
  text: string;
  color: string;
}

export interface HoverTangent {
  x: number;
  y: number;
  slope: number;
  color: string;
}

export interface TableRow {
  x: number;
  y: string;
  color: string;
}

export const COLORS = [
  '#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4'
];

export const MAX_GRAPH_EXPR_LEN = 200;
export const DEFAULT_EQUATIONS: EquationConfig[] = [{ id: '1', expr: 'x^2 - 4', color: '#ef4444' }];

const EXCLUDED_MATH_TOKENS = new Set([
  'x', 'y', 'e', 'i', 'pi',
  'sin', 'cos', 'tan', 'cot', 'sec', 'csc',
  'asin', 'acos', 'atan', 'atan2',
  'sinh', 'cosh', 'tanh', 'coth', 'sech', 'csch',
  'asinh', 'acosh', 'atanh',
  'log', 'ln', 'log10', 'log2', 'exp',
  'abs', 'sqrt', 'cbrt', 'sign', 'round', 'floor', 'ceil', 'trunc',
  'min', 'max', 'mod'
]);

export function extractParameters(expressions: string[]): string[] {
  const params = new Set<string>();

  for (const raw of expressions) {
    if (!raw || typeof raw !== 'string') continue;
    const cleaned = raw.replace(/^\s*(?:y\s*)?(?:>=|<=|>|<|=)\s*/i, '');
    const tokens = cleaned.match(/[a-zA-Z]+/g) || [];
    for (const token of tokens) {
      const lower = token.toLowerCase();
      if (lower.length === 1 && /^[a-z]$/.test(lower) && !EXCLUDED_MATH_TOKENS.has(lower)) {
        params.add(lower);
      }
    }
  }

  return Array.from(params).sort();
}

export function parseInequality(rawExpr: string): InequalityInfo {
  if (!rawExpr || typeof rawExpr !== 'string') {
    return { cleanExpr: '', relation: '=', isStrict: false, isInequality: false };
  }
  const trimmed = rawExpr.trim();
  const match = trimmed.match(/^(?:y\s*)?(>=|<=|>|<|=)\s*(.+)$/i);
  if (match) {
    const rel = match[1] as '>' | '<' | '>=' | '<=' | '=';
    if (rel === '=') {
      return { cleanExpr: match[2].trim(), relation: '=', isStrict: false, isInequality: false };
    }
    const isStrict = rel === '>' || rel === '<';
    return { cleanExpr: match[2].trim(), relation: rel, isStrict, isInequality: true };
  }
  return { cleanExpr: trimmed, relation: '=', isStrict: false, isInequality: false };
}

export function computeSimpsonIntegral(
  fn: (x: number) => number,
  a: number,
  b: number,
  n: number = 100
): number {
  if (isNaN(a) || isNaN(b) || !isFinite(a) || !isFinite(b)) return 0;
  if (a === b) return 0;

  let sign = 1;
  let lower = a;
  let upper = b;
  if (a > b) {
    sign = -1;
    lower = b;
    upper = a;
  }

  const steps = n % 2 === 0 ? n : n + 1;
  const h = (upper - lower) / steps;

  const y0 = fn(lower);
  const yn = fn(upper);
  if (typeof y0 !== 'number' || typeof yn !== 'number' || !Number.isFinite(y0) || !Number.isFinite(yn)) return 0;

  let sum = y0 + yn;

  for (let i = 1; i < steps; i++) {
    const x = lower + i * h;
    const y = fn(x);
    if (typeof y !== 'number' || !Number.isFinite(y)) continue;
    sum += (i % 2 === 1 ? 4 : 2) * y;
  }

  const result = sign * (h / 3) * sum;
  return Number.isFinite(result) ? result : 0;
}

export function colorToRgba(color: string, alpha: number): string {
  if (!color) return `rgba(255, 255, 255, ${alpha})`;
  if (color.startsWith('#')) {
    let hex = color.slice(1);
    if (hex.length === 3) {
      hex = hex.split('').map(c => c + c).join('');
    }
    const num = parseInt(hex, 16);
    if (!isNaN(num)) {
      const r = (num >> 16) & 255;
      const g = (num >> 8) & 255;
      const b = num & 255;
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }
  if (color.startsWith('rgb')) {
    return color.replace(/rgb\((.+)\)/, `rgba($1, ${alpha})`);
  }
  return color;
}

export function parseSavedEquations(): EquationConfig[] {
  try {
    const saved = localStorage.getItem('tesseradesk-graphs');
    if (!saved) return DEFAULT_EQUATIONS;
    const parsed: unknown = JSON.parse(saved);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_EQUATIONS;

    const valid = parsed.every(
      (item): item is { id: string | number; expr: string; color: string; showAnalysis?: boolean; showIntegral?: boolean; integralFrom?: string; integralTo?: string } => {
        if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
        const record = item as Record<string, unknown>;
        const hasValidId =
          (typeof record.id === 'number' && Number.isFinite(record.id)) ||
          (typeof record.id === 'string' && record.id.length > 0);
        const hasValidExpr = typeof record.expr === 'string';
        const hasValidColor = typeof record.color === 'string' && record.color.length > 0;
        const hasValidAnalysis =
          record.showAnalysis === undefined || typeof record.showAnalysis === 'boolean';
        const hasValidIntegral =
          (record.showIntegral === undefined || typeof record.showIntegral === 'boolean') &&
          (record.integralFrom === undefined || typeof record.integralFrom === 'string') &&
          (record.integralTo === undefined || typeof record.integralTo === 'string');
        return hasValidId && hasValidExpr && hasValidColor && hasValidAnalysis && hasValidIntegral;
      }
    );

    if (!valid) return DEFAULT_EQUATIONS;
    return parsed.map(item => ({
      id: String(item.id),
      expr: item.expr,
      color: item.color,
      ...(item.showAnalysis !== undefined ? { showAnalysis: item.showAnalysis } : {}),
      ...(item.showIntegral !== undefined ? { showIntegral: item.showIntegral } : {}),
      ...(item.integralFrom !== undefined ? { integralFrom: item.integralFrom } : {}),
      ...(item.integralTo !== undefined ? { integralTo: item.integralTo } : {}),
    }));
  } catch (err) {
    console.warn('Failed to parse saved graphs:', err);
    return DEFAULT_EQUATIONS;
  }
}

export function saveEquations(equations: EquationConfig[]): void {
  try {
    const toSave = equations.map(eq => ({
      id: eq.id,
      expr: eq.expr,
      color: eq.color,
      showAnalysis: eq.showAnalysis,
      showIntegral: eq.showIntegral,
      integralFrom: eq.integralFrom,
      integralTo: eq.integralTo
    }));
    localStorage.setItem('tesseradesk-graphs', JSON.stringify(toSave));
  } catch (err) {
    console.warn('Failed to persist graphs:', err);
  }
}

function parseNerdamerRoots(raw: string): string[] {
  if (raw.startsWith('[') && raw.endsWith(']')) {
    return raw.slice(1, -1).split(',').filter(r => r && !r.includes('i'));
  }
  return [];
}

export function compileEquations(
  equations: EquationConfig[],
  exprErrorText: string,
  exprTooLongText: string
): CompiledEquation[] {
  return equations.map((eq, idx) => {
    if (!eq.expr.trim()) return { ...eq, compiled: null, error: undefined, analysis: undefined };
    if (eq.expr.length > MAX_GRAPH_EXPR_LEN) {
      return { ...eq, compiled: null, error: exprTooLongText, analysis: undefined };
    }
    try {
      const ineq = parseInequality(eq.expr);
      let lowerExpr = ineq.cleanExpr.toLowerCase();

      // Derivative feature
      if (lowerExpr === "'" && idx > 0) {
        const prevEq = equations[idx - 1];
        if (prevEq && prevEq.expr && prevEq.expr !== "'" && prevEq.expr.length <= MAX_GRAPH_EXPR_LEN) {
          const prevClean = parseInequality(prevEq.expr).cleanExpr.toLowerCase();
          lowerExpr = nerdamer(`diff(${prevClean}, x)`).text();
        } else {
          return { ...eq, compiled: null, error: exprErrorText };
        }
      }

      const mathExpr = lowerExpr.replace(/\bln\(/g, 'log(');
      const compiled = compile(mathExpr);
      // Test compile with default scope
      const testScope: Record<string, number> = { x: 0, e: Math.E, pi: Math.PI };
      for (const p of extractParameters([lowerExpr])) {
        testScope[p] = 1;
      }
      compiled.evaluate(testScope);

      const inters: string[] = [];
      const intersTex: string[] = [];
      const intersNum: { x: number; y: number }[] = [];

      equations.slice(0, idx).forEach(otherEq => {
        if (otherEq.expr && otherEq.expr !== "'" && otherEq.expr.length <= MAX_GRAPH_EXPR_LEN) {
          try {
            const otherClean = parseInequality(otherEq.expr).cleanExpr.toLowerCase();
            const intersectionRaw = nerdamer(`solve(${lowerExpr} - (${otherClean}), x)`).toString();
            const interRoots = parseNerdamerRoots(intersectionRaw);
            interRoots.forEach(ix => {
              const iy = nerdamer(lowerExpr, { x: ix }).text();
              inters.push(`(${ix}, ${iy})`);
              try {
                const nx = parseFloat(nerdamer(ix).evaluate().text());
                const ny = parseFloat(nerdamer(iy).evaluate().text());
                if (Number.isFinite(nx) && Number.isFinite(ny)) {
                  intersNum.push({ x: nx, y: ny });
                }
              } catch {
                // Ignore non-numeric intersection
              }
              try {
                const texIx = nerdamer(ix).toTeX();
                const texIy = nerdamer(iy).toTeX();
                intersTex.push(`\\left( ${texIx}, ${texIy} \\right)`);
              } catch {
                intersTex.push(`(${ix}, ${iy})`);
              }
            });
          } catch (err) {
            console.warn('Failed to solve intersection:', err);
          }
        }
      });

      let analysis: AnalysisResult | undefined = undefined;
      if (eq.showAnalysis) {
        try {
          const yIntRaw = nerdamer(lowerExpr, { x: '0' }).text();
          const rootsRaw = nerdamer(`solve(${lowerExpr}, x)`).toString();
          const diffExpr = nerdamer(`diff(${lowerExpr}, x)`).text();
          const extremaRaw = nerdamer(`solve(${diffExpr}, x)`).toString();
          const extremas = parseNerdamerRoots(extremaRaw);
          const mins: string[] = [];
          const maxs: string[] = [];
          const diff2Expr = nerdamer(`diff(${diffExpr}, x)`).text();

          extremas.forEach(ex => {
            const yVal = nerdamer(lowerExpr, { x: ex }).text();
            try {
              const val2 = nerdamer(diff2Expr, { x: ex }).text();
              const numVal = parseFloat(nerdamer(val2).evaluate().text());
              if (numVal > 1e-9) mins.push(`(${ex}, ${yVal})`);
              else if (numVal < -1e-9) maxs.push(`(${ex}, ${yVal})`);
            } catch (err) {
              console.warn('Failed to classify extremum:', err);
            }
          });

          analysis = {
            yInt: yIntRaw,
            roots: parseNerdamerRoots(rootsRaw),
            mins,
            maxs,
            intersections: inters,
            intersectionsTex: intersTex,
            intersectionsNum: intersNum
          };
        } catch {
          analysis = { error: exprErrorText };
        }
      } else if (inters.length > 0) {
        analysis = { intersections: inters, intersectionsTex: intersTex, intersectionsNum: intersNum };
      }

      return { ...eq, compiled, error: undefined, analysis, inequality: ineq };
    } catch {
      return { ...eq, compiled: null, error: exprErrorText };
    }
  });
}

export function generateTableRows(
  activeTableEq: CompiledEquation | undefined,
  tableMin: number,
  tableMax: number,
  tableStep: number,
  evalScope: Record<string, number>
): TableRow[] {
  if (!activeTableEq || !activeTableEq.compiled) return [];
  const rows: TableRow[] = [];
  const min = Math.min(tableMin, tableMax);
  const max = Math.max(tableMin, tableMax);
  const step = tableStep > 0 ? tableStep : 1;
  const count = Math.min(100, Math.floor((max - min) / step) + 1);

  for (let i = 0; i < count; i++) {
    const xVal = Math.round((min + i * step) * 1000) / 1000;
    try {
      const yVal = activeTableEq.compiled.evaluate({ ...evalScope, x: xVal });
      const formatted = typeof yVal === 'number' && isFinite(yVal)
        ? Math.abs(yVal) < 1e-10 ? '0' : parseFloat(yVal.toFixed(6)).toString()
        : 'undefined';
      rows.push({ x: xVal, y: formatted, color: activeTableEq.color });
    } catch {
      rows.push({ x: xVal, y: 'error', color: activeTableEq.color });
    }
  }
  return rows;
}

export function computeHoverInfo(params: {
  mouseX: number;
  mouseY: number;
  rectWidth: number;
  rectHeight: number;
  offsetX: number;
  offsetY: number;
  scale: number;
  compiledEquations: CompiledEquation[];
  evalScope: Record<string, number>;
  showTangent: boolean;
}): { hoverPos: HoverPos | null; hoverTangent: HoverTangent | null } {
  const {
    mouseX,
    mouseY,
    rectWidth,
    rectHeight,
    offsetX,
    offsetY,
    scale,
    compiledEquations,
    evalScope,
    showTangent
  } = params;

  let closestX = 0;
  let closestY = 0;
  let minDist = 30;
  let found = false;
  let fText = '';
  let fColor = '';

  const centerX = rectWidth / 2 + offsetX;
  const centerY = rectHeight / 2 + offsetY;
  const mathX = (mouseX - centerX) / scale;

  const exactIntersections: { x: number; y: number }[] = [];
  compiledEquations.forEach(eq => {
    if (eq.analysis?.intersectionsNum) {
      exactIntersections.push(...eq.analysis.intersectionsNum);
    }
  });

  let intersectionFound = false;
  exactIntersections.forEach(pt => {
    const px = centerX + (pt.x * scale);
    const py = centerY - (pt.y * scale);
    const dist = Math.hypot(mouseX - px, mouseY - py);
    if (dist < minDist) {
      minDist = dist;
      closestX = px;
      closestY = py;
      fText = `(${pt.x.toFixed(2)}, ${pt.y.toFixed(2)})`;
      fColor = '#fff';
      found = true;
      intersectionFound = true;
    }
  });

  const points: { x: number; y: number; eq: CompiledEquation }[] = [];
  compiledEquations.forEach(eq => {
    if (!eq.compiled) return;
    try {
      const mathY = eq.compiled.evaluate({ ...evalScope, x: mathX });
      if (typeof mathY === 'number' && !isNaN(mathY) && isFinite(mathY)) {
        points.push({ x: mathX, y: mathY, eq });
      }
    } catch (err) {
      console.warn('Failed to evaluate curve point:', err);
    }
  });

  let tangentData: HoverTangent | null = null;

  if (!intersectionFound) {
    points.forEach(pt => {
      const py = centerY - (pt.y * scale);
      const dist = Math.abs(mouseY - py);
      if (dist < minDist) {
        minDist = dist;
        closestX = mouseX;
        closestY = py;
        fText = `(${pt.x.toFixed(2)}, ${pt.y.toFixed(2)})`;
        fColor = pt.eq.color;
        found = true;

        if (showTangent && pt.eq.compiled) {
          const h = 1e-5;
          try {
            const y1 = pt.eq.compiled.evaluate({ ...evalScope, x: pt.x + h });
            const y0 = pt.eq.compiled.evaluate({ ...evalScope, x: pt.x - h });
            if (typeof y1 === 'number' && typeof y0 === 'number' && Number.isFinite(y1) && Number.isFinite(y0)) {
              const slope = (y1 - y0) / (2 * h);
              if (Number.isFinite(slope)) {
                fText = `(${pt.x.toFixed(2)}, ${pt.y.toFixed(2)}) | f'(x) = ${slope.toFixed(2)}`;
                tangentData = { x: pt.x, y: pt.y, slope, color: pt.eq.color };
              }
            }
          } catch {
            // Ignore slope calculation error
          }
        }
      }
    });
  }

  if (found) {
    return {
      hoverPos: { px: closestX, py: closestY, text: fText, color: fColor },
      hoverTangent: tangentData
    };
  }
  return { hoverPos: null, hoverTangent: null };
}
