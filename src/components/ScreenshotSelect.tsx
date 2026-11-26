import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Square, Maximize, X } from 'lucide-react';
import { useSettings } from '../contexts/SettingsContext';
import { t, type Lang } from '../i18n/texts';

function isMultiScreenshotEnabled(): boolean {
  const settingsStr = localStorage.getItem('tesseradesk-settings');
  if (!settingsStr) return false;
  try {
    const settings = JSON.parse(settingsStr) as { multiScreenshot?: unknown };
    return !!settings.multiScreenshot;
  } catch (err) {
    console.warn('Failed to parse screenshot settings:', err);
    return false;
  }
}

function clampToViewport(clientX: number, clientY: number) {
  return {
    x: Math.max(0, Math.min(clientX, window.innerWidth)),
    y: Math.max(0, Math.min(clientY, window.innerHeight)),
  };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load screenshot image'));
    img.src = src;
  });
}

const ScreenshotSelect: React.FC = () => {
  const { language } = useSettings();
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [startPos, setStartPos] = useState({ x: 0, y: 0 });
  const [currentPos, setCurrentPos] = useState({ x: 0, y: 0 });
  const startPosRef = useRef({ x: 0, y: 0 });
  const [windowSize, setWindowSize] = useState({ width: window.innerWidth, height: window.innerHeight });
  const [mode, setMode] = useState<'rectangle' | 'fullscreen'>('rectangle');

  useEffect(() => {
    const handleResize = () => setWindowSize({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', handleResize);
    
    const unsubScreenshot = window.electronAPI?.onScreenshotData?.((data) => {
      setIsDrawing(false);
      startPosRef.current = { x: 0, y: 0 };
      setStartPos({ x: 0, y: 0 });
      setCurrentPos({ x: 0, y: 0 });
      setWindowSize({ width: window.innerWidth, height: window.innerHeight });
      setDataUrl(data);
    });
    window.electronAPI?.requestScreenshotData?.();
    
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        window.electronAPI?.closePreviewWindow();
        window.close();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      unsubScreenshot?.();
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const captureFullScreen = () => {
    if (!dataUrl) return;
    const multiMode = isMultiScreenshotEnabled();
    window.electronAPI?.sendCroppedScreenshot(dataUrl, multiMode);
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (!dataUrl) return;
    if ((e.target as HTMLElement).closest('.screenshot-toolbar')) return;

    if (mode === 'fullscreen') {
      captureFullScreen();
      return;
    }

    const pos = clampToViewport(e.clientX, e.clientY);
    startPosRef.current = pos;
    setIsDrawing(true);
    setStartPos(pos);
    setCurrentPos(pos);
  };

  const completeCrop = useCallback(async (clientX: number, clientY: number) => {
    if (!dataUrl) return;
    setIsDrawing(false);

    const endPos = clampToViewport(clientX, clientY);
    const start = startPosRef.current;

    const cssX = Math.min(start.x, endPos.x);
    const cssY = Math.min(start.y, endPos.y);
    const cssWidth = Math.abs(endPos.x - start.x);
    const cssHeight = Math.abs(endPos.y - start.y);

    if (cssWidth < 5 || cssHeight < 5) {
      // Too small, probably a click, just cancel
      window.electronAPI?.closePreviewWindow();
      return;
    }

    try {
      const img = await loadImage(dataUrl);
      if (!img.naturalWidth || !img.naturalHeight || !window.innerWidth || !window.innerHeight) {
        return;
      }

      const imageScaleX = img.naturalWidth / window.innerWidth;
      const imageScaleY = img.naturalHeight / window.innerHeight;

      const x = Math.max(0, Math.min(Math.round(cssX * imageScaleX), img.naturalWidth - 1));
      const y = Math.max(0, Math.min(Math.round(cssY * imageScaleY), img.naturalHeight - 1));
      const width = Math.max(1, Math.min(Math.round(cssWidth * imageScaleX), img.naturalWidth - x));
      const height = Math.max(1, Math.min(Math.round(cssHeight * imageScaleY), img.naturalHeight - y));

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, x, y, width, height, 0, 0, width, height);
        const croppedDataUrl = canvas.toDataURL('image/png');
        const multiMode = isMultiScreenshotEnabled();

        window.electronAPI?.sendCroppedScreenshot(croppedDataUrl, multiMode);
      }
    } catch (err) {
      console.error('Failed to crop screenshot:', err);
    }
  }, [dataUrl]);

  useEffect(() => {
    if (!isDrawing) return;

    const handleWindowMouseMove = (e: MouseEvent) => {
      setCurrentPos(clampToViewport(e.clientX, e.clientY));
    };

    const handleWindowMouseUp = (e: MouseEvent) => {
      void completeCrop(e.clientX, e.clientY);
    };

    window.addEventListener('mousemove', handleWindowMouseMove);
    window.addEventListener('mouseup', handleWindowMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleWindowMouseMove);
      window.removeEventListener('mouseup', handleWindowMouseUp);
    };
  }, [isDrawing, completeCrop]);

  if (!dataUrl) return null;

  const rectLeft = Math.min(startPos.x, currentPos.x);
  const rectTop = Math.min(startPos.y, currentPos.y);
  const rectWidth = Math.abs(currentPos.x - startPos.x);
  const rectHeight = Math.abs(currentPos.y - startPos.y);

  return (
    <div 
      style={{
        width: '100vw',
        height: '100vh',
        overflow: 'hidden',
        position: 'relative',
        cursor: 'crosshair',
        backgroundImage: `url(${dataUrl})`,
        backgroundSize: '100vw 100vh',
        userSelect: 'none'
      }}
      onMouseDown={handleMouseDown}
    >
      {/* Dim overlay using borders to leave a transparent hole */}
      <div style={{
        position: 'absolute',
        left: 0,
        top: 0,
        right: 0,
        bottom: 0,
        borderStyle: 'solid',
        borderColor: 'rgba(0,0,0,0.5)',
        borderTopWidth: isDrawing ? rectTop : (mode === 'rectangle' ? windowSize.height : 0),
        borderBottomWidth: isDrawing ? windowSize.height - rectTop - rectHeight : 0,
        borderLeftWidth: isDrawing ? rectLeft : 0,
        borderRightWidth: isDrawing ? windowSize.width - rectLeft - rectWidth : 0,
        boxSizing: 'border-box',
        pointerEvents: 'none',
        transition: isDrawing ? 'none' : 'border-width 0.2s'
      }}>
        {isDrawing && (
          <div style={{ width: '100%', height: '100%', border: '1px solid #00a8ff', boxSizing: 'border-box', position: 'relative' }}>
            <div style={{
              position: 'absolute',
              bottom: '-25px',
              right: '-1px',
              background: 'rgba(0,0,0,0.7)',
              color: 'white',
              padding: '2px 6px',
              borderRadius: '4px',
              fontSize: '12px',
              whiteSpace: 'nowrap'
            }}>
              {Math.round(rectWidth)} x {Math.round(rectHeight)}
            </div>
          </div>
        )}
      </div>

      {/* Floating Toolbar */}
      <div className="screenshot-toolbar" style={{
        position: 'absolute',
        top: '20px',
        left: '50%',
        transform: 'translateX(-50%)',
        display: 'flex',
        gap: '8px',
        background: 'rgba(30, 30, 30, 0.8)',
        backdropFilter: 'blur(10px)',
        padding: '8px',
        borderRadius: '8px',
        border: '1px solid rgba(255,255,255,0.1)',
        boxShadow: '0 4px 15px rgba(0,0,0,0.5)',
        zIndex: 100
      }}>
        <button 
          style={{ background: mode === 'rectangle' ? 'rgba(255,255,255,0.2)' : 'transparent', border: 'none', color: 'white', padding: '6px 12px', borderRadius: '4px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}
          onClick={(e) => { e.stopPropagation(); setMode('rectangle'); }}
          title={t(language as Lang, 'screenshotRect')}
          aria-label={t(language as Lang, 'screenshotRect')}
        >
          <Square size={16} />
        </button>
        <button 
          style={{ background: mode === 'fullscreen' ? 'rgba(255,255,255,0.2)' : 'transparent', border: 'none', color: 'white', padding: '6px 12px', borderRadius: '4px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}
          onClick={(e) => { e.stopPropagation(); setMode('fullscreen'); }}
          title={t(language as Lang, 'screenshotFullScreen')}
          aria-label={t(language as Lang, 'screenshotFullScreen')}
        >
          <Maximize size={16} />
        </button>
        <div style={{ width: '1px', background: 'rgba(255,255,255,0.2)', margin: '0 4px' }} />
        <button 
          style={{ background: 'transparent', border: 'none', color: '#ff4444', padding: '6px 12px', borderRadius: '4px', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
          onClick={(e) => { e.stopPropagation(); window.electronAPI?.closePreviewWindow(); window.close(); }}
          title={t(language as Lang, 'cancel')}
          aria-label={t(language as Lang, 'cancel')}
        >
          <X size={16} />
        </button>
      </div>

    </div>
  );
};

export default ScreenshotSelect;
