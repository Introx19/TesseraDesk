// Чистые проверки путей и адресов для основного процесса. Модуль не импортирует electron,
// поэтому его можно покрыть обычными тестами. Платформа передаётся параметром, чтобы
// проверять и Windows, и POSIX-логику независимо от того, где запущены тесты.
import fs from 'node:fs';
import path from 'node:path';
import { et } from '../i18n';
export { isSafeExternalUrl } from '../../src/utils/externalUrl';

export type Platform = 'win32' | 'posix';

const pathFor = (platform: Platform) => (platform === 'win32' ? path.win32 : path.posix);

/** Платформа текущего процесса в терминах этого модуля. */
export const currentPlatform = (): Platform => (process.platform === 'win32' ? 'win32' : 'posix');

/** true, если target лежит строго внутри root (сам root не считается). Сравнение учитывает регистр так же, как ОС. */
export function isInside(root: string, target: string, platform: Platform = currentPlatform()): boolean {
  const P = pathFor(platform);
  const rel = P.relative(P.resolve(root), P.resolve(target));
  if (rel === '' || rel === '..' || rel.startsWith('..' + P.sep) || P.isAbsolute(rel)) return false;
  return true;
}

/** Имя папки без разделителей, точек и прочих трюков: только "простое" имя одного уровня. */
export function isSafeFolderName(name: unknown, platform: Platform = currentPlatform()): name is string {
  if (typeof name !== 'string' || name.length === 0 || name.length > 200) return false;
  if (name === '.' || name === '..' || name.includes('\0')) return false;
  if (name.includes('/') || name.includes('\\')) return false;
  return pathFor(platform).basename(name) === name;
}

// ---------------------------------------------------------------------------
// plugin://
// ---------------------------------------------------------------------------

/** Что разрешено отдавать по plugin://. Всё остальное (в том числе без расширения) получает 403. */
export const PLUGIN_MIME: Record<string, string> = {
  '.js': 'application/javascript',
  '.mjs': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

export function getPluginMime(filePath: string, platform: Platform = currentPlatform()): string | null {
  const ext = pathFor(platform).extname(filePath).toLowerCase();
  return Object.prototype.hasOwnProperty.call(PLUGIN_MIME, ext) ? PLUGIN_MIME[ext] : null;
}

/**
 * Формирует HTTP-заголовки ответа для plugin://.
 * Access-Control-Allow-Origin: * выдаётся только для image/*, чтобы WebGL-текстуры
 * загружались без tainting внутри <iframe sandbox="allow-scripts">, а .js/.json/.css/.woff
 * оставались недоступны для кросс-доменного чтения.
 */
export function getPluginResponseHeaders(mime: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': mime,
    'X-Content-Type-Options': 'nosniff',
  };
  if (mime.startsWith('image/')) {
    headers['Access-Control-Allow-Origin'] = '*';
  }
  return headers;
}

/**
 * Превращает plugin://localhost/C:/Users/x/plugins/id/index.js в путь на диске.
 * Возвращает null для всего, что не похоже на обычный абсолютный путь с буквой диска (сетевые пути UNC,
 * пути без диска, битое кодирование, нулевые байты).
 */
