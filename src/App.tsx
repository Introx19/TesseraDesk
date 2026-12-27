import { useState, useEffect, useRef, lazy, Suspense, type CSSProperties } from 'react';
import { Pin, X, Minus, Square, PanelLeftClose, PanelRightClose, ExternalLink, ArrowLeft } from 'lucide-react';
import Stopwatch from './components/Stopwatch';
import MiniTimer from './components/MiniTimer';
import Reminders from './components/Reminders';
import NotificationPopup from './components/NotificationPopup';
import Calculator from './components/Calculator';
import Tasks from './components/Tasks';
import Notes from './components/Notes';
import ToolWindowShell from './components/ToolWindowShell';
import Settings from './components/Settings';
import Library from './components/Library';
import ScreenshotSelect from './components/ScreenshotSelect';
import ScreenshotCountdown from './components/ScreenshotCountdown';
import ScreenshotPreview from './components/ScreenshotPreview';
import Onboarding from './components/Onboarding';
import WhatsNewModal from './components/WhatsNewModal';
import { checkWhatsNew } from './utils/whatsNew';
import SplashAnimation from './components/SplashAnimation';
import Sidebar from './components/Sidebar';
import CommandPalette from './components/CommandPalette';
import ReminderScheduler from './components/ReminderScheduler';
import { useSettings } from './contexts/SettingsContext';
import { useModal } from './contexts/ModalContext';
import { getToolConfig } from './config/toolsRegistry';
import { parseRoute, isPreviewRoute, getPluginIdFromRoute } from './utils/route';
import { t, type Lang } from './i18n/texts';
import { playSoundEffect } from './utils/sounds';
import type { PluginManifest } from './types/global';

const ImageEditor = lazy(() => import('./components/ImageEditor'));
const PeriodicTable = lazy(() => import('./components/dlc/PeriodicTable'));
const Graphs = lazy(() => import('./components/dlc/Graphs'));
const Formulas = lazy(() => import('./components/dlc/Formulas'));
const Integrals = lazy(() => import('./components/dlc/Integrals'));
const Converter = lazy(() => import('./components/dlc/Converter'));
const WorldClock = lazy(() => import('./components/dlc/WorldClock'));
const DevTools = lazy(() => import('./components/dlc/DevTools'));
const AutoClicker = lazy(() => import('./components/dlc/AutoClicker'));
const Numismatics = lazy(() => import('./components/dlc/Numismatics'));
const HumanTyper = lazy(() => import('./components/dlc/HumanTyper'));
const SuperHumanizer = lazy(() => import('./components/dlc/SuperHumanizer'));
const CreatorStudio = lazy(() => import('./components/dlc/CreatorStudio'));
const VideoToGif = lazy(() => import('./components/dlc/VideoToGif'));
const PluginShell = lazy(() => import('./components/dlc/PluginShell'));

type AppDragStyle = CSSProperties & { WebkitAppRegion?: 'drag' | 'no-drag' };

function matchesShortcut(e: KeyboardEvent, shortcut: string): boolean {
  if (!shortcut) return false;
  const parts = shortcut.split('+').map(p => p.trim()).filter(Boolean);
  if (parts.length === 0) return false;
  let needCmdCtrl = false;
  let needAlt = false;
  let needShift = false;
  let keyPart = '';
  for (const part of parts) {
    const lower = part.toLowerCase();
    if (lower === 'commandorcontrol' || lower === 'ctrl' || lower === 'control' || lower === 'cmd' || lower === 'meta') {
      needCmdCtrl = true;
    } else if (lower === 'alt') {
      needAlt = true;
    } else if (lower === 'shift') {
      needShift = true;
    } else {
      keyPart = part;
    }
  }
  if (!keyPart) return false;
  if ((e.ctrlKey || e.metaKey) !== needCmdCtrl) return false;
  if (e.altKey !== needAlt) return false;
  if (e.shiftKey !== needShift) return false;
  const pressed = e.key.length === 1 ? e.key.toUpperCase() : e.key;
  return pressed.toLowerCase() === keyPart.toLowerCase() || (e.code === `Key${keyPart.toUpperCase()}`);
}

