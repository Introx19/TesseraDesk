import { app, BrowserWindow, ipcMain } from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { isInside, isSafeFolderName, isSafePluginSubpath, validateZipEntries, findManifestEntry, isAllowedUploadUrl, validateUploadFile } from './pathGuards';
import { appState } from './state';
import { clearWallpaper, getWallpaperStatus } from './wallpaperManager';
import { et } from '../i18n';

const require = createRequire(import.meta.url);
const crypto = require('node:crypto') as typeof import('node:crypto');
const AdmZip = require('adm-zip') as typeof import('adm-zip');

const LEGACY_PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA184t2UezSrMDAYiwk2Hw
Ebp5PmNpRSLxoYVp5zCweMgbOAMGGpLUM4wZhnLAYaBPsEKetfI4b2ymdV03VJfZ
aIKtSLrDUr06H2AEJaCvI9MTB9+G32a4cCYF2+aEwiGFYs2CIneWpSdyGnd41FNw
9mdaAkGBmLnib0+LRPzx2PWWzk1nWoXHBboZY8qgp7uOlXztlao5bNRFLfOo7d21
0XqE3vVTW16bKnaz0C5w/tgbb9+R9bLE8L97VjmLvOAtz6n3TuP6cVjDivAunYQx
pffA0CcJ9ruy7OTfK/tFuIhlvUrazCOl3q433KfiCvRKJgyRu1JV+Dm86yht1EJe
dQIDAQAB
-----END PUBLIC KEY-----
`;

const CURRENT_PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAytCUiFsIn/XzfxwwL/xR
zc6Wq8PNE0J9cR9+TQ9iQ5aZ7gA/Tx1guw/hPX1q6J+HAbVlHn5JuMYj/HML8+Vz
C5cBX785FWXrElQfd693VBWiFSDfUsy1TDwx/BAZqDbQQFwOpD4Ufgw8bH5QbfVZ
KydDiSEOVambCVXAFI/FUd++xHgnxDN4M8HfoeSxw2g3bFJuDsXjM3/mwr+PZdKI
3PR3zBypK3dS1XGeSaA8qA+DJKKAlD7xcDSIYONVJzoB18wDLGv0ycncf0lghikd
os7n1SqIdLFbFA7rETfUuQrA9O5s+viQZaGCld4CxL2zBKO6xICEKqyoNcaNAETI
KwIDAQAB
-----END PUBLIC KEY-----
`;

export const TRUSTED_PUBLIC_KEYS = [CURRENT_PUBLIC_KEY, LEGACY_PUBLIC_KEY] as const;

export const DLC_CATALOG_URL = 'https://raw.githubusercontent.com/Introx19/Tessera-Desk-dlc/main/catalog.json';
export const MAX_DLC_BYTES = 25 * 1024 * 1024;
const DLC_FETCH_TIMEOUT_MS = 10_000;
const DLC_DOWNLOAD_TIMEOUT_MS = 60_000;
const MAX_DLC_REDIRECTS = 5;
const ALLOWED_DLC_REDIRECT_HOSTS = new Set([
  'github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
  'codeload.github.com',
]);

export interface DlcCatalogItem {
  id: string;
  name: string;
  version: string;
  downloadUrl: string;
  nameRu?: string;
  description?: string;
  descriptionRu?: string;
  minAppVersion?: string;
  sha256?: string;
  sizeBytes?: number;
  tag?: string;
}

export interface InstallPluginResult {
  success: boolean;
  pluginId?: string;
  isVerified?: boolean;
  error?: string;
}

/** Validates that a DLC download URL points strictly to the official Tessera-Desk-dlc GitHub repository over HTTPS. */
export function isAllowedDlcUrl(url: unknown): boolean {
  if (typeof url !== 'string') return false;
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' || u.username || u.password || u.port) return false;
    const host = u.hostname.toLowerCase();
    if (host !== 'github.com' && host !== 'raw.githubusercontent.com') return false;
    const prefix = '/introx19/tessera-desk-dlc/';
    const lowerPath = u.pathname.toLowerCase();
    if (lowerPath.includes('%2e') || lowerPath.includes('\\')) return false;
    return lowerPath.startsWith(prefix) && lowerPath.length > prefix.length;
  } catch {
    return false;
  }
}

