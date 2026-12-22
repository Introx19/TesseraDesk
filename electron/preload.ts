import { ipcRenderer, contextBridge, type IpcRendererEvent } from 'electron'
import type {
  AnalyzeTextRequest,
  ElectronAPI,
  FileFilter,
  HumanizeTextRequest,
  HumanTyperConfig,
  NotificationPayload,
  ScreenshotDisplayBundle,
  ShortcutsConfig,
  UpdateInfo,
  WallpaperStatus,
  UpdateProgress,
} from '../src/types/global'

const electronAPI: ElectronAPI = {
  setAlwaysOnTop: (flag: boolean) => ipcRenderer.send('set-always-on-top', flag),
  windowClose: () => ipcRenderer.send('window-close'),
  windowMinimize: () => ipcRenderer.send('window-minimize'),
  ensureMinimumSize: (w: number, h: number) => ipcRenderer.send('ensure-minimum-size', w, h),
  windowMaximize: () => ipcRenderer.send('window-maximize'),
  windowToggleMaximize: () => ipcRenderer.send('window-toggle-maximize'),
  windowToggleFullscreen: () => ipcRenderer.send('window-toggle-fullscreen'),
  windowHide: () => ipcRenderer.send('window-hide'),
  windowShow: () => ipcRenderer.send('window-show'),
  expandForPicker: () => ipcRenderer.sendSync('expand-for-picker'),
  restoreFromPicker: () => ipcRenderer.sendSync('restore-from-picker'),
  openPaint: (filePath?: string) => ipcRenderer.send('open-paint', filePath),
  openPaintWithImage: (dataUrl: string) => ipcRenderer.send('open-paint-with-image', dataUrl),
  requestScreenshotData: () => ipcRenderer.send('request-screenshot-data'),
  requestNotificationData: () => ipcRenderer.send('request-notification-data'),
  takeScreenshot: (multiMode = false, fastMode?: boolean, delay?: number, saveToDisk?: boolean, customFolder?: string | null, allDisplays?: boolean) => ipcRenderer.send('take-screenshot', multiMode, fastMode, delay, saveToDisk, customFolder, allDisplays),
  captureAllDisplays: (autoCapture = false) => ipcRenderer.send('capture-all-displays', autoCapture),
  recaptureScreenshotWithDelay: (delaySec: number, allDisplays?: boolean) => ipcRenderer.send('recapture-screenshot-delayed', delaySec, allDisplays),
  cancelScreenshotCountdown: () => ipcRenderer.send('cancel-screenshot-countdown'),
  onScreenshotCountdownTick: (callback: (remainingSec: number) => void) => {
    const listener = (_event: IpcRendererEvent, remainingSec: number) => callback(remainingSec);
    ipcRenderer.on('screenshot-countdown-tick', listener);
    return () => ipcRenderer.removeListener('screenshot-countdown-tick', listener);
  },
  setCompactMode: (isCompact: boolean, height?: number) => ipcRenderer.send('set-compact-mode', isCompact, height),
  openToolWindow: (tool: string) => ipcRenderer.send('open-tool-window', tool),
  showScreenshotMenu: (dataUrl: string, strings?: Record<string, string>) => ipcRenderer.send('show-screenshot-menu', dataUrl, strings),
  sendCroppedScreenshot: (dataUrl: string, multiMode: boolean, action?: 'preview' | 'copy' | 'editor') => ipcRenderer.send('cropped-screenshot', dataUrl, multiMode, action),
  onScreenshotData: (callback: (dataUrl: string) => void) => {
    const listener = (_event: IpcRendererEvent, data: string) => callback(data);
    ipcRenderer.on('load-screenshot-data', listener);
    return () => ipcRenderer.removeListener('load-screenshot-data', listener);
  },
  onScreenshotDisplays: (callback: (bundle: ScreenshotDisplayBundle) => void) => {
    const listener = (_event: IpcRendererEvent, bundle: ScreenshotDisplayBundle) => callback(bundle);
    ipcRenderer.on('load-screenshot-displays', listener);
    return () => ipcRenderer.removeListener('load-screenshot-displays', listener);
  },
  onAddScreenshotLayer: (callback: (dataUrl: string) => void) => {
    const listener = (_event: IpcRendererEvent, data: string) => callback(data);
    ipcRenderer.on('add-screenshot-layer', listener);
    return () => ipcRenderer.removeListener('add-screenshot-layer', listener);
  },
  closePreviewWindow: () => ipcRenderer.send('close-preview-window'),
  selectFile: (filters: FileFilter[]) => ipcRenderer.invoke('select-file', filters),
  selectFolder: () => ipcRenderer.invoke('select-folder'),
  updateShortcuts: (shortcuts: ShortcutsConfig, multiScreenshot: boolean, fastScreenshot?: boolean, delay?: number, saveToDisk?: boolean, customFolder?: string | null, allDisplays?: boolean) => ipcRenderer.send('update-shortcuts', shortcuts, multiScreenshot, fastScreenshot, delay, saveToDisk, customFolder, allDisplays),
  saveImageFile: (dataUrl: string, defaultFilename: string, format: 'png' | 'jpeg' | 'webp') => ipcRenderer.invoke('save-image-file', dataUrl, defaultFilename, format),
  showNotification: (title: string, body: string, image?: string) => ipcRenderer.send('show-notification', title, body, image),
  onFastScreenshotDone: (callback: (dataUrl: string) => void) => {
    const listener = (_event: IpcRendererEvent, dataUrl: string) => callback(dataUrl);
    ipcRenderer.on('fast-screenshot-done', listener);
    return () => ipcRenderer.removeListener('fast-screenshot-done', listener);
  },
  onNotificationData: (callback: (data: NotificationPayload) => void) => {
    const listener = (_event: IpcRendererEvent, data: NotificationPayload) => callback(data);
    ipcRenderer.on('notification-data', listener);
    return () => ipcRenderer.removeListener('notification-data', listener);
  },
  setStartupMode: (runOnStartup: boolean) => ipcRenderer.send('set-startup-mode', runOnStartup),
  setLanguage: (lang: 'en' | 'ru') => ipcRenderer.send('set-language', lang),
  setMiniMode: (isMini: boolean) => ipcRenderer.send('set-mini-mode', isMini),
  checkUpdates: () => ipcRenderer.invoke('check-updates'),
  onUpdateAvailable: (callback: (info: UpdateInfo) => void) => {
    const listener = (_event: IpcRendererEvent, info: UpdateInfo) => callback(info);
    ipcRenderer.on('update-available', listener);
    return () => ipcRenderer.removeListener('update-available', listener);
  },
  onDownloadProgress: (callback: (progress: UpdateProgress) => void) => {
    const listener = (_event: IpcRendererEvent, progress: UpdateProgress) => callback(progress);
    ipcRenderer.on('download-progress', listener);
    return () => ipcRenderer.removeListener('download-progress', listener);
  },
  onUpdateDownloaded: (callback: (info: UpdateInfo) => void) => {
    const listener = (_event: IpcRendererEvent, info: UpdateInfo) => callback(info);
    ipcRenderer.on('update-downloaded', listener);
    return () => ipcRenderer.removeListener('update-downloaded', listener);
  },
  onUpdateError: (callback: (error: string) => void) => {
    const listener = (_event: IpcRendererEvent, error: string) => callback(error);
    ipcRenderer.on('update-error', listener);
    return () => ipcRenderer.removeListener('update-error', listener);
  },
  openExternal: (url: string) => ipcRenderer.send('open-external', url),
  downloadUpdate: () => ipcRenderer.send('download-update'),
  installUpdate: () => ipcRenderer.send('install-update'),
  onToggleGlobalShortcuts: (callback: () => void) => {
    const listener = () => callback();
    ipcRenderer.on('toggle-global-shortcuts', listener);
    return () => ipcRenderer.removeListener('toggle-global-shortcuts', listener);
  },
  resizeWindow: (width: number, height: number) => ipcRenderer.send('resize-window', width, height),
  forceResizeWindow: (width: number, height: number) => ipcRenderer.send('force-resize-window', width, height),
  killPort: (port: number) => ipcRenderer.invoke('kill-port', port),
  setAutoclickerConfig: (hotkey: string, interval: number, intervalUnit: 'ms'|'s'|'m', button: 'left'|'right'|'middle', randomizeMs: number, clickDelay: number, enabled?: boolean) => {
    ipcRenderer.send('set-autoclicker-config', hotkey, interval, intervalUnit, button, randomizeMs, clickDelay, enabled);
  },
  onAutoclickerStateChanged: (callback: (isActive: boolean) => void) => {
    const listener = (_event: IpcRendererEvent, isActive: boolean) => callback(isActive);
    ipcRenderer.on('autoclicker-state-changed', listener);
    return () => ipcRenderer.removeListener('autoclicker-state-changed', listener);
  },
  getAutoclickerState: () => ipcRenderer.invoke('get-autoclicker-state'),
  onAutoclickerError: (callback: (error: string) => void) => {
    const listener = (_event: IpcRendererEvent, error: string) => callback(error);
    ipcRenderer.on('autoclicker-error', listener);
    return () => ipcRenderer.removeListener('autoclicker-error', listener);
  },
  onWindowMaximized: (callback: (isMaximized: boolean) => void) => {
    const listener = (_event: IpcRendererEvent, isMaximized: boolean) => callback(isMaximized);
    ipcRenderer.on('window-maximized', listener);
    return () => ipcRenderer.removeListener('window-maximized', listener);
  },
  onWindowFullscreen: (callback: (isFullscreen: boolean) => void) => {
    const listener = (_event: IpcRendererEvent, isFullscreen: boolean) => callback(isFullscreen);
    ipcRenderer.on('window-fullscreen', listener);
    return () => ipcRenderer.removeListener('window-fullscreen', listener);
  },
  setHumanTyperConfig: (startHotkey: string, pauseHotkey: string, stopHotkey: string, config: HumanTyperConfig, enabled?: boolean) => {
    ipcRenderer.send('set-human-typer-config', startHotkey, pauseHotkey, stopHotkey, config, enabled);
  },
  startHumanTyping: (text: string, config: HumanTyperConfig) => {
    ipcRenderer.send('start-human-typing', text, config);
  },
  updateHumanTyperText: (text: string) => {
    ipcRenderer.send('update-human-typer-text', text);
  },
  stopHumanTyping: () => ipcRenderer.send('stop-human-typing'),
  pauseHumanTyping: () => ipcRenderer.send('pause-human-typing'),
  getHumanTyperState: () => ipcRenderer.invoke('get-human-typer-state'),
  onHumanTyperError: (callback: (error: string) => void) => {
    const listener = (_event: IpcRendererEvent, error: string) => callback(error);
    ipcRenderer.on('human-typer-error', listener);
    return () => ipcRenderer.removeListener('human-typer-error', listener);
  },
  onHumanTyperState: (callback: (isActive: boolean) => void) => {
    const listener = (_event: IpcRendererEvent, isActive: boolean) => callback(isActive);
    ipcRenderer.on('human-typer-state', listener);
    return () => ipcRenderer.removeListener('human-typer-state', listener);
  },
  onHumanTyperPaused: (callback: (isPaused: boolean) => void) => {
    const listener = (_event: IpcRendererEvent, isPaused: boolean) => callback(isPaused);
    ipcRenderer.on('human-typer-paused', listener);
    return () => ipcRenderer.removeListener('human-typer-paused', listener);
  },
  updateAiKey: (key: string) => ipcRenderer.send('update-ai-key', key),
  analyzeText: (data: AnalyzeTextRequest) => ipcRenderer.invoke('analyze-text', data),
  humanizeText: (data: HumanizeTextRequest) => ipcRenderer.invoke('humanize-text', data),
  relaunchApp: () => ipcRenderer.send('relaunch-app'),
  getPlugins: () => ipcRenderer.invoke('get-plugins'),
  installPlugin: (zipPath: string) => ipcRenderer.invoke('install-plugin', zipPath),
  uninstallPlugin: (folderName: string) => ipcRenderer.invoke('uninstall-plugin', folderName),
  readPluginFile: (pluginId: string, filePath: string) => ipcRenderer.invoke('read-plugin-file', pluginId, filePath),
  sendWebhook: (url: string, filePath: string, message?: string) => ipcRenderer.invoke('send-webhook', url, filePath, message),
  verifyPluginZip: (zipPath: string) => ipcRenderer.invoke('verify-plugin-zip', zipPath),
  getAppVersion: () => ipcRenderer.invoke('get-app-version'),
  fetchDlcCatalog: () => ipcRenderer.invoke('fetch-dlc-catalog'),
  installDlcFromUrl: (url: string, expectedSha256?: string) => ipcRenderer.invoke('install-dlc-from-url', url, expectedSha256),
  getDisplays: () => ipcRenderer.invoke('get-displays'),
  setWallpaperTarget: (target: string, displayId?: number, interactive?: boolean) => ipcRenderer.invoke('set-wallpaper-target', target, displayId, interactive),
  pinWallpaperToDesktop: () => ipcRenderer.invoke('pin-wallpaper-to-desktop'),
  clearWallpaper: () => ipcRenderer.invoke('clear-wallpaper'),
  getWallpaperStatus: () => ipcRenderer.invoke('get-wallpaper-status'),
  onWallpaperStatusChanged: (callback: (status: WallpaperStatus) => void) => {
    const listener = (_event: IpcRendererEvent, status: WallpaperStatus) => callback(status);
    ipcRenderer.on('wallpaper-status-changed', listener);
    return () => { ipcRenderer.removeListener('wallpaper-status-changed', listener); };
  },
  setWallpaperEnabled: (enabled: boolean) => ipcRenderer.invoke('set-wallpaper-enabled', enabled),
  onPluginsChanged: (callback: () => void) => {
    const listener = () => callback();
    ipcRenderer.on('plugins-changed', listener);
    return () => { ipcRenderer.removeListener('plugins-changed', listener); };
  },
};

contextBridge.exposeInMainWorld('electronAPI', electronAPI);