function App() {


  const [rawActiveTab, setActiveTab] = useState<string>('stopwatch');
  const [rawWallpaperTool, setWallpaperTool] = useState<string>(() => {
    try {
      return localStorage.getItem('tesseradesk-wallpaper-tool') || 'library';
    } catch {
      return 'library';
    }
  });
  const [isPinned, setIsPinned] = useState(false);
  const [isCompact, setIsCompact] = useState(false);
  const [isMini, setIsMini] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const [miniAnimating, setMiniAnimating] = useState(false);
  const [showWhatsNew, setShowWhatsNew] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);

  const [plugins, setPlugins] = useState<PluginManifest[]>([]);
  const [pluginsLoaded, setPluginsLoaded] = useState<boolean>(() => !window.electronAPI?.getPlugins);

  const refreshPlugins = () => {
    if (window.electronAPI?.getPlugins) {
      window.electronAPI.getPlugins().then(list => {
        setPlugins(list);
      }).catch(e => console.error('FAILED TO LOAD PLUGINS:', e)).finally(() => {
        setPluginsLoaded(true);
      });
    }
  };

  useEffect(() => {
    refreshPlugins();
    const unsub = window.electronAPI?.onPluginsChanged?.(() => {
      refreshPlugins();
    });
    return () => {
      unsub?.();
    };
  }, []);
  
  const [showSplash, setShowSplash] = useState(() => {
    if (window.location.hash) return false;
    return !sessionStorage.getItem('splashPlayed');
  });
  const [appVisible, setAppVisible] = useState(() => {
    if (window.location.hash) return true;
    return !!sessionStorage.getItem('splashPlayed');
  });

  const {
    language,
    pinnedTools,
    pinnedOrder,
    multiScreenshot,
    fastScreenshot,
    screenshotAllDisplays,
    screenshotDelay,
    saveFastScreenshotDisk,
    volume,
    oledProtection,
    customScreenshotFolder,
    commandPaletteHotkey,
    extendedMode,
    activeTools,
    wallpaperAutoRestore,
    wallpaperDisplayId,
  } = useSettings();

  const wallpaperRestoredRef = useRef(false);
  useEffect(() => {
    if (wallpaperRestoredRef.current) return;
    wallpaperRestoredRef.current = true;
    if (parseRoute(window.location.hash) !== '') return;
    if (!extendedMode || !activeTools.wallpaper || !wallpaperAutoRestore) return;
    const timer = setTimeout(() => {
      void (async () => {
        try {
          await window.electronAPI?.setWallpaperEnabled?.(true);
          await window.electronAPI?.setWallpaperTarget?.('wallpaper', wallpaperDisplayId ?? undefined, true);
        } catch {
          // Ignore auto-restore errors on unsupported platforms
        }
      })();
    }, 1200);
    return () => clearTimeout(timer);
  }, [extendedMode, activeTools.wallpaper, wallpaperAutoRestore, wallpaperDisplayId]);

  useEffect(() => {
    const currentRoute = parseRoute(window.location.hash);
    if (currentRoute !== '' || isCompact) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (parseRoute(window.location.hash) !== '' || isCompact) return;
      const activeCombo = commandPaletteHotkey ?? 'CommandOrControl+K';
      if (matchesShortcut(e, activeCombo)) {
        e.preventDefault();
        setShowCommandPalette(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isCompact, commandPaletteHotkey]);

  const isToolOrphaned = (tab: string): boolean => {
    if (tab.startsWith('plugin-') && pluginsLoaded) {
      const pid = getPluginIdFromRoute(tab);
      return !pid || !plugins.some(p => p.id === pid);
    }
    if (tab === 'numismatics') {
      return !(extendedMode && activeTools.numismatics);
    }
    const dlcKeys = [
      'periodicTable', 'desmos', 'formulas', 'integrals', 'converter',
      'worldClock', 'devTools', 'autoclicker', 'humanTyper', 'superHumanizer', 'creatorStudio', 'videoToGif',
    ] as const;
    if ((dlcKeys as readonly string[]).includes(tab)) {
      return !activeTools[tab as (typeof dlcKeys)[number]];
    }
    return false;
  };
  const activeTab = isToolOrphaned(rawActiveTab) ? 'library' : rawActiveTab;
  const wallpaperTool = isToolOrphaned(rawWallpaperTool) ? 'library' : rawWallpaperTool;

  useEffect(() => {
    if (parseRoute(window.location.hash) !== 'wallpaper') return;
    try {
      localStorage.setItem('tesseradesk-wallpaper-tool', wallpaperTool);
    } catch {
      // Ignore storage quota or private mode errors
    }
  }, [wallpaperTool]);

  useEffect(() => {
    if (window.location.hash) return;
    const size = getToolConfig(activeTab)?.minSize;
    if (size && window.electronAPI?.ensureMinimumSize && !isCompact) {
      // Main window includes the 60px fixed Sidebar alongside tool content
      window.electronAPI.ensureMinimumSize(size.width + 60, size.height);
    }
  }, [activeTab, isCompact]);

  const shouldShowWhatsNewRef = useRef<boolean | null>(null);

  useEffect(() => {
    if (shouldShowWhatsNewRef.current === null) {
      shouldShowWhatsNewRef.current =
        !window.location.hash &&
        Boolean(localStorage.getItem('tesseradesk-tutorial-seen')) &&
        checkWhatsNew();
    }
    if (!shouldShowWhatsNewRef.current) return;

    const delay = !sessionStorage.getItem('splashPlayed') ? 2800 : 0; // Wait for splash (2200ms) + 600ms delay
    const timer = setTimeout(() => setShowWhatsNew(true), delay);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    let cleanupFn: (() => void) | undefined;
    if (window.electronAPI?.onWindowMaximized) {
      cleanupFn = window.electronAPI.onWindowMaximized((maximized) => {
        setIsMaximized(maximized);
      });
    }
    return () => {
      if (cleanupFn) cleanupFn();
    };
  }, []);



  const [isOpaque, setIsOpaque] = useState(() => {
    return localStorage.getItem('tesseradesk-opaque') === 'true';
  });


  const [oledOffset, setOledOffset] = useState({ x: 0, y: 0 });
  const activeOledOffset = oledProtection ? oledOffset : { x: 0, y: 0 };

  useEffect(() => {
    if (!oledProtection) {
      return;
    }
    const interval = setInterval(() => {
      const x = Math.floor(Math.random() * 5) - 2;
      const y = Math.floor(Math.random() * 5) - 2;
      setOledOffset({ x, y });
    }, 120000); // 2 minutes
    return () => clearInterval(interval);
  }, [oledProtection]);

  const volumeRef = useRef(volume);
  useEffect(() => { volumeRef.current = volume; }, [volume]);
  const languageRef = useRef(language);
  useEffect(() => { languageRef.current = language; }, [language]);

  useEffect(() => {
    let cleanupFn: (() => void) | undefined;
    if (window.electronAPI && window.electronAPI.onFastScreenshotDone) {
      cleanupFn = window.electronAPI.onFastScreenshotDone((dataUrl: string) => {
        playSoundEffect('shutter', volumeRef.current ?? 50, false);
        window.electronAPI?.showNotification(
          t(languageRef.current as Lang, 'screenshotDoneTitle'),
          t(languageRef.current as Lang, 'screenshotDoneBody'),
          dataUrl
        );
      });
    }
    return () => {
      if (cleanupFn) cleanupFn();
    };
  }, []);

  useEffect(() => {
    localStorage.setItem('tesseradesk-opaque', String(isOpaque));
    if (isOpaque) document.body.classList.add('opaque-bg');
    else document.body.classList.remove('opaque-bg');
  }, [isOpaque]);

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'tesseradesk-opaque' && e.newValue !== null) {
        setIsOpaque(e.newValue === 'true');
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const hash = window.location.hash;
  // Имя маршрута сравниваем точно (не через includes), иначе плагин с "calc", "notes" и т.п. в id открывал бы встроенный инструмент
  const route = parseRoute(hash);
  const isPreview = isPreviewRoute(route);

  useEffect(() => {
    if (hash && route !== 'wallpaper' && route !== 'screenshot-select' && route !== 'screenshot-countdown' && !isPreview) {
      const toolId = route;
      let size = getToolConfig(toolId)?.minSize;
      if (!size && toolId.startsWith('plugin-')) {
        const pluginId = getPluginIdFromRoute(toolId);
        const matched = pluginId ? plugins.find(p => p.id === pluginId) : undefined;
        const minW = typeof matched?.windowSize?.minWidth === 'number' ? Math.max(300, matched.windowSize.minWidth) : 400;
        const minH = typeof matched?.windowSize?.minHeight === 'number' ? Math.max(240, matched.windowSize.minHeight) : 400;
        size = { width: minW, height: minH };
      }
      if (size && window.electronAPI?.ensureMinimumSize) {
        window.electronAPI.ensureMinimumSize(size.width, size.height);
      }
    }
  }, [hash, route, isPreview, plugins]);
  
  // Хуки должны вызываться до любых ранних return (правила хуков React), поэтому этот блок стоит здесь.
  const modal = useModal();
  const miniTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (miniTimerRef.current) clearTimeout(miniTimerRef.current);
    };
  }, []);

  useEffect(() => {
    // Диалоги обновления показывает только главное окно; у окон-инструментов есть hash
    if (hash || !window.electronAPI) return;
    const unsub1 = window.electronAPI.onUpdateAvailable(async () => {
      if (await modal.confirm({
        title: t(language as Lang, 'updateNewVersionTitle'),
        message: t(language as Lang, 'updateNewVersionMsg'),
        okText: t(language as Lang, 'updateBtn'),
        cancelText: t(language as Lang, 'laterBtn')
      })) {
        window.electronAPI?.downloadUpdate();
      }
    });
    const unsub2 = window.electronAPI.onUpdateDownloaded(async () => {
      if (await modal.confirm({
         title: t(language as Lang, 'updateReadyTitle'),
         message: t(language as Lang, 'updateReadyMsg'),
         okText: t(language as Lang, 'restartBtn'),
         cancelText: t(language as Lang, 'laterBtn')
      })) {
         window.electronAPI?.installUpdate();
      }
    });
    return () => {
      unsub1();
      unsub2();
    };
  }, [language, modal, hash]);

  // Render Popups / specific tools if launched via hash
  if (route === 'notification') return <NotificationPopup />;
  if (isPreview) return <ScreenshotPreview />;
  if (route === 'image-editor') return <Suspense fallback={null}><ImageEditor /></Suspense>;

  if (route === 'screenshot-select') return <ScreenshotSelect />;
  if (route === 'screenshot-countdown') return <ScreenshotCountdown />;
  if (route === 'stopwatch') return <ToolWindowShell><Stopwatch /></ToolWindowShell>;
  if (route === 'minitimer') return <ToolWindowShell><MiniTimer /></ToolWindowShell>;
  if (route === 'reminders') return <ToolWindowShell><Reminders /></ToolWindowShell>;
  if (route === 'calc') return <ToolWindowShell><Calculator /></ToolWindowShell>;
  if (route === 'tasks') return <ToolWindowShell><Tasks /></ToolWindowShell>;
  if (route === 'notes') return <ToolWindowShell><Notes /></ToolWindowShell>;
  if (route === 'periodicTable') return <ToolWindowShell><Suspense fallback={null}><PeriodicTable /></Suspense></ToolWindowShell>;
  if (route === 'desmos') return <ToolWindowShell><Suspense fallback={null}><Graphs /></Suspense></ToolWindowShell>;
  if (route === 'formulas') return <ToolWindowShell><Suspense fallback={null}><Formulas /></Suspense></ToolWindowShell>;
  if (route === 'integrals') return <ToolWindowShell><Suspense fallback={null}><Integrals /></Suspense></ToolWindowShell>;
  if (route === 'converter') return <ToolWindowShell><Suspense fallback={null}><Converter /></Suspense></ToolWindowShell>;
  if (route === 'worldClock') return <ToolWindowShell><Suspense fallback={null}><WorldClock /></Suspense></ToolWindowShell>;
  if (route === 'devTools') return <ToolWindowShell><Suspense fallback={null}><DevTools /></Suspense></ToolWindowShell>;
  if (route === 'autoclicker') return <ToolWindowShell><Suspense fallback={null}><AutoClicker /></Suspense></ToolWindowShell>;
  if (route === 'numismatics') return <ToolWindowShell><Suspense fallback={null}><Numismatics /></Suspense></ToolWindowShell>;
  if (route === 'humanTyper') return <ToolWindowShell><Suspense fallback={null}><HumanTyper /></Suspense></ToolWindowShell>;
  if (route === 'superHumanizer') return <ToolWindowShell><Suspense fallback={null}><SuperHumanizer /></Suspense></ToolWindowShell>;
  if (route === 'creatorStudio') return <ToolWindowShell><Suspense fallback={null}><CreatorStudio onPluginsChange={refreshPlugins} /></Suspense></ToolWindowShell>;
  if (route === 'videoToGif') return <ToolWindowShell><Suspense fallback={null}><VideoToGif /></Suspense></ToolWindowShell>;
  
  const routePluginId = getPluginIdFromRoute(route);
  if (routePluginId !== null) {
    const pluginId = routePluginId;
    const plugin = plugins.find(p => p.id === pluginId);
    if (plugin) {
      return <ToolWindowShell edgeToEdge={Boolean(plugin.windowSize?.edgeToEdge)}><Suspense fallback={null}><PluginShell key={plugin.id} plugin={plugin} /></Suspense></ToolWindowShell>;
    } else if (!pluginsLoaded) {
      return <ToolWindowShell>{null}</ToolWindowShell>;
    } else {
      return <ToolWindowShell><div className="p-4 text-red-500">{t(language as Lang, 'pluginLoadingNotFound').replace('{id}', pluginId)}</div></ToolWindowShell>;
    }
  }
  if (route === 'wallpaper') {
    const renderWallpaperContent = () => {
      if (wallpaperTool === 'library') {
        return (
          <Library
            plugins={plugins}
            onOpenTool={(tool) => setWallpaperTool(tool)}
            openPaint={() => window.electronAPI?.openPaint()}
            takeScreenshot={() => window.electronAPI?.takeScreenshot(multiScreenshot, fastScreenshot, screenshotDelay, saveFastScreenshotDisk, customScreenshotFolder, screenshotAllDisplays)}
          />
        );
      }
      const wpPluginId = getPluginIdFromRoute(wallpaperTool);
      if (wpPluginId !== null) {
        const plugin = plugins.find(p => p.id === wpPluginId);
        if (plugin) {
          return <Suspense fallback={null}><PluginShell key={plugin.id} plugin={plugin} /></Suspense>;
        }
        return !pluginsLoaded ? null : <div className="p-4 text-red-500">{t(language as Lang, 'pluginLoadingNotFound').replace('{id}', wpPluginId)}</div>;
      }
      switch (wallpaperTool) {
        case 'stopwatch': return <Stopwatch />;
        case 'minitimer': return <MiniTimer />;
        case 'reminders': return <Reminders />;
        case 'calc': return <Calculator />;
        case 'tasks': return <Tasks />;
        case 'notes': return <Notes />;
        case 'periodicTable': return <Suspense fallback={null}><PeriodicTable /></Suspense>;
        case 'desmos': return <Suspense fallback={null}><Graphs /></Suspense>;
        case 'formulas': return <Suspense fallback={null}><Formulas /></Suspense>;
        case 'integrals': return <Suspense fallback={null}><Integrals /></Suspense>;
        case 'converter': return <Suspense fallback={null}><Converter /></Suspense>;
        case 'worldClock': return <Suspense fallback={null}><WorldClock /></Suspense>;
        case 'devTools': return <Suspense fallback={null}><DevTools /></Suspense>;
        case 'autoclicker': return <Suspense fallback={null}><AutoClicker /></Suspense>;
        case 'numismatics': return <Suspense fallback={null}><Numismatics /></Suspense>;
        case 'humanTyper': return <Suspense fallback={null}><HumanTyper /></Suspense>;
        case 'superHumanizer': return <Suspense fallback={null}><SuperHumanizer /></Suspense>;
        case 'creatorStudio': return <Suspense fallback={null}><CreatorStudio onPluginsChange={refreshPlugins} /></Suspense>;
        case 'videoToGif': return <Suspense fallback={null}><VideoToGif /></Suspense>;
        default: return null;
      }
    };

    const wpPluginId = getPluginIdFromRoute(wallpaperTool);
    const activePlugin = wpPluginId !== null ? plugins.find(p => p.id === wpPluginId) : undefined;
    const isEdgeToEdge = Boolean(activePlugin?.windowSize?.edgeToEdge);

    return (
      <div style={{ width: '100vw', height: '100vh', background: 'var(--bg-modal)', position: 'relative', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        {wallpaperTool !== 'library' && (
          isEdgeToEdge ? (
            <button
              type="button"
              className="action-btn"
              onClick={() => setWallpaperTool('library')}
              title={t(language as Lang, 'libTitle')}
              aria-label={t(language as Lang, 'libTitle')}
              style={{
                position: 'fixed',
                top: '10px',
                right: '12px',
                zIndex: 50,
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '5px 10px',
                fontSize: '0.82em',
                background: 'var(--bg-modal)',
                border: '1px solid var(--glass-border)',
                borderRadius: '999px',
                boxShadow: '0 4px 12px rgba(0,0,0,0.35)',
              }}
            >
              <ArrowLeft size={14} />
              <span>{t(language as Lang, 'libTitle')}</span>
            </button>
          ) : (
            <div style={{ flexShrink: 0, display: 'flex', justifyContent: 'flex-end', padding: '8px 14px 4px' }}>
              <button
                type="button"
                className="action-btn"
                onClick={() => setWallpaperTool('library')}
                title={t(language as Lang, 'libTitle')}
                aria-label={t(language as Lang, 'libTitle')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '5px 10px',
                  fontSize: '0.82em',
                  background: 'var(--bg-card)',
                  border: '1px solid var(--glass-border)',
                  borderRadius: '999px',
                }}
              >
                <ArrowLeft size={14} />
                <span>{t(language as Lang, 'libTitle')}</span>
              </button>
            </div>
          )
        )}
        <div
          style={{
            flex: 1,
            minHeight: 0,
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            ...(wallpaperTool !== 'library' && !isEdgeToEdge ? { padding: '4px 16px 16px' } : {}),
          }}
        >
          {renderWallpaperContent()}
        </div>
      </div>
    );
  }
  if (route === 'library') return (
    <ToolWindowShell>
      <Library 
        plugins={plugins}
        onOpenTool={(tool) => {
          window.electronAPI?.openToolWindow(tool);
          window.electronAPI?.windowClose();
        }}
        openPaint={() => {
          window.electronAPI?.openPaint();
          window.electronAPI?.windowClose();
        }}
        takeScreenshot={() => {
          window.electronAPI?.takeScreenshot(multiScreenshot, fastScreenshot, screenshotDelay, saveFastScreenshotDisk, customScreenshotFolder, screenshotAllDisplays);
          window.electronAPI?.windowClose();
        }}
      />
    </ToolWindowShell>
  );

  if (hash && hash !== '#/') {
    return (
      <div style={{ color: 'white', padding: 20, background: '#111', height: '100vh' }}>
        <h2>{t(language as Lang, 'unhandledRoute')}</h2>
        <p>{hash}</p>
      </div>
    );
  }

  const togglePin = () => {
    const newPin = !isPinned;
    setIsPinned(newPin);
    if (window.electronAPI && !isCompact) { 
      window.electronAPI.setAlwaysOnTop(newPin);
    }
  };

  const toggleCompact = () => {
    if (miniTimerRef.current) {
      clearTimeout(miniTimerRef.current);
      miniTimerRef.current = null;
    }
    setMiniAnimating(false);
    const newCompact = !isCompact;
    setIsCompact(newCompact);
    setIsMini(false);
    
    const pinnedCount = pinnedOrder ? pinnedOrder.filter(id => pinnedTools?.[id]).length : 0;
    const height = Math.max(380, 20 + 16 + (Math.max(pinnedCount, 4) * 38) + 160);

    if (window.electronAPI) {
        window.electronAPI.setCompactMode(newCompact, height);
        if (!newCompact) {
            window.electronAPI.setAlwaysOnTop(isPinned);
        }
    }
  };

  const toggleMini = () => {
    if (miniAnimating) return;
    if (!isMini) {
      // Collapse: animate out → resize → show mini
      setMiniAnimating(true);
      if (miniTimerRef.current) clearTimeout(miniTimerRef.current);
      miniTimerRef.current = setTimeout(() => {
        miniTimerRef.current = null;
        setIsMini(true);
        localStorage.setItem('td-mini', 'true');
        window.electronAPI?.setMiniMode(true);
        setTimeout(() => setMiniAnimating(false), 50);
      }, 350);
    } else {
      // Expand: prepare compressed state → resize → animate in
      setMiniAnimating(true);
      window.electronAPI?.setMiniMode(false);
      setIsMini(false);
      localStorage.setItem('td-mini', 'false');
      // Small delay to let React mount the sidebar in its compressed state, then trigger CSS transition
      setTimeout(() => setMiniAnimating(false), 20);
    }
  };

  const openToolOption = (tool: string) => {
    if (tool === 'superHumanizer' && window.electronAPI) {
      window.electronAPI.openToolWindow(tool);
      return;
    }
    if (tool.startsWith('plugin-') && window.electronAPI) {
      const pluginId = getPluginIdFromRoute(tool);
      const matched = pluginId ? plugins.find(p => p.id === pluginId) : undefined;
      if (matched?.openInWindow) {
        window.electronAPI.openToolWindow(tool);
        return;
      }
    }
    if (isCompact && window.electronAPI) {
      window.electronAPI.openToolWindow(tool);
    } else {
      setActiveTab(tool);
    }
  };

  const openPaint = () => {
    if (window.electronAPI) window.electronAPI.openPaint();
  };

  


  const takeScreenshot = () => {
    if (window.electronAPI) window.electronAPI.takeScreenshot(multiScreenshot, fastScreenshot, screenshotDelay, saveFastScreenshotDisk, customScreenshotFolder, screenshotAllDisplays);
  };

  const activePluginId = activeTab.startsWith('plugin-') ? getPluginIdFromRoute(activeTab) : null;
  const matchedPlugin = activePluginId !== null
    ? plugins.find(p => p.id === activePluginId)
    : undefined;

  return (
    <>
    {showSplash && (
      <SplashAnimation 
        onExpandStart={() => setAppVisible(true)}
        onComplete={() => {
          sessionStorage.setItem('splashPlayed', 'true');
          setShowSplash(false);
        }} 
      />
    )}
    <Onboarding /><ReminderScheduler />
    {showWhatsNew && !showSplash && <WhatsNewModal onClose={() => setShowWhatsNew(false)} />}
    <CommandPalette
      isOpen={showCommandPalette && !isCompact}
      onClose={() => setShowCommandPalette(false)}
      plugins={plugins}
      onSelectTool={openToolOption}
      takeScreenshot={takeScreenshot}
      openPaint={openPaint}
    />

    <div className="app-container" style={{ 
      flexDirection: isCompact ? 'column' : 'row', 
      height: '100vh',
      borderRadius: isMaximized ? '0px' : (isCompact && isMini) ? '20px' : '12px',
      transform: `translate(${activeOledOffset.x}px, ${activeOledOffset.y}px)`,
      transition: 'transform 1s ease',
      opacity: appVisible ? 1 : 0,
      pointerEvents: appVisible ? 'auto' : 'none'
    }}>
      {!isCompact && (
        <div
          className="titlebar-drag-region"
          onDoubleClick={(e) => {
            if ((e.target as HTMLElement).closest('button, .window-controls, .titlebar-controls')) return;
            toggleCompact();
          }}
        >
          <div className="titlebar-controls">
            {activeTab !== 'settings' && (
              <button
                className="win-btn"
                style={{ WebkitAppRegion: 'no-drag' } as AppDragStyle}
                onClick={(e) => { e.stopPropagation(); window.electronAPI?.openToolWindow(activeTab); }}
                title={t(language as Lang, 'openInSeparateWindow')}
                aria-label={t(language as Lang, 'openInSeparateWindow')}
              >
                <ExternalLink size={14} />
              </button>
            )}
            <button
              className={`win-btn pin ${isPinned ? 'active' : ''}`}
              onClick={togglePin}
              title={t(language as Lang, 'alwaysOnTop')}
              aria-label={t(language as Lang, 'alwaysOnTop')}
            >
              <Pin size={14} />
            </button>
            <button
              className="win-btn"
              onClick={toggleCompact}
              title={t(language as Lang, 'compactWidgetMode')}
              aria-label={t(language as Lang, 'compactWidgetMode')}
            >
              <PanelLeftClose size={14} />
            </button>
            <div className="titlebar-controls" style={{ marginLeft: 'auto' }}>
            {window.electronAPI?.windowMinimize && (
              <button
                className="win-btn minimize"
                onClick={() => window.electronAPI?.windowMinimize()}
                title={t(language as Lang, 'minimizeWindow')}
                aria-label={t(language as Lang, 'minimizeWindow')}
              >
                <Minus size={14} />
              </button>
            )}
            {window.electronAPI?.windowToggleMaximize && (
              <button
                className="win-btn maximize"
                onClick={() => window.electronAPI?.windowToggleMaximize?.()}
                title={t(language as Lang, 'maximizeWindow')}
                aria-label={t(language as Lang, 'maximizeWindow')}
              >
                {isMaximized ? <Square size={12} style={{transform: 'scale(0.8)'}} /> : <Square size={12} />}
              </button>
            )}
            <button
              className="win-btn close"
              onClick={() => window.electronAPI?.windowClose()}
              title={t(language as Lang, 'closeWindow')}
              aria-label={t(language as Lang, 'closeWindow')}
            >
              <X size={14} />
            </button>
          </div>
        </div>
        </div>
      )}

      {/* MINI MODE overlay - glowing accent button */}
      {isCompact && isMini && (
        <div
          onClick={toggleMini}
          title={t(language as Lang, 'expandWindow')}
          aria-label={t(language as Lang, 'expandWindow')}
          style={{
            position: 'absolute', inset: 0,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            cursor: 'pointer', zIndex: 999,
            background: 'transparent',
            WebkitAppRegion: 'drag',
          } as AppDragStyle}
        >
          <div style={{
            width: '34px',
            height: '34px',
            borderRadius: '50%',
            background: 'var(--accent)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 0 12px var(--accent-glow), 0 0 28px var(--accent-glow)',
            flexShrink: 0,
            WebkitAppRegion: 'no-drag',
          } as AppDragStyle}>
            <PanelRightClose size={18} style={{ color: '#000', strokeWidth: 2.5 }} />
          </div>
        </div>
      )}

      {(!isCompact || !isMini) && (
        <Sidebar 
          isCompact={isCompact} 
          isMini={isMini} 
          miniAnimating={miniAnimating} 
          activeTab={activeTab} 
          plugins={plugins} 
          openToolOption={openToolOption} 
          toggleMini={toggleMini} 
          toggleCompact={toggleCompact} 
          takeScreenshot={takeScreenshot} 
          openPaint={openPaint} 
          isOpaque={isOpaque} 
          setIsOpaque={setIsOpaque} 
        />
      )}



      {/* Главная область не размонтируется в компактном режиме, а только прячется: иначе уход в виджет убивал бы идущий таймер и секундомер */}
      <div className="main-content" style={{ display: isCompact ? 'none' : undefined }}>
          <div style={{ display: activeTab === 'stopwatch' ? 'contents' : 'none' }}>
            <Stopwatch visible={activeTab === 'stopwatch' && !isCompact} />
          </div>
          
          <div style={{ display: activeTab === 'minitimer' ? 'contents' : 'none' }}>
            <MiniTimer />
          </div>
          {activeTab === 'reminders' && <Reminders />}
          <div style={{ display: activeTab === 'calc' ? 'contents' : 'none' }}>
            <Calculator visible={activeTab === 'calc' && !isCompact} />
          </div>
          {activeTab === 'tasks' && <Tasks />}
          {activeTab === 'notes' && <Notes />}
          <Suspense fallback={null}>
            {activeTab === 'periodicTable' && <PeriodicTable />}
            {activeTab === 'desmos' && <Graphs />}
            {activeTab === 'formulas' && <Formulas />}
            {activeTab === 'integrals' && <Integrals />}
            {activeTab === 'converter' && <Converter />}
            {activeTab === 'worldClock' && <WorldClock />}
            {activeTab === 'devTools' && <DevTools />}
            {activeTab === 'autoclicker' && <AutoClicker />}
            {activeTab === 'numismatics' && <Numismatics />}
            {activeTab === 'humanTyper' && <HumanTyper />}
            {activeTab === 'superHumanizer' && <SuperHumanizer />}
            {activeTab === 'creatorStudio' && <CreatorStudio onPluginsChange={refreshPlugins} />}
            {activeTab === 'videoToGif' && <VideoToGif />}
          </Suspense>
          {activeTab === 'settings' && <Settings onPluginsChange={refreshPlugins} />}
          {activeTab === 'library' && <Library onOpenTool={openToolOption} openPaint={openPaint} takeScreenshot={takeScreenshot} plugins={plugins} />}
          {activeTab.startsWith('plugin-') && (
            matchedPlugin ? (
              <Suspense fallback={null}>
                <PluginShell key={matchedPlugin.id} plugin={matchedPlugin} />
              </Suspense>
            ) : (
              <div className="p-4 text-red-500">{t(language as Lang, 'pluginLoadingNotFound').replace('{id}', getPluginIdFromRoute(activeTab) ?? activeTab)}</div>
            )
          )}
      </div>
    </div>
    </>
  );
}

export default App;