/** Validates and normalizes an untrusted DLC catalog JSON payload into typed items. */
export function parseDlcCatalog(raw: unknown): DlcCatalogItem[] {
  if (!Array.isArray(raw)) return [];
  const items: DlcCatalogItem[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) continue;
    const rec = entry as Record<string, unknown>;
    if (
      typeof rec.id !== 'string' || rec.id.trim().length === 0 ||
      typeof rec.name !== 'string' || rec.name.trim().length === 0 ||
      typeof rec.version !== 'string' || rec.version.trim().length === 0 ||
      typeof rec.downloadUrl !== 'string' || !isAllowedDlcUrl(rec.downloadUrl)
    ) {
      continue;
    }

    let sha256: string | undefined;
    if (rec.sha256 !== undefined) {
      if (typeof rec.sha256 !== 'string' || !/^[a-fA-F0-9]{64}$/.test(rec.sha256.trim())) {
        continue;
      }
      sha256 = rec.sha256.trim().toLowerCase();
    }

    const item: DlcCatalogItem = {
      id: rec.id.trim(),
      name: rec.name.trim(),
      version: rec.version.trim(),
      downloadUrl: rec.downloadUrl.trim(),
    };

    if (typeof rec.nameRu === 'string' && rec.nameRu.trim().length > 0) item.nameRu = rec.nameRu.trim();
    if (typeof rec.description === 'string' && rec.description.trim().length > 0) item.description = rec.description.trim();
    if (typeof rec.descriptionRu === 'string' && rec.descriptionRu.trim().length > 0) item.descriptionRu = rec.descriptionRu.trim();
    if (typeof rec.minAppVersion === 'string' && rec.minAppVersion.trim().length > 0) item.minAppVersion = rec.minAppVersion.trim();
    if (sha256 !== undefined) item.sha256 = sha256;
    if (typeof rec.sizeBytes === 'number' && Number.isFinite(rec.sizeBytes) && rec.sizeBytes >= 0) {
      item.sizeBytes = rec.sizeBytes;
    }
    if (typeof rec.tag === 'string' && rec.tag.trim().length > 0) item.tag = rec.tag.trim();

    items.push(item);
  }
  return items;
}

function splitVersion(version: string): { core: number[]; pre: string[] } {
  const cleaned = version.trim().replace(/^v/i, '');
  const dashIdx = cleaned.indexOf('-');
  const coreStr = dashIdx === -1 ? cleaned : cleaned.slice(0, dashIdx);
  const preStr = dashIdx === -1 ? '' : cleaned.slice(dashIdx + 1);
  const core = coreStr.split('.').map((part) => {
    const n = Number.parseInt(part, 10);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  });
  const pre = preStr ? preStr.split('.') : [];
  return { core, pre };
}

/** Compares two semver-like version strings. Returns -1 if a < b, 0 if equal, 1 if a > b. */
export function compareVersions(a: string, b: string): number {
  const va = splitVersion(a);
  const vb = splitVersion(b);
  const maxCore = Math.max(va.core.length, vb.core.length);
  for (let i = 0; i < maxCore; i++) {
    const ca = va.core[i] ?? 0;
    const cb = vb.core[i] ?? 0;
    if (ca !== cb) return ca < cb ? -1 : 1;
  }

  if (va.pre.length === 0 && vb.pre.length === 0) return 0;
  if (va.pre.length === 0) return 1;
  if (vb.pre.length === 0) return -1;

  const maxPre = Math.max(va.pre.length, vb.pre.length);
  for (let i = 0; i < maxPre; i++) {
    const pa = va.pre[i];
    const pb = vb.pre[i];
    if (pa === undefined) return -1;
    if (pb === undefined) return 1;
    const na = /^\d+$/.test(pa) ? Number.parseInt(pa, 10) : null;
    const nb = /^\d+$/.test(pb) ? Number.parseInt(pb, 10) : null;
    if (na !== null && nb !== null) {
      if (na !== nb) return na < nb ? -1 : 1;
    } else if (pa !== pb) {
      return pa < pb ? -1 : 1;
    }
  }
  return 0;
}

