export type DevToolTab = 'text' | 'timeUrl' | 'hash' | 'jwt' | 'port' | 'regex' | 'color' | 'snippets';

export interface Snippet {
  id: string;
  title: string;
  content: string;
}

export interface EyeDropperResult {
  sRGBHex: string;
}

export interface EyeDropperConstructor {
  new (): { open: () => Promise<EyeDropperResult> };
}

export interface WindowWithEyeDropper extends Window {
  EyeDropper?: EyeDropperConstructor;
}

export interface DiffLine {
  type: 'add' | 'remove' | 'same';
  text: string;
}

export interface ParsedTime {
  error: string | null;
  local: string;
  iso: string;
  sec: string;
  ms: string;
}

export interface ParsedUrl {
  error: string | null;
  protocol: string;
  host: string;
  pathname: string;
  hash: string;
  searchParams: { key: string; value: string }[];
}

export interface RegexMatch {
  match: string;
  index: number;
}

export interface RegexOutput {
  matches: RegexMatch[];
  capped: boolean;
  error?: string;
}

export const MAX_REGEX_MATCHES = 500;

export const getErrorMessage = (err: unknown): string => (err instanceof Error ? err.message : String(err));

export function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

export function parseSavedSnippets(): Snippet[] {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem('td-snippets');
  } catch (err) {
    console.warn('Failed to read saved snippets:', err);
    return [];
  }
  if (!saved) return [];
  try {
    const parsed: unknown = JSON.parse(saved);
    if (!Array.isArray(parsed)) return [];
    const valid: Snippet[] = [];
    for (const item of parsed) {
      if (!isPlainObject(item)) continue;
      if (
        typeof item.id === 'string' &&
        item.id.length > 0 &&
        typeof item.title === 'string' &&
        typeof item.content === 'string'
      ) {
        valid.push({ id: item.id, title: item.title, content: item.content });
      }
    }
    return valid;
  } catch (err) {
    console.warn('Failed to parse saved snippets:', err);
    return [];
  }
}

export function parseExpandedSnippets(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem('td-snippets-expanded');
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!isPlainObject(parsed)) return {};
    const clean: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'boolean') {
        clean[k] = v;
      }
    }
    return clean;
  } catch (err) {
    console.warn('Failed to parse expanded snippet state:', err);
    return {};
  }
}

export function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function base64ToUtf8(b64: string): string {
  const binary = atob(b64.trim());
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

export function splitWords(str: string): string[] {
  const expanded = str
    .replace(/([a-z\d])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z\d]+)/g, '$1 $2');
  return expanded.split(/[_\-\s]+/).filter(Boolean);
}

export function toCamelCase(text: string): string {
  return text
    .split('\n')
    .map((line) => {
      const words = splitWords(line);
      if (words.length === 0) return '';
      return (
        words[0].toLowerCase() +
        words
          .slice(1)
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
          .join('')
      );
    })
    .join('\n');
}

export function toSnakeCase(text: string): string {
  return text
    .split('\n')
    .map((line) => {
      const words = splitWords(line);
      return words.map((w) => w.toLowerCase()).join('_');
    })
    .join('\n');
}

export function toKebabCase(text: string): string {
  return text
    .split('\n')
    .map((line) => {
      const words = splitWords(line);
      return words.map((w) => w.toLowerCase()).join('-');
    })
    .join('\n');
}

export function computeLineDiff(original: string, modified: string): DiffLine[] {
  const origLines = original.length > 0 ? original.split('\n') : [];
  const modLines = modified.length > 0 ? modified.split('\n') : [];
  if (origLines.length === 0 && modLines.length === 0) return [];
  if (origLines.length === 0) {
    return modLines.map((text) => ({ type: 'add', text }));
  }
  if (modLines.length === 0) {
    return origLines.map((text) => ({ type: 'remove', text }));
  }

  const m = origLines.length;
  const n = modLines.length;
  if (m > 1500 || n > 1500) {
    return [
      ...origLines.map((text) => ({ type: 'remove' as const, text })),
      ...modLines.map((text) => ({ type: 'add' as const, text })),
    ];
  }

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i < m; i++) {
    for (let j = 0; j < n; j++) {
      if (origLines[i] === modLines[j]) {
        dp[i + 1][j + 1] = dp[i][j] + 1;
      } else {
        dp[i + 1][j + 1] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const diff: DiffLine[] = [];
  let i = m;
  let j = n;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && origLines[i - 1] === modLines[j - 1]) {
      diff.unshift({ type: 'same', text: origLines[i - 1] });
      i--;
      j--;
    } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
      diff.unshift({ type: 'add', text: modLines[j - 1] });
      j--;
    } else if (i > 0 && (j === 0 || dp[i][j - 1] < dp[i - 1][j])) {
      diff.unshift({ type: 'remove', text: origLines[i - 1] });
      i--;
    }
  }
  return diff;
}

