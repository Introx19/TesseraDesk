export interface FileFilter {
  name: string;
  extensions: string[];
}

export interface PluginWindowSize {
  width?: number;
  height?: number;
  minWidth?: number;
  minHeight?: number;
  alwaysOnTop?: boolean;
  transparent?: boolean;
  edgeToEdge?: boolean;
}

export interface PluginManifest {
  id: string;
  name: string;
  version?: string;
  author?: string;
  description?: string;
  icon?: string;
  main?: string;
  mainPath?: string;
  absolutePath: string;
  folderName: string;
  hasCss?: boolean;
  isVerified?: boolean;
  openInWindow?: boolean;
  windowSize?: PluginWindowSize;
}

export interface ShortcutsConfig {
  toggleApp: string;
  toggleShortcuts: string;
  openCalc: string;
  openStopwatch: string;
  openMinitimer: string;
  openReminders: string;
  openScreenshot: string;
}

export interface NotificationPayload {
  title?: string;
  body?: string;
  image?: string;
}

export interface UpdateInfo {
  version?: string;
}

export interface UpdateProgress {
  percent: number;
  bytesPerSecond: number;
  total?: number;
  transferred?: number;
}

export interface KillPortResult {
  success: boolean;
  message: string;
}

export interface HumanTyperConfig {
  speed: number;
  errors: number;
  thinkPct: number;
  thinkMin: number;
  thinkMax: number;
  enterMode?: 'enter' | 'shift+enter';
}

export interface AnalyzeTextRequest {
  text: string;
  context?: string;
  useWebSearch?: boolean;
  language?: 'ru' | 'en';
  model?: string;
}

export interface HumanizeTextRequest {
  text: string;
  style?: string;
  additionalInstructions?: string;
  context?: string;
  useWebSearch?: boolean;
  strictLength?: boolean;
  model?: string;
  outputLanguage?: 'ru' | 'en';
}

export interface DlcCatalogItem {
  id: string;
  name: string;
  nameRu?: string;
  description?: string;
  descriptionRu?: string;
  version: string;
  minAppVersion?: string;
  downloadUrl: string;
  sha256?: string;
  sizeBytes?: number;
  tag?: string;
}

export interface DlcCatalogResult {
  success: boolean;
  items: DlcCatalogItem[];
  error?: string;
}

export interface CapturedDisplayTile {
  id: number;
  bounds: { x: number; y: number; width: number; height: number };
  scaleFactor: number;
  dataUrl: string;
}

export interface ScreenshotDisplayBundle {
  virtualBounds: { x: number; y: number; width: number; height: number };
  displays: CapturedDisplayTile[];
  autoCapture?: boolean;
}

export interface DisplayInfo {
  id: number;
  label: string;
  bounds: { x: number; y: number; width: number; height: number };
  isPrimary: boolean;
}

export interface WallpaperStatus {
  active: boolean;
  target: string | null;
  displayId: number | null;
  interactive: boolean;
  fallbackMode?: boolean;
}

export interface AiTextResponse {
  result?: string;
  error?: string;
  errorCode?: string;
  logs?: string[];
  usedModel?: string;
  usedWebSearch?: boolean;
  fallbackUsed?: boolean;
}