/** Verifies RSA-SHA256 signature of a plugin manifest and its main entry file. */
export function verifyPluginSignature(manifest: Record<string, unknown>, mainFilePath: string): boolean {
  if (typeof manifest.signature !== 'string') return false;
  try {
    const sigBase64 = manifest.signature;
    const manifestCopy = { ...manifest };
    delete manifestCopy.signature;

    const sortedKeys = Object.keys(manifestCopy).sort();
    const sortedManifest: Record<string, unknown> = {};
    for (const k of sortedKeys) sortedManifest[k] = manifestCopy[k];
    const manifestStr = JSON.stringify(sortedManifest);
    const mainContent = fs.readFileSync(mainFilePath, 'utf-8');

    const payload = manifestStr + mainContent;
    const sigBuf = Buffer.from(sigBase64, 'base64');

    return TRUSTED_PUBLIC_KEYS.some(pubKey => {
      const verify = crypto.createVerify('SHA256');
      verify.update(payload, 'utf8');
      verify.end();
      return verify.verify(pubKey, sigBuf);
    });
  } catch (e) {
    console.error('Failed to verify plugin:', e);
    return false;
  }
}

function cleanupPluginRuntime(pluginId: string): void {
  const keys = [`plugin-${pluginId}`, `plugin-${encodeURIComponent(pluginId)}`];
  const toolWindows = appState?.toolWindows;
  if (toolWindows) {
    for (const key of keys) {
      const win = toolWindows[key];
      if (win && !win.isDestroyed()) {
        try {
          win.destroy();
        } catch {
          // Ignore window destroy errors
        }
      }
      delete toolWindows[key];
    }
  }
  try {
    const wpStatus = getWallpaperStatus();
    if (wpStatus.active && wpStatus.target && keys.includes(wpStatus.target)) {
      clearWallpaper();
    }
  } catch {
    // Ignore wallpaper cleanup errors in unit test environments
  }
}

function findExistingPluginFolder(pluginsDir: string, pluginId: string): string | null {
  if (!fs.existsSync(pluginsDir)) return null;
  const folders = fs.readdirSync(pluginsDir, { withFileTypes: true });
  for (const folder of folders) {
    if (!folder.isDirectory() || folder.name.startsWith('.tmp_') || !isSafeFolderName(folder.name)) {
      continue;
    }
    const folderPath = path.join(pluginsDir, folder.name);
    if (!isInside(pluginsDir, folderPath)) continue;
    const manifestPath = path.join(folderPath, 'manifest.json');
    if (!fs.existsSync(manifestPath)) continue;
    try {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as Record<string, unknown>;
      if (manifest.id === pluginId) {
        return folderPath;
      }
    } catch {
      // Ignore malformed manifest.json
    }
  }
  return null;
}

/**
 * Installs or updates a plugin from a local ZIP file path.
 * Performs Zip Slip / zip-bomb checks, manifest & entrypoint validation, RSA-SHA256 verification,
 * and atomic folder replacement when updating an existing plugin ID.
 */
