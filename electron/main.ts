import { app, protocol, globalShortcut, net } from 'electron';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import fs from 'node:fs';
import { createMainWindow, initWindowManager } from './modules/windowManager';
import { initScreenshotManager } from './modules/screenshotManager';
import { initSystemHandlers, initTray } from './modules/systemHandlers';
import { initUpdater, startAutoUpdaterConfig } from './modules/updater';
import { initHumanTyper } from './modules/humanTyper';
import { initSuperHumanizer } from './modules/superHumanizer';
import { initAutoclicker } from './modules/autoclicker';
import { initPluginManager, getPluginsDir } from './modules/pluginManager';
import {
  resolvePluginRequestPath,
  resolveMediaRequestPath,
  getPluginMime,
  isInside,
  loadAllowedMediaPaths,
  isAllowedMediaFileRequest,
} from './modules/pathGuards';
import { appState } from './modules/state';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

process.env.DIST = path.join(__dirname, '../dist');
process.env.VITE_PUBLIC = app.isPackaged ? process.env.DIST : path.join(process.env.DIST, '../public');

// Must be called before app is ready
protocol.registerSchemesAsPrivileged([
  { scheme: 'plugin', privileges: { secure: true, standard: true, supportFetchAPI: true, corsEnabled: true, allowServiceWorkers: false } },
  { scheme: 'media', privileges: { bypassCSP: true, supportFetchAPI: true, secure: true, corsEnabled: true, stream: true } }
]);

app.setAppUserModelId('com.tesseradesk.app');

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (appState.mainWindow) {
      if (appState.mainWindow.isMinimized()) appState.mainWindow.restore();
      appState.mainWindow.show();
      appState.mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    loadAllowedMediaPaths(path.join(app.getPath('userData'), 'allowed-media.json'));

    // media://: только явно разрешённые пользовательские звуки из allowlist.
    protocol.handle('media', async (request) => {
      const reply = (status: number, text: string) =>
        new Response(text, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      const decodedPath = resolveMediaRequestPath(request.url);
      if (!decodedPath || !isAllowedMediaFileRequest(decodedPath, true)) {
        return reply(403, 'Forbidden');
      }
      try {
        const stat = await fs.promises.stat(decodedPath);
        if (!stat.isFile()) return reply(404, 'Not found');
        return await net.fetch(pathToFileURL(decodedPath).href);
      } catch (e: unknown) {
        const message = e instanceof Error ? e.message : String(e);
        console.error('media:// protocol error:', message);
        return reply(404, 'Not found');
      }
    });

    // plugin://: только файлы известных типов из папки установленных плагинов.
    // Раньше схема отдавала любой файл на диске, причём любой как JavaScript.
    protocol.handle('plugin', async (request) => {
      const reply = (status: number, text: string) =>
        new Response(text, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      try {
        const requested = resolvePluginRequestPath(request.url);
        if (!requested) return reply(400, 'Bad plugin URL');

        // realpath: чтобы символическая ссылка внутри папки плагина не вывела за её пределы
        const pluginsRoot = await fs.promises.realpath(getPluginsDir());
        const realFile = await fs.promises.realpath(requested);
        if (!isInside(pluginsRoot, realFile)) return reply(403, 'Forbidden');

        const mime = getPluginMime(realFile);
        if (!mime) return reply(403, 'Forbidden file type');

        const content = await fs.promises.readFile(realFile);
        return new Response(content, {
          headers: { 'Content-Type': mime, 'X-Content-Type-Options': 'nosniff' }
        });
      } catch (e: unknown) {
        const message = e instanceof Error ? e.message : String(e);
        console.error('plugin:// protocol error:', message);
        return reply(404, 'Not found');
      }
    });

    createMainWindow();
    initTray();
    
    initWindowManager();
    initScreenshotManager();
    initSystemHandlers();
    initUpdater();
    initHumanTyper();
    initSuperHumanizer();
    initAutoclicker();
    initPluginManager();

    startAutoUpdaterConfig();
  });
}

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('before-quit', () => {
  appState.isQuitting = true;
});
