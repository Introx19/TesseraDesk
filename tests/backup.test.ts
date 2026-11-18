// @vitest-environment node
import { describe, it, expect } from 'vitest';
import {
  createBackup,
  parseBackup,
  applyBackup,
  isBackupKey,
  MAX_VALUE_CHARS,
  type StorageLike,
} from '../src/utils/backup';

class FakeStorage implements StorageLike {
  private map = new Map<string, string>();
  constructor(initial: Record<string, string> = {}, private failAtWrite = Infinity) {
    for (const [k, v] of Object.entries(initial)) this.map.set(k, v);
  }
  private writes = 0;
  get length() { return this.map.size; }
  key(i: number) { return [...this.map.keys()][i] ?? null; }
  getItem(k: string) { return this.map.has(k) ? (this.map.get(k) as string) : null; }
  setItem(k: string, v: string) {
    // Один сбой на заданной по счёту записи, как у реального localStorage при переполнении; откат старых значений место освобождает
    if (this.writes === this.failAtWrite) {
      this.writes++;
      throw new Error('QuotaExceededError');
    }
    this.writes++;
    this.map.set(k, v);
  }
  removeItem(k: string) { this.map.delete(k); }
  snapshot() { return Object.fromEntries(this.map); }
}

const settings = JSON.stringify({ language: 'ru', theme: 'dark', geminiApiKey: 'SECRET-KEY', bgOpacity: 0.6 });

describe('isBackupKey', () => {
  it('accepts app data keys and rejects everything else', () => {
    for (const ok of ['tesseradesk-tasks', 'tesseradesk-note-html', 'td-snippets', 'numismatics-custom', 'calc-history', 'converter_cat']) {
      expect(isBackupKey(ok)).toBe(true);
    }
    for (const bad of ['tessera_rates', 'lastSeenVersion', 'random', '', '__proto__', 'constructor', 'x'.repeat(201)]) {
      expect(isBackupKey(bad)).toBe(false);
    }
  });
});

describe('createBackup', () => {
  it('saves all user data including keys the first version missed', () => {
    const s = new FakeStorage({
      'tesseradesk-tasks': '[]',
      'td-snippets': '[{"a":1}]',
      'numismatics-custom': '[]',
      'calc-history': '["1+1 = 2"]',
      'tessera_rates': '{"cache":1}',
      'lastSeenVersion': '1.8.8',
      'unrelated': 'x',
    });
    const b = createBackup(s, '1.8.8', new Date('2026-11-10T10:00:00Z'));
    expect(b.app).toBe('TesseraDesk');
    expect(b.format).toBe(2);
    expect(b.exportedAt).toBe('2026-11-10T10:00:00.000Z');
    expect(Object.keys(b.data).sort()).toEqual(['calc-history', 'numismatics-custom', 'td-snippets', 'tesseradesk-tasks']);
  });

  it('never writes the API key to the file, but keeps other settings', () => {
    const b = createBackup(new FakeStorage({ 'tesseradesk-settings': settings }));
    const saved = JSON.parse(b.data['tesseradesk-settings']);
    expect(saved.geminiApiKey).toBeUndefined();
    expect(saved.language).toBe('ru');
    expect(JSON.stringify(b)).not.toContain('SECRET-KEY');
  });

  it('skips corrupted settings instead of exporting garbage', () => {
    const b = createBackup(new FakeStorage({ 'tesseradesk-settings': '{broken', 'tesseradesk-tasks': '[]' }));
    expect(Object.keys(b.data)).toEqual(['tesseradesk-tasks']);
  });
});