export function installPluginFromZipPath(zipPath: string): InstallPluginResult {
  if (typeof zipPath !== 'string' || zipPath.trim().length === 0 || zipPath.includes('\0')) {
    return { success: false, error: 'Invalid zip path' };
  }

  const pluginsDir = getPluginsDir();
  if (!fs.existsSync(pluginsDir)) {
    fs.mkdirSync(pluginsDir, { recursive: true });
  }

  const tempFolderName = `.tmp_install_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const extractPath = path.join(pluginsDir, tempFolderName);

  try {
    const zipStat = fs.statSync(zipPath);
    if (!zipStat.isFile() || zipStat.size > MAX_DLC_BYTES) {
      throw new Error('Plugin archive exceeds maximum allowed size');
    }
    const zip = new AdmZip(zipPath);
    const zipEntries = zip.getEntries();

    const manifestEntry = findManifestEntry(zipEntries);
    if (!manifestEntry) {
      throw new Error(et('manifestNotFoundZip'));
    }

    const normalizedManifest = manifestEntry.entryName.replace(/\\/g, '/');
    const rootFolder = normalizedManifest !== 'manifest.json'
      ? normalizedManifest.slice(0, -'manifest.json'.length)
      : '';

    // Защита от Zip Slip (записи вида ../../x) и от «бомб»: проверяем архив до распаковки
    const zipCheck = validateZipEntries(zipEntries, extractPath);
    if (!zipCheck.ok) throw new Error(zipCheck.error);

    zip.extractAllTo(extractPath, true);

    let sourcePath = extractPath;
    if (rootFolder) {
      const nestedPath = path.join(extractPath, rootFolder);
      if (isInside(extractPath, nestedPath) && fs.existsSync(nestedPath)) {
        sourcePath = nestedPath;
      }
    }

    const manifestPath = path.join(sourcePath, 'manifest.json');
    if (!fs.existsSync(manifestPath)) {
      throw new Error(et('manifestNotFoundZip'));
    }

    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as Record<string, unknown>;
    if (typeof manifest.id !== 'string' || !/^[a-z0-9][a-z0-9._-]{0,63}$/i.test(manifest.id.trim())) {
      throw new Error('Invalid plugin manifest: invalid id');
    }
    const pluginId = manifest.id.trim();

    if (manifest.main != null && typeof manifest.main !== 'string') {
      throw new Error('Invalid plugin manifest: invalid main field');
    }
    const mainFile = typeof manifest.main === 'string' ? manifest.main : 'index.js';
    if (!isSafePluginSubpath(sourcePath, mainFile)) {
      throw new Error(`Unsafe plugin main path "${mainFile}"`);
    }
    const mainFilePath = path.resolve(sourcePath, mainFile);
    if (!fs.existsSync(mainFilePath) || !fs.statSync(mainFilePath).isFile()) {
      throw new Error(`Plugin main file not found "${mainFile}"`);
    }

    const isVerified = verifyPluginSignature(manifest, mainFilePath);

    const existingFolderPath = findExistingPluginFolder(pluginsDir, pluginId);
    if (existingFolderPath) {
      cleanupPluginRuntime(pluginId);
      const backupPath = path.join(
        pluginsDir,
        `.tmp_backup_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`
      );
      fs.renameSync(existingFolderPath, backupPath);
      try {
        fs.renameSync(sourcePath, existingFolderPath);
      } catch (swapErr) {
        if (!fs.existsSync(existingFolderPath) && fs.existsSync(backupPath)) {
          try {
            fs.renameSync(backupPath, existingFolderPath);
          } catch {
            // Best-effort rollback
          }
        }
        throw swapErr;
      }
      fs.rmSync(backupPath, { recursive: true, force: true });
    } else {
      const targetFolderName = `plugin_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
      if (!isSafeFolderName(targetFolderName)) {
        throw new Error('Invalid plugin folder name');
      }
      const targetPath = path.join(pluginsDir, targetFolderName);
      if (!isInside(pluginsDir, targetPath)) {
        throw new Error('Invalid plugin folder path');
      }
      fs.renameSync(sourcePath, targetPath);
    }

    return { success: true, pluginId, isVerified };
  } catch (err: unknown) {
    console.error('Install plugin error:', err);
    const message = err instanceof Error ? err.message : 'Unknown error during installation';
    return { success: false, error: message };
  } finally {
    if (fs.existsSync(extractPath)) {
      try {
        fs.rmSync(extractPath, { recursive: true, force: true });
      } catch {
        // Ignore temp cleanup errors
      }
    }
  }
}