export function resolvePluginRequestPath(requestUrl: string, platform: Platform = currentPlatform()): string | null {
  let raw = requestUrl.replace(/^plugin:\/\//i, '').split(/[?#]/)[0];
  raw = raw.replace(/^localhost(?=\/|$)/i, '');
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;
  decoded = decoded.replace(/\\/g, '/');

  if (platform === 'win32') {
    decoded = decoded.replace(/^\/+/, '');
    if (!/^[A-Za-z]:\//.test(decoded)) return null;
    return decoded.replace(/\//g, '\\');
  }
  return '/' + decoded.replace(/^\/+/, '');
}

// ---------------------------------------------------------------------------
// media://
// ---------------------------------------------------------------------------

/** Через media:// отдаются только пользовательские звуки. */
export const MEDIA_EXTENSIONS = ['.mp3', '.wav', '.ogg', '.m4a', '.flac', '.aac'];

const allowedMediaPaths = new Set<string>();

/** Проверяет, является ли путь допустимым локальным аудиофайлом (абсолютный, не UNC, разрешённое расширение). */
export function isAllowedMediaPath(filePath: unknown, platform: Platform = currentPlatform()): boolean {
  if (typeof filePath !== 'string' || filePath.length === 0 || filePath.includes('\0')) return false;
  const P = pathFor(platform);
  const unified = filePath.replace(/\\/g, '/');
  if (platform === 'win32') {
    if (!/^[A-Za-z]:\//.test(unified)) return false;
  } else {
    if (!unified.startsWith('/') || unified.startsWith('//')) return false;
  }
  return MEDIA_EXTENSIONS.includes(P.extname(filePath).toLowerCase());
}

/** Добавляет аудиофайл в allowlist для media:// и при необходимости сохраняет его на диск. */
export function allowMediaFilePath(filePath: string, persistFile?: string): void {
  if (typeof filePath !== 'string' || filePath.length === 0 || filePath.includes('\0')) return;
  const resolved = path.resolve(filePath);
  if (!isAllowedMediaPath(resolved)) return;
  allowedMediaPaths.add(resolved.toLowerCase());
  if (persistFile) {
    try {
      const dir = path.dirname(persistFile);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(persistFile, JSON.stringify([...allowedMediaPaths], null, 2), 'utf-8');
    } catch (err: unknown) {
      console.error('Failed to persist allowed media paths:', err);
    }
  }
}

/** Загружает сохранённый список разрешённых для media:// файлов из JSON-массива. */
export function loadAllowedMediaPaths(persistFile: string): void {
  if (!persistFile) return;
  try {
    if (!fs.existsSync(persistFile)) return;
    const raw = fs.readFileSync(persistFile, 'utf-8');
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      console.warn('Allowed media paths file does not contain a JSON array:', persistFile);
      return;
    }
    for (const entry of parsed) {
      if (typeof entry === 'string' && entry.length > 0 && !entry.includes('\0')) {
        const resolved = path.resolve(entry);
        if (isAllowedMediaPath(resolved)) {
          allowedMediaPaths.add(resolved.toLowerCase());
        }
      }
    }
  } catch (err: unknown) {
    console.warn('Failed to load allowed media paths:', err);
  }
}

/** Проверяет, разрешено ли отдавать файл по media:// (при requireExplicitAllowlist=true файл должен быть в allowlist). */
export function isAllowedMediaFileRequest(filePath: string, requireExplicitAllowlist = false): boolean {
  if (typeof filePath !== 'string' || filePath.length === 0 || filePath.includes('\0')) return false;
  const resolved = path.resolve(filePath);
  if (!isAllowedMediaPath(resolved)) return false;
  if (allowedMediaPaths.has(resolved.toLowerCase())) return true;
  return !requireExplicitAllowlist;
}

/** Проверяет, что относительный путь внутри плагина (например manifest.main) не выходит за пределы папки плагина. */
export function isSafePluginSubpath(
  pluginPath: string,
  subPath: unknown,
  platform: Platform = currentPlatform()
): boolean {
  if (typeof subPath !== 'string' || subPath.length === 0 || subPath.includes('\0')) return false;
  const P = pathFor(platform);
  const unified = subPath.replace(/\\/g, '/');
  if (unified.startsWith('/') || /^[A-Za-z]:/.test(unified) || P.isAbsolute(subPath)) return false;
  if (unified.split('/').includes('..')) return false;
  const target = P.resolve(pluginPath, subPath);
  return isInside(pluginPath, target, platform);
}

/**
 * Превращает media:///C:/Users/x/sound.mp3 в путь на диске или возвращает null, если путь недопустим:
 * не абсолютный, сетевой (UNC), с нулевым байтом, с битым кодированием или не аудиофайл.
 */
export function resolveMediaRequestPath(requestUrl: string, platform: Platform = currentPlatform()): string | null {
  const raw = requestUrl.replace(/^media:\/\/\/?/i, '').split(/[?#]/)[0];
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;
  decoded = decoded.replace(/\\/g, '/');

  let result: string;
  if (platform === 'win32') {
    if (!/^[A-Za-z]:\//.test(decoded)) return null; // UNC (\\server\share) и пути без диска не пропускаем
    result = decoded.replace(/\//g, '\\');
  } else {
    if (!decoded.startsWith('/') || decoded.startsWith('//')) return null;
    result = decoded;
  }
  if (!MEDIA_EXTENSIONS.includes(pathFor(platform).extname(result).toLowerCase())) return null;
  return result;
}

// ---------------------------------------------------------------------------
// Установка плагинов (ZIP)
// ---------------------------------------------------------------------------

export interface ZipEntryLike {
  entryName: string;
  isDirectory?: boolean;
  header?: { size?: number; attr?: number };
}

export const ZIP_LIMITS = { maxEntries: 500, maxTotalBytes: 50 * 1024 * 1024 };

/** Защита от Zip Slip (записи вида ../../x или C:\x) и от "бомб" (слишком много или слишком большие файлы). */
export function validateZipEntries(
  entries: ZipEntryLike[],
  extractRoot: string,
  platform: Platform = currentPlatform(),
  limits = ZIP_LIMITS
): { ok: true } | { ok: false; error: string } {
  const P = pathFor(platform);
  if (entries.length > limits.maxEntries) {
    return { ok: false, error: et('zipTooManyFiles', { max: limits.maxEntries }) };
  }
  let total = 0;
  for (const entry of entries) {
    const name = entry.entryName;
    if (typeof name !== 'string' || name.includes('\0')) return { ok: false, error: et('zipBadEntryName') };
    const unified = name.replace(/\\/g, '/');
    if (unified.startsWith('/') || /^[A-Za-z]:/.test(unified) || unified.split('/').includes('..')) {
      return { ok: false, error: et('zipUnsafePath', { name }) };
    }
    const target = P.resolve(extractRoot, unified);
    if (unified !== '' && target !== P.resolve(extractRoot) && !isInside(extractRoot, target, platform)) {
      return { ok: false, error: et('zipUnsafePath', { name }) };
    }
    const attr = entry.header?.attr;
    if (typeof attr === 'number' && ((attr >>> 16) & 0o170000) === 0o120000) {
      return { ok: false, error: et('zipUnsafePath', { name }) };
    }
    const size = entry.header?.size ?? 0;
    if (typeof size !== 'number' || !Number.isFinite(size) || size < 0) {
      return { ok: false, error: et('zipBadEntryName') };
    }
    total += size;
    if (total > limits.maxTotalBytes) {
      return { ok: false, error: et('zipTooLarge', { mb: Math.round(limits.maxTotalBytes / 1024 / 1024) }) };
    }
  }
  return { ok: true };
}

/**
 * Ищет manifest.json: в корне архива или ровно в одной вложенной папке.
 * Файл вида evil/deep/x_manifest.json больше не подходит (раньше годился любой путь, заканчивающийся на manifest.json).
 */
export function findManifestEntry<T extends { entryName: string }>(entries: T[]): T | undefined {
  const norm = (e: T) => e.entryName.replace(/\\/g, '/');
  return entries.find((e) => norm(e) === 'manifest.json') || entries.find((e) => /^[^/]+\/manifest\.json$/.test(norm(e)));
}

// ---------------------------------------------------------------------------
// Отправка плагина на проверку (webhook)
// ---------------------------------------------------------------------------

/** Единственный адрес, на который приложение отправляет файлы. Сменится бэкенд, обновите здесь. */
export const ALLOWED_UPLOAD_URLS = ['https://tesseradesk-backend.vercel.app/api/plugin-submit'];

export function isAllowedUploadUrl(url: unknown): boolean {
  if (typeof url !== 'string') return false;
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' || u.username || u.password) return false;
    return ALLOWED_UPLOAD_URLS.includes(u.origin + u.pathname);
  } catch {
    return false;
  }
}

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

/** Отправлять можно только ZIP (по расширению и сигнатуре PK) разумного размера. */
export function validateUploadFile(
  filePath: unknown,
  size: number,
  firstBytes: Uint8Array,
  platform: Platform = currentPlatform()
): { ok: true } | { ok: false; error: string } {
  if (typeof filePath !== 'string' || pathFor(platform).extname(filePath).toLowerCase() !== '.zip') {
    return { ok: false, error: et('uploadZipOnly') };
  }
  if (size <= 0 || size > MAX_UPLOAD_BYTES) {
    return { ok: false, error: et('uploadSizeRange', { mb: MAX_UPLOAD_BYTES / 1024 / 1024 }) };
  }
  if (firstBytes.length < 2 || firstBytes[0] !== 0x50 || firstBytes[1] !== 0x4b) {
    return { ok: false, error: et('uploadNotZip') };
  }
  return { ok: true };
}
