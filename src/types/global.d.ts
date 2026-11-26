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
  takeScreenshot: (multiMode: boolean, fastMode?: boolean, delay?: number, saveToDisk?: boolean, customFolder?: string | null) => void;
  setCompactMode: (isCompact: boolean, height?: number) => void;
  openToolWindow: (tool: string) => void;
  showScreenshotMenu: (dataUrl: string, strings?: Record<string, string>) => void;
  sendCroppedScreenshot: (dataUrl: string, multiMode: boolean) => void;
  onScreenshotData: (callback: (dataUrl: string) => void) => () => void;
  onAddScreenshotLayer: (callback: (dataUrl: string) => void) => () => void;
  closePreviewWindow: () => void;
  relaunchApp: () => void;
  selectFile: (filters: FileFilter[]) => Promise<string | null>;
  getPlugins: () => Promise<PluginManifest[]>;
  installPlugin: (zipPath: string) => Promise<{ success: boolean; error?: string }>;
  uninstallPlugin: (folderName: string) => Promise<{ success: boolean; error?: string }>;
  readPluginFile: (pluginId: string, filePath: string) => Promise<string | null>;
  selectFolder: () => Promise<string | null>;
  updateShortcuts: (shortcuts: ShortcutsConfig, multiScreenshot: boolean, fastScreenshot?: boolean, screenshotDelay?: number) => void;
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
  setAutoclickerConfig: (hotkey: string, interval: number, intervalUnit: 'ms' | 's' | 'm', button: 'left' | 'right' | 'middle', randomizeMs: number, clickDelay: number) => void;
  onAutoclickerStateChanged: (callback: (isActive: boolean) => void) => () => void;
  onWindowMaximized: (callback: (isMaximized: boolean) => void) => () => void;
  onWindowFullscreen?: (callback: (isFullscreen: boolean) => void) => () => void;
  setHumanTyperConfig: (startHotkey: string, pauseHotkey: string, stopHotkey: string, config: HumanTyperConfig) => void;
  startHumanTyping: (text: string, config: HumanTyperConfig) => void;
  stopHumanTyping: () => void;
  pauseHumanTyping: () => void;
  resumeHumanTyping?: () => void;
  onHumanTyperState: (callback: (isActive: boolean) => void) => () => void;
  onHumanTyperPaused: (callback: (isPaused: boolean) => void) => () => void;
  updateAiKey: (key: string) => void;
  analyzeText: (data: AnalyzeTextRequest) => Promise<AiTextResponse>;
  humanizeText: (data: HumanizeTextRequest) => Promise<AiTextResponse>;
  sendWebhook: (url: string, filePath: string, message?: string) => Promise<{ success: boolean; status?: number; text?: string; error?: string }>;
  verifyPluginZip: (zipPath: string) => Promise<{ valid: boolean; error?: string }>;
  updateHumanTyperText: (text: string) => void;
  getAppVersion: () => Promise<string>;
}

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}