async function downloadDlcToTempFile(url: string, tmpZipPath: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DLC_DOWNLOAD_TIMEOUT_MS);

  try {
    let currentUrl = url;
    let res: Response | null = null;

    for (let hop = 0; hop <= MAX_DLC_REDIRECTS; hop++) {
      const response = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
      });

      if (response.status >= 300 && response.status < 400) {
        void response.body?.cancel();
        if (hop === MAX_DLC_REDIRECTS) {
          throw new Error('Too many redirects');
        }
        const location = response.headers.get('location');
        if (!location) {
          throw new Error('Redirect response missing Location header');
        }
        const nextUrl = new URL(location, currentUrl);
        const nextHost = nextUrl.hostname.toLowerCase();
        if (
          nextUrl.protocol !== 'https:' ||
          nextUrl.username ||
          nextUrl.password ||
          nextUrl.port ||
          !ALLOWED_DLC_REDIRECT_HOSTS.has(nextHost) ||
          (nextHost === 'github.com' && !isAllowedDlcUrl(nextUrl.toString()))
        ) {
          throw new Error('Redirect target is not allowed');
        }
        currentUrl = nextUrl.toString();
        continue;
      }

      res = response;
      break;
    }

    if (!res || !res.ok) {
      void res?.body?.cancel();
      throw new Error(`Download failed: HTTP ${res ? res.status : 'unknown'}`);
    }

    const contentLengthHeader = res.headers.get('content-length');
    if (contentLengthHeader !== null) {
      const contentLength = Number(contentLengthHeader);
      if (Number.isFinite(contentLength) && contentLength > MAX_DLC_BYTES) {
        void res.body?.cancel();
        throw new Error('DLC archive exceeds maximum allowed size (25 MB)');
      }
    }

    if (!res.body) {
      throw new Error('Download response has no body');
    }

    const reader = res.body.getReader();
    const hash = crypto.createHash('sha256');
    let totalBytes = 0;
    const fd = fs.openSync(tmpZipPath, 'w');
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          totalBytes += value.byteLength;
          if (totalBytes > MAX_DLC_BYTES) {
            controller.abort();
            await reader.cancel().catch(() => {});
            throw new Error('DLC archive exceeds maximum allowed size (25 MB)');
          }
          hash.update(value);
          fs.writeSync(fd, value);
        }
      }
    } catch (err) {
      controller.abort();
      await reader.cancel().catch(() => {});
      throw err;
    } finally {
      fs.closeSync(fd);
    }

    if (totalBytes === 0) {
      throw new Error('Downloaded DLC archive is empty');
    }

    return hash.digest('hex');
  } finally {
    clearTimeout(timer);
  }
}

/** Папка установленных плагинов. Её же использует обработчик plugin:// в main.ts, чтобы отдавать файлы только оттуда. */
export function getPluginsDir(): string {
  return path.join(app.getPath('userData'), 'plugins');
}

export interface PluginWindowConfig {
  width?: number;
  height?: number;
  minWidth?: number;
  minHeight?: number;
  alwaysOnTop?: boolean;
  transparent?: boolean;
  edgeToEdge?: boolean;
}

const clampWindowDim = (val: unknown, min: number, max: number): number | undefined => {
  if (typeof val !== 'number' || !Number.isFinite(val)) return undefined;
  return Math.min(Math.max(Math.round(val), min), max);
};

