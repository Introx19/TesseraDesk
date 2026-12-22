import { useEffect, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { X, Minus, Square, Maximize2, Minimize2 } from 'lucide-react';
import { useWindowSize } from '../hooks/useWindowSize';
import { t, type Lang } from '../i18n/texts';

function readStoredLanguage(): Lang {
  try {
    const raw = localStorage.getItem('tesseradesk-settings');
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed === 'object' && parsed !== null && (parsed as { language?: unknown }).language === 'ru') {
        return 'ru';
      }
    }
  } catch {
    // Ignore storage errors
  }
  return 'en';
}

interface ToolWindowShellProps {
  children: ReactNode;
  edgeToEdge?: boolean;
}

/** Wrapper used for detached floating tool windows.
 * Hides the titlebar when the window is too small so the content
 * gets maximum space, but keeps the close button accessible. */
export default function ToolWindowShell({ children, edgeToEdge = false }: ToolWindowShellProps) {
  const { isXs, isSm } = useWindowSize();
  const [isMaximized, setIsMaximized] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [lang, setLang] = useState<Lang>(() => readStoredLanguage());

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'tesseradesk-settings') {
        setLang(readStoredLanguage());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    const unsubMax = window.electronAPI?.onWindowMaximized?.((maximized) => {
      setIsMaximized(maximized);
    });
    const unsubFull = window.electronAPI?.onWindowFullscreen?.((fullscreen) => {
      setIsFullscreen(fullscreen);
    });
    return () => {
      unsubMax?.();
      unsubFull?.();
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F11') {
        e.preventDefault();
        window.electronAPI?.windowToggleFullscreen?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleTitlebarDoubleClick = (e: MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, .titlebar-controls')) return;
    if (edgeToEdge) {
      window.electronAPI?.windowToggleFullscreen?.();
    } else {
      window.electronAPI?.windowToggleMaximize?.();
    }
  };

  const containerStyle: CSSProperties = {
    flexDirection: 'column',
    position: 'relative',
    ...(edgeToEdge || isMaximized || isFullscreen ? { borderRadius: '0px', boxShadow: 'none' } : {}),
  };

  if (isXs) {
    // Absolute minimal: content fills 100%, tiny drag region at top + compact close button
    return (
      <div className="app-container" style={containerStyle}>
        <div className="titlebar-drag-region" style={{ height: '8px' }}>
          <div className="titlebar-controls" style={{ marginLeft: 'auto', height: '20px' }}>
            <button
              className="win-btn close"
              style={{ width: '20px', height: '20px' }}
              onClick={() => window.electronAPI?.windowClose?.()}
              title={t(lang, 'closeWindow')}
              aria-label={t(lang, 'closeWindow')}
            >
              <X size={11} />
            </button>
          </div>
        </div>
        <div style={{ flex: 1, overflow: 'hidden', padding: edgeToEdge ? 0 : '8px 6px 6px' }}>
          {children}
        </div>
      </div>
    );
  }

  if (isSm) {
    // Small: thin bar with just the close button
    return (
      <div className="app-container" style={containerStyle}>
        <div
          className="titlebar-drag-region"
          style={{ height: '24px' }}
          onDoubleClick={handleTitlebarDoubleClick}
        >
          <div className="titlebar-controls" style={{ marginLeft: 'auto', height: '24px' }}>
            <button
              className="win-btn hide"
              style={{ height: '24px', width: '24px' }}
              onClick={() => window.electronAPI?.windowMinimize?.()}
              title={t(lang, 'minimizeWindow')}
              aria-label={t(lang, 'minimizeWindow')}
            >
              <Minus size={12} />
            </button>
            <button
              className="win-btn close"
              style={{ height: '24px', width: '24px' }}
              onClick={() => window.electronAPI?.windowClose?.()}
              title={t(lang, 'closeWindow')}
              aria-label={t(lang, 'closeWindow')}
            >
              <X size={12} />
            </button>
          </div>
        </div>
        <div style={{ flex: 1, overflow: 'hidden', padding: edgeToEdge ? '24px 0 0 0' : '24px 8px 8px' }}>
          {children}
        </div>
      </div>
    );
  }

  const mainContentStyle: CSSProperties = {
    flex: 1,
    ...(edgeToEdge ? { padding: isFullscreen ? 0 : '36px 0 0 0' } : {}),
  };

  // Normal: regular titlebar with window controls (or floating controls in edgeToEdge fullscreen)
  return (
    <div className="app-container" style={containerStyle}>
      {edgeToEdge && isFullscreen ? (
        <div
          className="titlebar-controls"
          style={{
            position: 'absolute',
            top: 8,
            right: 8,
            zIndex: 50,
            height: 'auto',
            padding: '2px',
            gap: '2px',
            borderRadius: '8px',
            background: 'rgba(0, 0, 0, 0.35)',
            backdropFilter: 'blur(8px)',
          }}
        >
          <button
            className="win-btn fullscreen"
            style={{ width: '28px', height: '28px' }}
            onClick={() => window.electronAPI?.windowToggleFullscreen?.()}
            title={t(lang, 'winExitFullscreen')}
            aria-label={t(lang, 'winExitFullscreen')}
          >
            <Minimize2 size={13} />
          </button>
          <button
            className="win-btn close"
            style={{ width: '28px', height: '28px' }}
            onClick={() => window.electronAPI?.windowClose?.()}
            title={t(lang, 'closeWindow')}
            aria-label={t(lang, 'closeWindow')}
          >
            <X size={13} />
          </button>
        </div>
      ) : (
        <div className="titlebar-drag-region" onDoubleClick={handleTitlebarDoubleClick}>
          <div className="titlebar-controls" style={{ marginLeft: 'auto' }}>
            <button
              className="win-btn hide"
              onClick={() => window.electronAPI?.windowMinimize?.()}
              title={t(lang, 'minimizeWindow')}
              aria-label={t(lang, 'minimizeWindow')}
            >
              <Minus size={14} />
            </button>
            {!edgeToEdge && (
              <button
                className="win-btn maximize"
                onClick={() => window.electronAPI?.windowToggleMaximize?.()}
                title={t(lang, 'maximizeWindow')}
                aria-label={t(lang, 'maximizeWindow')}
              >
                <Square size={12} style={isMaximized && !isFullscreen ? { transform: 'scale(0.8)' } : undefined} />
              </button>
            )}
            <button
              className="win-btn fullscreen"
              onClick={() => window.electronAPI?.windowToggleFullscreen?.()}
              title={isFullscreen ? t(lang, 'winExitFullscreen') : t(lang, 'winFullscreen')}
              aria-label={isFullscreen ? t(lang, 'winExitFullscreen') : t(lang, 'winFullscreen')}
            >
              {isFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            </button>
            <button
              className="win-btn close"
              onClick={() => window.electronAPI?.windowClose?.()}
              title={t(lang, 'closeWindow')}
              aria-label={t(lang, 'closeWindow')}
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}
      <div className="main-content" style={mainContentStyle}>
        {children}
      </div>
    </div>
  );
}