export interface ElectronAPI {
  setAlwaysOnTop: (flag: boolean) => void;
  windowClose: () => void;
  windowMinimize: () => void;
  ensureMinimumSize: (w: number, h: number) => void;
  windowMaximize: () => void;
  windowToggleMaximize?: () => void;
  windowToggleFullscreen?: () => void;
  openPaint: (filePath?: string) => void;
  openPaintWithImage: (dataUrl: string) => void;
  requestScreenshotData?: () => void;
  requestNotificationData?: () => void;
  takeScreenshot: (multiMode: boolean, fastMode?: boolean, delay?: number, saveToDisk?: boolean, customFolder?: string | null, allDisplays?: boolean) => void;
  captureAllDisplays?: (autoCapture?: boolean) => void;
  recaptureScreenshotWithDelay?: (delaySec: number, allDisplays?: boolean) => void;
  cancelScreenshotCountdown?: () => void;
  onScreenshotCountdownTick?: (callback: (remainingSec: number) => void) => () => void;
  setCompactMode: (isCompact: boolean, height?: number) => void;
  openToolWindow: (tool: string) => void;
  showScreenshotMenu: (dataUrl: string, strings?: Record<string, string>) => void;
  sendCroppedScreenshot: (dataUrl: string, multiMode: boolean, action?: 'preview' | 'copy' | 'editor') => void;
  onScreenshotData: (callback: (dataUrl: string) => void) => () => void;
  onScreenshotDisplays?: (callback: (bundle: ScreenshotDisplayBundle) => void) => () => void;
  onAddScreenshotLayer: (callback: (dataUrl: string) => void) => () => void;
  closePreviewWindow: () => void;
  relaunchApp: () => void;
  selectFile: (filters: FileFilter[]) => Promise<string | null>;
  getPlugins: () => Promise<PluginManifest[]>;
  installPlugin: (zipPath: string) => Promise<{ success: boolean; error?: string; pluginId?: string; isVerified?: boolean }>;
  uninstallPlugin: (folderName: string) => Promise<{ success: boolean; error?: string }>;
  readPluginFile: (pluginId: string, filePath: string) => Promise<string | null>;
  selectFolder: () => Promise<string | null>;
  updateShortcuts: (shortcuts: ShortcutsConfig, multiScreenshot: boolean, fastScreenshot?: boolean, screenshotDelay?: number, saveToDisk?: boolean, customFolder?: string | null, allDisplays?: boolean) => void;
  saveImageFile?: (dataUrl: string, defaultFilename: string, format: 'png' | 'jpeg' | 'webp') => Promise<{ saved: boolean; canceled?: boolean; error?: string }>;
  showNotification: (title: string, body: string, image?: string) => void;
  onNotificationData: (callback: (data: NotificationPayload) => void) => () => void;
  onFastScreenshotDone: (callback: (dataUrl: string) => void) => () => void;
  setStartupMode: (runOnStartup: boolean) => void;
  setLanguage?: (lang: 'en' | 'ru') => void;
  setMiniMode: (isMini: boolean) => void;
  checkUpdates: () => Promise<{ status: 'dev' | 'available' | 'latest' | 'error'; version?: string }>;
  onUpdateAvailable: (callback: (info: UpdateInfo) => void) => () => void;
  onDownloadProgress: (callback: (progress: UpdateProgress) => void) => () => void;
  onUpdateDownloaded: (callback: (info: UpdateInfo) => void) => () => void;
  onUpdateError: (callback: (error: string) => void) => () => void;
  openExternal: (url: string) => void;
  downloadUpdate: () => void;
  installUpdate: () => void;
  onToggleGlobalShortcuts?: (callback: () => void) => () => void;
  resizeWindow: (width: number, height: number) => void;
  forceResizeWindow?: (width: number, height: number) => void;
  killPort: (port: number) => Promise<KillPortResult>;
  windowHide: () => void;
  windowShow: () => void;
  expandForPicker: () => void;
  restoreFromPicker: () => void;
  setAutoclickerConfig: (hotkey: string, interval: number, intervalUnit: 'ms' | 's' | 'm', button: 'left' | 'right' | 'middle', randomizeMs: number, clickDelay: number, enabled?: boolean) => void;
  onAutoclickerStateChanged: (callback: (isActive: boolean) => void) => () => void;
  getAutoclickerState?: () => Promise<{ active: boolean; error?: string }>;
  onAutoclickerError?: (callback: (error: string) => void) => () => void;
  onWindowMaximized: (callback: (isMaximized: boolean) => void) => () => void;
  onWindowFullscreen?: (callback: (isFullscreen: boolean) => void) => () => void;
  setHumanTyperConfig: (startHotkey: string, pauseHotkey: string, stopHotkey: string, config: HumanTyperConfig, enabled?: boolean) => void;
  startHumanTyping: (text: string, config: HumanTyperConfig) => void;
  stopHumanTyping: () => void;
  pauseHumanTyping: () => void;
  getHumanTyperState?: () => Promise<{ running: boolean; paused: boolean; text: string }>;
  onHumanTyperError?: (callback: (error: string) => void) => () => void;
  onHumanTyperState: (callback: (isActive: boolean) => void) => () => void;
  onHumanTyperPaused: (callback: (isPaused: boolean) => void) => () => void;
  updateAiKey: (key: string) => void;
  analyzeText: (data: AnalyzeTextRequest) => Promise<AiTextResponse>;
  humanizeText: (data: HumanizeTextRequest) => Promise<AiTextResponse>;
  sendWebhook: (url: string, filePath: string, message?: string) => Promise<{ success: boolean; status?: number; text?: string; error?: string }>;
  verifyPluginZip: (zipPath: string) => Promise<{ valid: boolean; error?: string }>;
  updateHumanTyperText: (text: string) => void;
  getAppVersion: () => Promise<string>;
  fetchDlcCatalog?: () => Promise<DlcCatalogResult>;
  installDlcFromUrl?: (url: string, expectedSha256?: string) => Promise<{ success: boolean; error?: string; pluginId?: string; isVerified?: boolean }>;
  getDisplays?: () => Promise<DisplayInfo[]>;
  setWallpaperTarget?: (target: string, displayId?: number, interactive?: boolean) => Promise<{ success: boolean; error?: string; status?: WallpaperStatus }>;
  pinWallpaperToDesktop?: () => Promise<void>;
  clearWallpaper?: () => Promise<{ success: boolean }>;
  getWallpaperStatus?: () => Promise<WallpaperStatus>;
  onWallpaperStatusChanged?: (callback: (status: WallpaperStatus) => void) => () => void;
  setWallpaperEnabled?: (enabled: boolean) => Promise<{ success: boolean; enabled: boolean }>;
  onPluginsChanged?: (callback: () => void) => () => void;
}

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}