/** Читает параметры отдельного окна (windowSize) из manifest.json установленного плагина. */
export function getPluginWindowConfig(pluginId: string): PluginWindowConfig | null {
  try {
    const pluginsDir = getPluginsDir();
    if (!fs.existsSync(pluginsDir)) return null;
    const folders = fs.readdirSync(pluginsDir, { withFileTypes: true });
    for (const folder of folders) {
      if (!folder.isDirectory() || folder.name.startsWith('.tmp_') || !isSafeFolderName(folder.name)) continue;
      const manifestPath = path.join(pluginsDir, folder.name, 'manifest.json');
      if (!fs.existsSync(manifestPath)) continue;
      try {
        const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as Record<string, unknown>;
        if (manifest.id !== pluginId) continue;
        const ws = manifest.windowSize;
        if (!ws || typeof ws !== 'object') return null;
        const rec = ws as Record<string, unknown>;
        return {
          width: clampWindowDim(rec.width, 320, 3840),
          height: clampWindowDim(rec.height, 240, 2160),
          minWidth: clampWindowDim(rec.minWidth, 300, 3840),
          minHeight: clampWindowDim(rec.minHeight, 240, 2160),
          alwaysOnTop: typeof rec.alwaysOnTop === 'boolean' ? rec.alwaysOnTop : undefined,
          transparent: typeof rec.transparent === 'boolean' ? rec.transparent : undefined,
          edgeToEdge: typeof rec.edgeToEdge === 'boolean' ? rec.edgeToEdge : undefined,
        };
      } catch {
        // Игнорируем повреждённый manifest.json конкретного плагина
      }
    }
  } catch (err) {
    console.error('Failed to read plugin window config:', err);
  }
  return null;
}

function notifyPluginsChanged(): void {
  if (typeof BrowserWindow?.getAllWindows !== 'function') return;
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) {
      win.webContents.send('plugins-changed');
    }
  }
}

const inFlightDlcDownloads = new Set<string>();