describe('parseBackup', () => {
  it('reads the new format', () => {
    const text = JSON.stringify({ app: 'TesseraDesk', format: 2, data: { 'tesseradesk-tasks': '[]' } });
    const r = parseBackup(text);
    expect(r.ok).toBe(true);
    if (r.ok) { expect(r.legacy).toBe(false); expect(r.data['tesseradesk-tasks']).toBe('[]'); }
  });

  it('still reads backups made by the first version (flat object)', () => {
    const r = parseBackup(JSON.stringify({ 'tesseradesk-tasks': '[{"id":1}]', 'tesseradesk-note': 'hello' }));
    expect(r.ok).toBe(true);
    if (r.ok) { expect(r.legacy).toBe(true); expect(Object.keys(r.data)).toHaveLength(2); }
  });

  it('rejects files that are not backups', () => {
    expect(parseBackup('not json at all')).toEqual({ ok: false, error: 'not_json' });
    expect(parseBackup('[1,2,3]')).toEqual({ ok: false, error: 'bad_format' });
    expect(parseBackup('null')).toEqual({ ok: false, error: 'bad_format' });
    expect(parseBackup('"text"')).toEqual({ ok: false, error: 'bad_format' });
    expect(parseBackup(JSON.stringify({ app: 'SomethingElse', data: { 'tesseradesk-tasks': '[]' } }))).toEqual({ ok: false, error: 'bad_format' });
    expect(parseBackup(JSON.stringify({ 'unrelated': 'x', 'lastSeenVersion': '1' }))).toEqual({ ok: false, error: 'empty' });
    expect(parseBackup('x'.repeat(26 * 1024 * 1024))).toEqual({ ok: false, error: 'too_big' });
  });

  it('ignores foreign keys and skips entries with wrong types or shapes', () => {
    const r = parseBackup(JSON.stringify({
      'tesseradesk-tasks': '{"not":"an array"}',      // должен быть массив
      'tesseradesk-reminders': '[]',
      'tesseradesk-settings': '[1,2]',                 // должен быть объект
      'tesseradesk-note': { nested: 'object' },        // значение не строка
      'td-snippets': '{bad json',
      'evil-key': 'x',
      'tesseradesk-note-html': '<b>ok</b>',
    }));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(Object.keys(r.data).sort()).toEqual(['tesseradesk-note-html', 'tesseradesk-reminders']);
      expect(r.skipped.sort()).toEqual(['td-snippets', 'tesseradesk-note', 'tesseradesk-settings', 'tesseradesk-tasks']);
    }
  });

  it('is not affected by __proto__ tricks', () => {
    const r = parseBackup('{"__proto__": {"polluted": true}, "tesseradesk-tasks": "[]"}');
    expect(r.ok).toBe(true);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    if (r.ok) expect(Object.keys(r.data)).toEqual(['tesseradesk-tasks']);
  });

  it('skips oversized values', () => {
    const r = parseBackup(JSON.stringify({ 'tesseradesk-note': 'a'.repeat(MAX_VALUE_CHARS + 1), 'tesseradesk-tasks': '[]' }));
    expect(r.ok).toBe(true);
    if (r.ok) { expect(Object.keys(r.data)).toEqual(['tesseradesk-tasks']); expect(r.skipped).toEqual(['tesseradesk-note']); }
  });
});

describe('applyBackup', () => {
  it('keeps the current API key and drops any key found in the file', () => {
    const current = new FakeStorage({ 'tesseradesk-settings': JSON.stringify({ language: 'en', geminiApiKey: 'MY-CURRENT-KEY' }) });
    const imported = JSON.stringify({ language: 'ru', geminiApiKey: 'ATTACKER-KEY', theme: 'light' });
    const res = applyBackup(current, { 'tesseradesk-settings': imported });
    expect(res.ok).toBe(true);
    const after = JSON.parse(current.getItem('tesseradesk-settings') as string);
    expect(after.language).toBe('ru');
    expect(after.theme).toBe('light');
    expect(after.geminiApiKey).toBe('MY-CURRENT-KEY');
  });

  it('does not invent a key when there was none', () => {
    const current = new FakeStorage();
    applyBackup(current, { 'tesseradesk-settings': JSON.stringify({ language: 'ru', geminiApiKey: 'X' }) });
    expect(JSON.parse(current.getItem('tesseradesk-settings') as string).geminiApiKey).toBeUndefined();
  });

  it('rolls everything back if the storage runs out of space', () => {
    const before = { 'tesseradesk-tasks': '[{"id":1}]', 'tesseradesk-note': 'old note' };
    const current = new FakeStorage(before, 2); // третья запись упадёт
    const res = applyBackup(current, {
      'tesseradesk-tasks': '[]',
      'tesseradesk-note': 'new note',
      'tesseradesk-reminders': '[]',
    });
    expect(res).toEqual({ ok: false, error: 'storage_full' });
    expect(current.snapshot()).toEqual(before); // старое на месте, новый ключ не остался
  });

  it('round-trips: export, parse, restore on a clean profile', () => {
    const source = new FakeStorage({
      'tesseradesk-tasks': '[{"id":1,"text":"a"}]',
      'tesseradesk-settings': settings,
      'td-snippets': '[{"name":"x"}]',
      'calc-history': '["2+2 = 4"]',
      'tesseradesk-note-html': '<div>hi</div>',
    });
    const file = JSON.stringify(createBackup(source, '1.8.8'));
    const parsed = parseBackup(file);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const fresh = new FakeStorage();
    expect(applyBackup(fresh, parsed.data)).toEqual({ ok: true, written: 5 });
    const restored = fresh.snapshot();
    expect(restored['tesseradesk-tasks']).toBe('[{"id":1,"text":"a"}]');
    expect(restored['td-snippets']).toBe('[{"name":"x"}]');
    expect(restored['calc-history']).toBe('["2+2 = 4"]');
    expect(restored['tesseradesk-note-html']).toBe('<div>hi</div>');
    expect(JSON.parse(restored['tesseradesk-settings']).geminiApiKey).toBeUndefined();
    expect(JSON.parse(restored['tesseradesk-settings']).language).toBe('ru');
  });
});
