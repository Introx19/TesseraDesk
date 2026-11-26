import { app, ipcMain } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { isInside, isSafeFolderName, isSafePluginSubpath, validateZipEntries, findManifestEntry, isAllowedUploadUrl, validateUploadFile } from './pathGuards';
import { et } from '../i18n';

const require = createRequire(import.meta.url);
const crypto = require('node:crypto') as typeof import('node:crypto');
const AdmZip = require('adm-zip') as typeof import('adm-zip');

const PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA184t2UezSrMDAYiwk2Hw
Ebp5PmNpRSLxoYVp5zCweMgbOAMGGpLUM4wZhnLAYaBPsEKetfI4b2ymdV03VJfZ
aIKtSLrDUr06H2AEJaCvI9MTB9+G32a4cCYF2+aEwiGFYs2CIneWpSdyGnd41FNw
9mdaAkGBmLnib0+LRPzx2PWWzk1nWoXHBboZY8qgp7uOlXztlao5bNRFLfOo7d21
0XqE3vVTW16bKnaz0C5w/tgbb9+R9bLE8L97VjmLvOAtz6n3TuP6cVjDivAunYQx
pffA0CcJ9ruy7OTfK/tFuIhlvUrazCOl3q433KfiCvRKJgyRu1JV+Dm86yht1EJe
dQIDAQAB
-----END PUBLIC KEY-----
`;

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
      if (!folder.isDirectory()) continue;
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
        if (folder.isDirectory()) {
          const pluginPath = path.join(PLUGINS_DIR, folder.name);
          const manifestPath = path.join(pluginPath, 'manifest.json');
          
          if (fs.existsSync(manifestPath)) {
            try {
              const manifestData = fs.readFileSync(manifestPath, 'utf-8');
              const manifest = JSON.parse(manifestData) as Record<string, unknown>;
              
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

              let isVerified = false;
              if (typeof manifest.signature === 'string') {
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

                  const verify = crypto.createVerify('SHA256');
                  verify.update(payload, 'utf8');
                  verify.end();

                  isVerified = verify.verify(PUBLIC_KEY, Buffer.from(sigBase64, 'base64'));
                } catch (e) {
                  console.error('Failed to verify plugin:', e);
                }
              }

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
    try {
      if (!fs.existsSync(PLUGINS_DIR)) {
        fs.mkdirSync(PLUGINS_DIR, { recursive: true });
      }
      const zip = new AdmZip(zipPath);
      const zipEntries = zip.getEntries();
      
      let rootFolder = '';
      const manifestEntry = findManifestEntry(zipEntries);
      if (!manifestEntry) {
        throw new Error(et('manifestNotFoundZip'));
      }
      
      if (manifestEntry.entryName !== 'manifest.json') {
        rootFolder = manifestEntry.entryName.replace('manifest.json', '');
      }
      
      const pluginFolderName = 'plugin_' + Date.now();
      const extractPath = path.join(PLUGINS_DIR, pluginFolderName);
      
      // Защита от Zip Slip (записи вида ../../x) и от «бомб»: проверяем архив до распаковки
      const zipCheck = validateZipEntries(zipEntries, extractPath);
      if (!zipCheck.ok) throw new Error(zipCheck.error);

      zip.extractAllTo(extractPath, true);
      
      if (rootFolder) {
        const nestedPath = path.join(extractPath, rootFolder);
        if (fs.existsSync(nestedPath)) {
          const files = fs.readdirSync(nestedPath);
          for (const file of files) {
            fs.renameSync(path.join(nestedPath, file), path.join(extractPath, file));
          }
          fs.rmdirSync(nestedPath);
        }
      }
      
      return { success: true };
    } catch (err: unknown) {
      console.error('Install plugin error:', err);
      const message = err instanceof Error ? err.message : 'Unknown error during installation';
      return { success: false, error: message };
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
        fs.rmSync(pluginPath, { recursive: true, force: true });
        return { success: true };
      }
      return { success: false, error: 'Plugin folder not found' };
    } catch (err: unknown) {
      return { success: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle('read-plugin-file', async (_event, pluginId: string, filePath: string) => {
    try {
      if (!fs.existsSync(PLUGINS_DIR)) return null;
      const folders = fs.readdirSync(PLUGINS_DIR, { withFileTypes: true });
      for (const folder of folders) {
        if (folder.isDirectory()) {
          const pluginPath = path.join(PLUGINS_DIR, folder.name);
          const manifestPath = path.join(pluginPath, 'manifest.json');
          if (fs.existsSync(manifestPath)) {
            const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as Record<string, unknown>;
            if (manifest.id === pluginId) {
              const targetPath = path.join(pluginPath, String(filePath));
              if (!isInside(pluginPath, targetPath)) return null; // нельзя читать файлы вне папки плагина
              if (fs.existsSync(targetPath)) {
                return fs.readFileSync(targetPath, 'utf-8');
              }
            }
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
      const stat = fs.statSync(filePath);
      if (!stat.isFile()) return { success: false, error: 'Not a file' };
      const head = Buffer.alloc(4);
      const fd = fs.openSync(filePath, 'r');
      try { fs.readSync(fd, head, 0, 4, 0); } finally { fs.closeSync(fd); }
      const uploadCheck = validateUploadFile(filePath, stat.size, head);
      if (!uploadCheck.ok) return { success: false, error: uploadCheck.error };

      const fileData = fs.readFileSync(filePath);
      const blob = new Blob([fileData], { type: 'application/zip' });
      const formData = new FormData();
      formData.append('file', blob, path.basename(filePath));
      formData.append('content', message ? `${et('webhookContactPrefix')} ${message}` : et('webhookNewPlugin'));
      
      const res = await fetch(url, {
        method: 'POST',
        body: formData
      });
      
      return { success: res.ok, status: res.status, text: await res.text() };
    } catch (err: unknown) {
      console.error('Webhook error:', err);
      return { success: false, error: err instanceof Error ? err.message : String(err) };
    }
  });
}
