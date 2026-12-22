// Резервное копирование данных приложения (localStorage). Чистая логика без DOM и React, поэтому покрыта тестами.
//
// Что изменилось по сравнению с первой версией бэкапа:
//  - сохраняются все пользовательские данные, а не только ключи tesseradesk-* (раньше терялись сниппеты DevTools,
//    свои монеты Numismatics, история калькулятора);
//  - секреты (ключ Gemini) в файл не попадают, а при восстановлении текущий ключ сохраняется;
//  - файл проверяется перед записью (формат, типы, размеры), лишние и чужие ключи игнорируются;
//  - при нехватке места в хранилище все записанные ключи откатываются.

export interface StorageLike {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const BACKUP_FORMAT = 2;
export const BACKUP_APP_NAME = 'TesseraDesk';

/** Ключи, которые сохраняются целиком. */
const EXACT_KEYS = [
  'td-snippets',
  'td-snippets-expanded',
  'numismatics-custom',
  'numismatics-custom-presets',
  'numismatics-active-preset',
  'calc-history',
  'calc-mode',
  'calc-radians',
];
/** Ключи по префиксу. */
const KEY_PREFIXES = ['tesseradesk-', 'converter_'];

export const SETTINGS_KEY = 'tesseradesk-settings';
/** Поля настроек, которые никогда не попадают в файл бэкапа и не перезаписываются при восстановлении. */
export const SECRET_SETTINGS_FIELDS = ['geminiApiKey', 'discordWebhookUrl'];

/** Какого вида должно быть значение ключа, если оно JSON. Остальные ключи считаются обычными строками. */
const EXPECTED_JSON: Record<string, 'array' | 'object' | 'any'> = {
  'tesseradesk-settings': 'object',
  'tesseradesk-tasks': 'array',
  'tesseradesk-reminders': 'array',
  'tesseradesk-recent-colors': 'array',
  'tesseradesk-graphs': 'any',
  'tesseradesk-worldclock': 'any',
  'td-snippets': 'any',
  'numismatics-custom': 'any',
  'numismatics-custom-presets': 'any',
  'calc-history': 'array',
};

export const MAX_BACKUP_FILE_CHARS = 25 * 1024 * 1024;
export const MAX_VALUE_CHARS = 8 * 1024 * 1024;

export function isBackupKey(key: string): boolean {
  if (typeof key !== 'string' || key.length === 0 || key.length > 200) return false;
  if (key === '__proto__' || key === 'constructor' || key === 'prototype') return false;
  return EXACT_KEYS.includes(key) || KEY_PREFIXES.some((p) => key.startsWith(p));
}

export interface BackupFile {
  app: string;
  format: number;
  version: string;
  exportedAt: string;
  data: Record<string, string>;
}

function stripSecrets(settingsJson: string): string | null {
  try {
    const parsed = JSON.parse(settingsJson);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    for (const field of SECRET_SETTINGS_FIELDS) delete parsed[field];
    return JSON.stringify(parsed);
  } catch {
    return null;
  }
}

/** Собирает файл бэкапа из хранилища. */
export function createBackup(storage: StorageLike, appVersion = '', now: Date = new Date()): BackupFile {
  const data: Record<string, string> = {};
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key || !isBackupKey(key)) continue;
    const value = storage.getItem(key);
    if (value === null) continue;
    if (key === SETTINGS_KEY) {
      const cleaned = stripSecrets(value);
      if (cleaned === null) continue; // битые настройки в бэкап не кладём
      data[key] = cleaned;
    } else {
      data[key] = value;
    }
  }
  return { app: BACKUP_APP_NAME, format: BACKUP_FORMAT, version: appVersion, exportedAt: now.toISOString(), data };
}

export type BackupErrorCode = 'too_big' | 'not_json' | 'bad_format' | 'empty';

export type ParseResult =
  | { ok: true; data: Record<string, string>; skipped: string[]; legacy: boolean }
  | { ok: false; error: BackupErrorCode };

function valueLooksValid(key: string, value: unknown): value is string {
  if (typeof value !== 'string' || value.length > MAX_VALUE_CHARS) return false;
  const expected = EXPECTED_JSON[key];
  if (!expected) return true;
  try {
    const parsed = JSON.parse(value);
    if (expected === 'array') return Array.isArray(parsed);
    if (expected === 'object') return !!parsed && typeof parsed === 'object' && !Array.isArray(parsed);
    return true;
  } catch {
    return false;
  }
}

/**
 * Разбирает и проверяет текст файла бэкапа. Понимает и новый формат ({ app, format, data }),
 * и старый плоский ({ ключ: значение }). Ничего не записывает.
 */
export function parseBackup(text: string): ParseResult {
  if (typeof text !== 'string' || text.length > MAX_BACKUP_FILE_CHARS) return { ok: false, error: 'too_big' };

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'not_json' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { ok: false, error: 'bad_format' };

  const root = parsed as Record<string, unknown>;
  let source: Record<string, unknown>;
  let legacy = false;
  if (root.app === BACKUP_APP_NAME && root.data && typeof root.data === 'object' && !Array.isArray(root.data)) {
    source = root.data as Record<string, unknown>;
  } else if (root.app === undefined && root.data === undefined) {
    source = root; // старый плоский формат
    legacy = true;
  } else {
    return { ok: false, error: 'bad_format' };
  }

  const data: Record<string, string> = Object.create(null);
  const skipped: string[] = [];
  for (const [key, value] of Object.entries(source)) {
    if (!isBackupKey(key)) continue; // чужие ключи молча игнорируем
    if (!valueLooksValid(key, value)) {
      skipped.push(key);
      continue;
    }
    data[key] = value;
  }
  if (Object.keys(data).length === 0) return { ok: false, error: 'empty' };
  return { ok: true, data, skipped, legacy };
}

function mergeSecretsFromCurrent(importedSettings: string, currentSettings: string | null): string {
  try {
    const imported = JSON.parse(importedSettings);
    const current = currentSettings ? JSON.parse(currentSettings) : {};
    for (const field of SECRET_SETTINGS_FIELDS) {
      delete imported[field]; // даже если кто-то вручную положил ключ в файл
      if (current && typeof current === 'object' && field in current) imported[field] = current[field];
    }
    return JSON.stringify(imported);
  } catch {
    return importedSettings;
  }
}

export type ApplyResult = { ok: true; written: number } | { ok: false; error: 'storage_full' };

/**
 * Записывает проверенные данные в хранилище. Если запись любого ключа не удалась (например, нет места),
 * все уже записанные ключи возвращаются к прежним значениям.
 */
export function applyBackup(storage: StorageLike, data: Record<string, string>): ApplyResult {
  const previous = new Map<string, string | null>();
  const keys = Object.keys(data);
  try {
    for (const key of keys) {
      previous.set(key, storage.getItem(key));
      const value = key === SETTINGS_KEY ? mergeSecretsFromCurrent(data[key], storage.getItem(key)) : data[key];
      storage.setItem(key, value);
    }
    return { ok: true, written: keys.length };
  } catch {
    for (const [key, value] of previous) {
      try {
        if (value === null) storage.removeItem(key);
        else storage.setItem(key, value);
      } catch {
        /* откат по возможности */
      }
    }
    return { ok: false, error: 'storage_full' };
  }
}