export function initPluginManager() {
  const PLUGINS_DIR = getPluginsDir();

  if (!fs.existsSync(PLUGINS_DIR)) {
    try {
      fs.mkdirSync(PLUGINS_DIR, { recursive: true });
    } catch (err: unknown) {
      console.error('Failed to create plugins directory:', err);
    }
  }

  ipcMain.handle('get-plugins', async () => {
    const plugins: Record<string, unknown>[] = [];
    try {
      if (!fs.existsSync(PLUGINS_DIR)) return [];
      const folders = fs.readdirSync(PLUGINS_DIR, { withFileTypes: true });
      
      for (const folder of folders) {
        if (!folder.isDirectory() || folder.name.startsWith('.tmp_') || !isSafeFolderName(folder.name)) continue;
        {
          const pluginPath = path.join(PLUGINS_DIR, folder.name);
          const manifestPath = path.join(pluginPath, 'manifest.json');
          
          if (fs.existsSync(manifestPath)) {
            try {
              const manifestData = fs.readFileSync(manifestPath, 'utf-8');
              const manifest = JSON.parse(manifestData) as Record<string, unknown>;

              if (typeof manifest.id !== 'string' || !/^[a-z0-9][a-z0-9._-]{0,63}$/i.test(manifest.id.trim())) {
                console.warn(`Skipping plugin ${folder.name}: invalid manifest.id`);
                continue;
              }
              
              if (manifest.main != null && typeof manifest.main !== 'string') {
                console.warn(`Skipping plugin ${folder.name}: invalid manifest.main type`);
                continue;
              }
              const mainFile = typeof manifest.main === 'string' ? manifest.main : 'index.js';
              if (!isSafePluginSubpath(pluginPath, mainFile)) {
                console.warn(`Skipping plugin ${folder.name}: unsafe manifest.main path "${mainFile}"`);
                continue;
              }
              const mainFilePath = path.resolve(pluginPath, mainFile);

              if (!fs.existsSync(mainFilePath)) {
                console.warn(`Skipping plugin ${folder.name}: main file not found "${mainFile}"`);
                continue;
              }

              const isVerified = verifyPluginSignature(manifest, mainFilePath);

              plugins.push({
                ...manifest,
                folderName: folder.name,
                absolutePath: pluginPath,
                mainPath: mainFilePath,
                hasCss: fs.existsSync(path.join(pluginPath, 'style.css')),
                isVerified
              });
            } catch (err) {
              console.error(`Failed to parse manifest for plugin ${folder.name}:`, err);
            }
          }
        }
      }
    } catch (err) {
      console.error('Failed to get plugins:', err);
    }
    return plugins;
  });

  ipcMain.handle('install-plugin', async (_event, zipPath: string) => {
    const res = installPluginFromZipPath(zipPath);
    if (res.success) notifyPluginsChanged();
    return res;
  });

  ipcMain.handle('fetch-dlc-catalog', async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), DLC_FETCH_TIMEOUT_MS);
    try {
      const res = await fetch(DLC_CATALOG_URL, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!res.ok) {
        return { success: false, items: [] as DlcCatalogItem[], error: `HTTP ${res.status}` };
      }
      const raw: unknown = await res.json();
      if (!Array.isArray(raw)) {
        return { success: false, items: [] as DlcCatalogItem[], error: 'Invalid catalog format' };
      }
      const items = parseDlcCatalog(raw);
      return { success: true, items };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      return { success: false, items: [] as DlcCatalogItem[], error: message };
    } finally {
      clearTimeout(timer);
    }
  });

  ipcMain.handle('install-dlc-from-url', async (_event, url: string, expectedSha256?: string): Promise<InstallPluginResult> => {
    if (!isAllowedDlcUrl(url)) {
      return { success: false, error: 'DLC URL is not allowed' };
    }

    let normalizedExpectedSha: string | undefined;
    if (expectedSha256 !== undefined && expectedSha256 !== '') {
      if (typeof expectedSha256 !== 'string' || !/^[a-fA-F0-9]{64}$/.test(expectedSha256.trim())) {
        return { success: false, error: 'Invalid expected SHA-256 checksum' };
      }
      normalizedExpectedSha = expectedSha256.trim().toLowerCase();
    }

    const normalizedUrl = new URL(url).toString();
    if (inFlightDlcDownloads.has(normalizedUrl)) {
      return { success: false, error: 'Download already in progress' };
    }
    inFlightDlcDownloads.add(normalizedUrl);

    const tmpZipPath = path.join(
      os.tmpdir(),
      `tesseradesk-dlc-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.zip`
    );

    try {
      const actualSha256 = await downloadDlcToTempFile(url, tmpZipPath);
      if (normalizedExpectedSha && actualSha256 !== normalizedExpectedSha) {
        return { success: false, error: 'SHA-256 checksum mismatch' };
      }
      const res = installPluginFromZipPath(tmpZipPath);
      if (res.success) notifyPluginsChanged();
      return res;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      return { success: false, error: message };
    } finally {
      inFlightDlcDownloads.delete(normalizedUrl);
      if (fs.existsSync(tmpZipPath)) {
        try {
          fs.unlinkSync(tmpZipPath);
        } catch {
          // Ignore temp cleanup errors
        }
      }
    }
  });

  ipcMain.handle('uninstall-plugin', async (_event, folderName: string) => {
    try {
      // folderName приходит из окна приложения: принимаем только простое имя папки внутри папки плагинов
      // (иначе «..» позволило бы удалить вышестоящую папку)
      if (!isSafeFolderName(folderName)) return { success: false, error: 'Invalid plugin folder name' };
      const pluginPath = path.join(PLUGINS_DIR, folderName);
      if (!isInside(PLUGINS_DIR, pluginPath)) return { success: false, error: 'Invalid plugin folder name' };
      if (fs.existsSync(pluginPath)) {
        const manifestPath = path.join(pluginPath, 'manifest.json');
        if (fs.existsSync(manifestPath)) {
          try {
            const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as Record<string, unknown>;
            if (typeof manifest.id === 'string' && manifest.id.trim().length > 0) {
              cleanupPluginRuntime(manifest.id.trim());
            }
          } catch {
            // Ignore malformed manifest.json during uninstall
          }
        }
        fs.rmSync(pluginPath, { recursive: true, force: true });
        notifyPluginsChanged();
        return { success: true };
      }
      return { success: false, error: 'Plugin folder not found' };
    } catch (err: unknown) {
      return { success: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle('read-plugin-file', async (_event, pluginId: string, filePath: string) => {
    try {
      if (typeof filePath !== 'string' || filePath.includes('\0')) return null;
      if (!fs.existsSync(PLUGINS_DIR)) return null;
      const folders = fs.readdirSync(PLUGINS_DIR, { withFileTypes: true });
      for (const folder of folders) {
        if (!folder.isDirectory() || folder.name.startsWith('.tmp_') || !isSafeFolderName(folder.name)) continue;
        const pluginPath = path.join(PLUGINS_DIR, folder.name);
        const manifestPath = path.join(pluginPath, 'manifest.json');
        if (fs.existsSync(manifestPath)) {
          try {
            const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as Record<string, unknown>;
            if (manifest.id === pluginId) {
              const targetPath = path.join(pluginPath, filePath);
              if (!isInside(pluginPath, targetPath)) return null; // нельзя читать файлы вне папки плагина
              if (fs.existsSync(targetPath)) {
                const realPluginPath = fs.realpathSync(pluginPath);
                const realTargetPath = fs.realpathSync(targetPath);
                if (!isInside(realPluginPath, realTargetPath)) return null;
                if (!fs.statSync(realTargetPath).isFile()) return null;
                return fs.readFileSync(realTargetPath, 'utf-8');
              }
            }
          } catch {
            // Ignore malformed manifest.json for individual plugins
          }
        }
      }
      return null;
    } catch {
      return null;
    }
  });

  ipcMain.handle('verify-plugin-zip', async (_event, zipPath: string) => {
    try {
      const zip = new AdmZip(zipPath);
      const zipEntries = zip.getEntries();
      const manifestEntry = findManifestEntry(zipEntries);
      if (!manifestEntry) {
        return { valid: false, error: et('verifyNoManifest') };
      }
      return { valid: true };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      return { valid: false, error: et('verifyZipReadError', { error: message }) };
    }
  });

  ipcMain.handle('send-webhook', async (_event, url: string, filePath: string, message?: string) => {
    try {
      // Окно приложения не должно уметь отправить произвольный файл на произвольный адрес:
      // только ZIP-архив и только на наш бэкенд (список адресов в pathGuards.ts)
      if (!isAllowedUploadUrl(url)) return { success: false, error: 'Upload URL is not allowed' };
      if (typeof filePath !== 'string' || filePath.includes('\0')) return { success: false, error: 'Invalid file path' };

      const fd = fs.openSync(filePath, 'r');
      let fileData: Buffer;
      try {
        const stat = fs.fstatSync(fd);
        if (!stat.isFile()) return { success: false, error: 'Not a file' };
        const head = Buffer.alloc(4);
        fs.readSync(fd, head, 0, 4, 0);
        const uploadCheck = validateUploadFile(filePath, stat.size, head);
        if (!uploadCheck.ok) return { success: false, error: uploadCheck.error };

        fileData = Buffer.allocUnsafe(stat.size);
        let bytesRead = 0;
        while (bytesRead < stat.size) {
          const chunk = fs.readSync(fd, fileData, bytesRead, stat.size - bytesRead, bytesRead);
          if (chunk === 0) break;
          bytesRead += chunk;
        }
        if (bytesRead !== stat.size) {
          fileData = fileData.subarray(0, bytesRead);
        }
      } finally {
        fs.closeSync(fd);
      }

      const blob = new Blob([new Uint8Array(fileData)], { type: 'application/zip' });
      const formData = new FormData();
      formData.append('file', blob, path.basename(filePath));
      let content = et('webhookNewPlugin');
      if (typeof message === 'string' && message.trim().length > 0) {
        const sanitizedMsg = message.trim().slice(0, 500).replace(/@(everyone|here)/gi, '@\u200B$1');
        content = `${et('webhookContactPrefix')} ${sanitizedMsg}`;
      }
      formData.append('content', content);

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 30_000);
      try {
        const res = await fetch(url, {
          method: 'POST',
          body: formData,
          signal: controller.signal,
        });

        return { success: res.ok, status: res.status, text: await res.text() };
      } finally {
        clearTimeout(timer);
      }
    } catch (err: unknown) {
      console.error('Webhook error:', err);
      return { success: false, error: err instanceof Error ? err.message : String(err) };
    }
  });
}
