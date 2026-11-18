// @vitest-environment node
// Аудит локализации: собирает отчёт в node_modules/.cache/i18n-audit.txt и проверяет целостность словарей.
import { it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { translations } from '../src/i18n/texts';

const ROOT = process.cwd();
const CYR = /[А-Яа-яЁё]/;

function walk(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === 'dist' || e.name === 'dist-electron' || e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(e.name) && !e.name.endsWith('.d.ts')) out.push(p);
  }
  return out;
}

const rel = (p: string) => path.relative(ROOT, p).replace(/\\/g, '/');
const files = [...walk(path.join(ROOT, 'src')), ...walk(path.join(ROOT, 'electron'))].filter((f) => !f.endsWith('texts.ts'));
const sources = new Map(files.map((f) => [f, fs.readFileSync(f, 'utf8').split(/\r?\n/)]));
const allSrc = [...sources.values()].map((l) => l.join('\n')).join('\n');

const en = translations.en as Record<string, string>;
const ru = translations.ru as Record<string, string>;
const enKeys = Object.keys(en);
const ruKeys = Object.keys(ru);
const out: string[] = [];
const section = (t: string) => out.push('', '=== ' + t + ' ===');
const cap = <T,>(arr: T[], n: number) => arr.slice(0, n);

it('i18n audit', () => {
  section('A. Размеры словарей');
  out.push(`en: ${enKeys.length} ключей, ru: ${ruKeys.length} ключей`);

  const missingRu = enKeys.filter((k) => !(k in ru));
  const missingEn = ruKeys.filter((k) => !(k in en));
  section(`B1. Есть в en, нет в ru (${missingRu.length}) - в русском UI показывается английский`);
  missingRu.forEach((k) => out.push(`${k} = ${JSON.stringify(en[k])}`));
  section(`B2. Есть в ru, нет в en (${missingEn.length}) - не доступны через типизированный t()`);
  missingEn.forEach((k) => out.push(`${k} = ${JSON.stringify(ru[k])}`));

  const emptyVals = [...enKeys.filter((k) => en[k].trim() === '').map((k) => 'en.' + k), ...ruKeys.filter((k) => ru[k].trim() === '').map((k) => 'ru.' + k)];
  section(`B3. Пустые значения (${emptyVals.length})`);
  emptyVals.forEach((k) => out.push(k));

  const ph = (s: string) => (s.match(/\{\w+\}/g) || []).sort().join(',');
  const phMismatch = enKeys.filter((k) => k in ru && ph(en[k]) !== ph(ru[k]));
  section(`B4. Не совпадают плейсхолдеры {x} (${phMismatch.length})`);
  phMismatch.forEach((k) => out.push(`${k}: en=${ph(en[k]) || '-'} ru=${ph(ru[k]) || '-'}`));

  const same = enKeys.filter((k) => k in ru && ru[k] === en[k] && /[A-Za-z]{3,}/.test(en[k]));
  section(`B5. Значение в ru совпадает с en (возможно не переведено) (${same.length})`);
  cap(same, 120).forEach((k) => out.push(`${k} = ${JSON.stringify(en[k])}`));

  const ruLatinOnly = ruKeys.filter((k) => !CYR.test(ru[k]) && /[A-Za-z]{4,}/.test(ru[k]) && ru[k] !== en[k]);
  section(`B6. ru без кириллицы, но с английскими словами (${ruLatinOnly.length})`);
  cap(ruLatinOnly, 60).forEach((k) => out.push(`${k} = ${JSON.stringify(ru[k])}`));
  const enCyr = enKeys.filter((k) => CYR.test(en[k]));
  section(`B7. В en есть кириллица (${enCyr.length})`);
  enCyr.forEach((k) => out.push(`${k} = ${JSON.stringify(en[k])}`));

  const trim = enKeys.filter((k) => en[k] !== en[k].trim()).concat(ruKeys.filter((k) => ru[k] !== ru[k].trim()));
  section(`B8. Пробелы по краям значений (${trim.length}) - бывают намеренно`);
  trim.forEach((k) => out.push(k));

  // Ключи, используемые в коде, но отсутствующие в словаре
  const used = new Map<string, string>();
  const callRes = [/\bt\(\s*[^,()]+,\s*['"]([A-Za-z0-9_]+)['"]/g, /\btr\(\s*['"]([A-Za-z0-9_]+)['"]/g];
  for (const [f, lines] of sources) {
    const text = lines.join('\n');
    for (const re of callRes) {
      let m: RegExpExecArray | null;
      while ((m = re.exec(text))) if (!used.has(m[1])) used.set(m[1], rel(f));
    }
  }
  const usedMissing = [...used.keys()].filter((k) => !(k in en));
  section(`C1. Ключи из кода, которых нет в en (${usedMissing.length})`);
  usedMissing.forEach((k) => out.push(`${k}  <- ${used.get(k)}`));

  const dyn: string[] = [];
  for (const [f, lines] of sources) lines.forEach((l, i) => { if (/\bt\([^)]*`/.test(l)) dyn.push(`${rel(f)}:${i + 1}: ${l.trim().slice(0, 120)}`); });
  section(`C2. Динамические ключи t(..., \`...\`) (${dyn.length})`);
  dyn.forEach((l) => out.push(l));

  const unused = enKeys.filter((k) => !new RegExp('\\b' + k + '\\b').test(allSrc));
  section(`C3. Ключи en, которые нигде в коде не встречаются (${unused.length}) - могут быть динамическими`);
  cap(unused, 150).forEach((k) => out.push(k));

  const castKeyCalls: string[] = [];
  const castCallRe = /\bt\(\s*[^,()]+,\s*[^)]*?\bas\s+(?:never|any)\b/g;
  for (const [f, lines] of sources) {
    lines.forEach((line, i) => {
      castCallRe.lastIndex = 0;
      if (castCallRe.test(line)) {
        castKeyCalls.push(`${rel(f)}:${i + 1}: ${line.trim().slice(0, 120)}`);
      }
    });
  }
  section(`C4. Приведение типов as never / as any в ключах t() (${castKeyCalls.length})`);
  castKeyCalls.forEach((l) => out.push(l));

  // Захардкоженный русский
  const pure: Record<string, string[]> = {};
  const inline: Record<string, number> = {};
  for (const [f, lines] of sources) {
    lines.forEach((line, i) => {
      const t = line.trim();
      if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) return;
      const code = line.replace(/\{\/\*.*?\*\/\}/g, '').replace(/\/\*.*?\*\//g, '').replace(/\s\/\/.*$/, '');
      if (!CYR.test(code)) return;
      const window = [lines[i - 2] || '', lines[i - 1] || '', code].join(' ');
      if (/===\s*['"]ru['"]|!==\s*['"]ru['"]|['"]ru['"]\s*\?/.test(window)) inline[rel(f)] = (inline[rel(f)] || 0) + 1;
      else (pure[rel(f)] ||= []).push(`${i + 1}: ${t.slice(0, 110)}`);
    });
  }
  const pureTotal = Object.values(pure).reduce((a, b) => a + b.length, 0);
  section(`D1. Русский текст вне словаря и без английского варианта (${pureTotal} строк в ${Object.keys(pure).length} файлах)`);
  Object.entries(pure).sort((a, b) => b[1].length - a[1].length).forEach(([f, ls]) => {
    out.push(`-- ${f} (${ls.length})`);
    cap(ls, 12).forEach((l) => out.push('   ' + l));
  });
  const inlineTotal = Object.values(inline).reduce((a, b) => a + b, 0);
  section(`D2. Тернарники language === 'ru' ? ... : ... мимо словаря (${inlineTotal} строк)`);
  Object.entries(inline).sort((a, b) => b[1] - a[1]).forEach(([f, n]) => out.push(`${f}: ${n}`));

  // Захардкоженный английский в JSX
  const eng: Record<string, string[]> = {};
  const ATTR = /\b(title|placeholder|aria-label|alt)=["']([^"'{}]*[A-Za-z]{3,}[^"'{}]*)["']/g;
  const TEXT = /(?<![=-])>\s*([A-Z][A-Za-z0-9 ,.'!?:()/-]{2,}?)\s*<\//g;
  const OBJ = /\b(label|title|name|text|placeholder|message|description|tooltip):\s*['"]([A-Z][A-Za-z0-9 ,.'!?:()/-]{2,})['"]/g;
  for (const [f, lines] of sources) {
    if (!f.endsWith('.tsx')) continue;
    lines.forEach((line, i) => {
      const t = line.trim();
      if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) return;
      for (const re of [ATTR, TEXT, OBJ]) {
        re.lastIndex = 0;
        let m: RegExpExecArray | null;
        while ((m = re.exec(line))) {
          const txt = m[2] ?? m[1];
          if (/^(px|em|rem|ms|OK|RAD|DEG|AI|EN|RU)$/i.test(txt)) continue;
          (eng[rel(f)] ||= []).push(`${i + 1}: ${JSON.stringify(txt)}`);
        }
      }
    });
  }
  const engTotal = Object.values(eng).reduce((a, b) => a + b.length, 0);
  section(`E. Английские литералы в JSX/объектах мимо словаря (${engTotal}) - эвристика, возможны ложные срабатывания`);
  Object.entries(eng).sort((a, b) => b[1].length - a[1].length).forEach(([f, ls]) => {
    out.push(`-- ${f} (${ls.length})`);
    cap(ls, 10).forEach((l) => out.push('   ' + l));
  });

  const dir = path.join(ROOT, 'node_modules', '.cache');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'i18n-audit.txt'), out.join('\n'), 'utf8');
  expect(out.length).toBeGreaterThan(0);

  expect(missingRu).toEqual([]);
  expect(missingEn).toEqual([]);
  expect(emptyVals).toEqual([]);
  expect(phMismatch).toEqual([]);
  expect(enCyr).toEqual([]);
  expect(usedMissing).toEqual([]);
  expect(castKeyCalls).toEqual([]);
});