export function parseTimeInput(input: string): ParsedTime | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  let d: Date | null = null;
  if (/^-?\d+$/.test(trimmed)) {
    const num = Number(trimmed);
    if (Math.abs(num) < 1e11) {
      d = new Date(num * 1000);
    } else {
      d = new Date(num);
    }
  } else {
    const parsed = Date.parse(trimmed);
    if (!isNaN(parsed)) {
      d = new Date(parsed);
    }
  }
  if (!d || isNaN(d.getTime())) {
    return {
      error: 'Invalid timestamp or date format',
      local: '',
      iso: '',
      sec: '',
      ms: '',
    };
  }
  const ms = d.getTime();
  return {
    error: null,
    local: d.toLocaleString(),
    iso: d.toISOString(),
    sec: Math.floor(ms / 1000).toString(),
    ms: ms.toString(),
  };
}

export function parseUrlInput(input: string): ParsedUrl | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const searchParams: { key: string; value: string }[] = [];
    parsed.searchParams.forEach((value, key) => {
      searchParams.push({ key, value });
    });
    return {
      error: null,
      protocol: parsed.protocol,
      host: parsed.host,
      pathname: parsed.pathname,
      hash: parsed.hash,
      searchParams,
    };
  } catch (err: unknown) {
    return {
      error: getErrorMessage(err),
      protocol: '',
      host: '',
      pathname: '',
      hash: '',
      searchParams: [],
    };
  }
}

export function decodeJwtToken(token: string): string {
  const normalized = token.trim().replace(/^Bearer\s+/i, '');
  const parts = normalized.split('.');
  if (parts.length !== 3) throw new Error('Invalid JWT format');

  const decodeBase64Url = (str: string) => {
    let b64 = str.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    return base64ToUtf8(b64);
  };

  const header: unknown = JSON.parse(decodeBase64Url(parts[0]));
  const payload: unknown = JSON.parse(decodeBase64Url(parts[1]));
  return JSON.stringify({ header, payload }, null, 2);
}

export function evaluateRegex(pattern: string, flags: string, testStr: string): RegexOutput {
  if (!pattern) {
    return { matches: [], capped: false };
  }
  try {
    const re = new RegExp(pattern, flags);
    const matches: RegexMatch[] = [];
    let capped = false;
    if (re.global) {
      let m: RegExpExecArray | null;
      while ((m = re.exec(testStr)) !== null) {
        if (matches.length >= MAX_REGEX_MATCHES) {
          capped = true;
          break;
        }
        matches.push({ match: m[0], index: m.index });
        if (m[0].length === 0) {
          re.lastIndex++;
          if (re.lastIndex > testStr.length) {
            break;
          }
        }
      }
    } else {
      const m = re.exec(testStr);
      if (m) matches.push({ match: m[0], index: m.index });
    }
    return { matches, capped };
  } catch (err: unknown) {
    return { matches: [], capped: false, error: getErrorMessage(err) };
  }
}

export function hexToRgb(hex: string): string {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result ? `${parseInt(result[1], 16)}, ${parseInt(result[2], 16)}, ${parseInt(result[3], 16)}` : '';
}

export function hexToHsl(hex: string): string {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!result) return '';
  const r = parseInt(result[1], 16) / 255;
  const g = parseInt(result[2], 16) / 255;
  const b = parseInt(result[3], 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }
  return `${Math.round(h * 360)}°, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%`;
}
