import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Square,
  Maximize,
  X,
  Copy,
  Save,
  Paintbrush,
  Check,
  Monitor,
  MonitorUp,
  Zap,
  Pipette,
  Timer,
} from 'lucide-react';
import { useSettings } from '../contexts/SettingsContext';
import { t, type Lang } from '../i18n/texts';
import { rgbToHex, stitchDisplayBundle } from '../utils/screenshotHelpers';

interface SelectionRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

type DragMode =
  | { type: 'draw'; startX: number; startY: number }
  | { type: 'move'; startX: number; startY: number; orig: SelectionRect }
  | { type: 'resize'; handle: ResizeHandle; startX: number; startY: number; orig: SelectionRect };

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

function applyResize(
  orig: SelectionRect,
  handle: ResizeHandle,
  dx: number,
  dy: number,
  maxW: number,
  maxH: number
): SelectionRect {
  let left = orig.x;
  let top = orig.y;
  let right = orig.x + orig.width;
  let bottom = orig.y + orig.height;
  const minSize = 10;

  if (handle.includes('w')) {
    left = Math.max(0, Math.min(orig.x + dx, right - minSize));
  }
  if (handle.includes('e')) {
    right = Math.min(maxW, Math.max(orig.x + orig.width + dx, left + minSize));
  }
  if (handle.includes('n')) {
    top = Math.max(0, Math.min(orig.y + dy, bottom - minSize));
  }
  if (handle.includes('s')) {
    bottom = Math.min(maxH, Math.max(orig.y + orig.height + dy, top + minSize));
  }

  return {
    x: left,
    y: top,
    width: Math.max(minSize, right - left),
    height: Math.max(minSize, bottom - top),
  };
}

const HANDLE_CURSORS: Record<ResizeHandle, string> = {
  nw: 'nwse-resize',
  se: 'nwse-resize',
  ne: 'nesw-resize',
  sw: 'nesw-resize',
  n: 'ns-resize',
  s: 'ns-resize',
  e: 'ew-resize',
  w: 'ew-resize',
};

const HANDLE_POSITIONS: Record<ResizeHandle, React.CSSProperties> = {
  nw: { top: '-5px', left: '-5px' },
  n: { top: '-5px', left: '50%', transform: 'translateX(-50%)' },
  ne: { top: '-5px', right: '-5px' },
  e: { top: '50%', right: '-5px', transform: 'translateY(-50%)' },
  se: { bottom: '-5px', right: '-5px' },
  s: { bottom: '-5px', left: '50%', transform: 'translateX(-50%)' },
  sw: { bottom: '-5px', left: '-5px' },
  w: { top: '50%', left: '-5px', transform: 'translateY(-50%)' },
};

const LOUPE_SIZE = 112;
const LOUPE_SAMPLE = 11;

const ScreenshotSelect: React.FC = () => {
  const { language } = useSettings();
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [dragType, setDragType] = useState<DragMode['type'] | null>(null);
  const [startPos, setStartPos] = useState({ x: 0, y: 0 });
  const [currentPos, setCurrentPos] = useState({ x: 0, y: 0 });
  const [selection, setSelection] = useState<SelectionRect | null>(null);
  const [windowSize, setWindowSize] = useState({ width: window.innerWidth, height: window.innerHeight });
  const [imageSize, setImageSize] = useState<{ width: number; height: number } | null>(null);
  const [mode, setMode] = useState<'rectangle' | 'fullscreen'>('rectangle');
  const [instantCopy, setInstantCopy] = useState(false);
  const [showDelayMenu, setShowDelayMenu] = useState(false);
  const [isAllDisplaysSpan, setIsAllDisplaysSpan] = useState(false);
  const [displayCount, setDisplayCount] = useState(1);
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number } | null>(null);
  const [pickedHex, setPickedHex] = useState<string>('#000000');
  const [hexToast, setHexToast] = useState<string | null>(null);

  const dragModeRef = useRef<DragMode | null>(null);
  const instantCopyRef = useRef(instantCopy);
  useEffect(() => {
    instantCopyRef.current = instantCopy;
  }, [instantCopy]);
  const sourceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const loupeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const hexToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    window.electronAPI?.getDisplays?.()
      .then((list) => {
        if (Array.isArray(list)) {
          setDisplayCount(list.length);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    return () => {
      if (hexToastTimerRef.current) {
        clearTimeout(hexToastTimerRef.current);
      }
    };
  }, []);

  const resetOverlayState = useCallback((nextDataUrl: string | null) => {
    setIsDrawing(false);
    setDragType(null);
    setShowDelayMenu(false);
    dragModeRef.current = null;
    setStartPos({ x: 0, y: 0 });
    setCurrentPos({ x: 0, y: 0 });
    setSelection(null);
    setWindowSize({ width: window.innerWidth, height: window.innerHeight });
    setImageSize(null);
    setMode('rectangle');
    setDataUrl(nextDataUrl);
  }, []);

  useEffect(() => {
    const handleResize = () => setWindowSize({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', handleResize);

    const unsubScreenshot = window.electronAPI?.onScreenshotData?.((data) => {
      setIsAllDisplaysSpan(false);
      resetOverlayState(data);
    });

    const unsubDisplays = window.electronAPI?.onScreenshotDisplays?.((bundle) => {
      void (async () => {
        try {
          const stitched = await stitchDisplayBundle(bundle);
          if (!stitched) return;
          if (bundle.autoCapture) {
            const multiMode = isMultiScreenshotEnabled();
            window.electronAPI?.sendCroppedScreenshot(
              stitched,
              multiMode,
              instantCopyRef.current ? 'copy' : undefined
            );
            return;
          }
          setIsAllDisplaysSpan(true);
          resetOverlayState(stitched);
        } catch (err) {
          console.error('Failed to stitch display bundle:', err);
        }
      })();
    });

    return () => {
      unsubScreenshot?.();
      unsubDisplays?.();
      window.removeEventListener('resize', handleResize);
    };
  }, [resetOverlayState]);

  useEffect(() => {
    if (!dataUrl) {
      sourceCanvasRef.current = null;
      return;
    }
    let cancelled = false;
    loadImage(dataUrl)
      .then((img) => {
        if (cancelled || img.naturalWidth <= 0 || img.naturalHeight <= 0) return;
        setImageSize({ width: img.naturalWidth, height: img.naturalHeight });
        try {
          const off = document.createElement('canvas');
          off.width = img.naturalWidth;
          off.height = img.naturalHeight;
          const ctx = off.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0);
            sourceCanvasRef.current = off;
          }
        } catch {
          sourceCanvasRef.current = null;
        }
      })
      .catch(() => {
        // Handled during crop if image fails to load
      });
    return () => {
      cancelled = true;
    };
  }, [dataUrl]);

  const cropSelectionToDataUrl = useCallback(
    async (rect: SelectionRect): Promise<string | null> => {
      if (!dataUrl) return null;
      try {
        const img = await loadImage(dataUrl);
        if (!img.naturalWidth || !img.naturalHeight || !window.innerWidth || !window.innerHeight) {
          return null;
        }

        const imageScaleX = img.naturalWidth / window.innerWidth;
        const imageScaleY = img.naturalHeight / window.innerHeight;

        const x = Math.max(0, Math.min(Math.round(rect.x * imageScaleX), img.naturalWidth - 1));
        const y = Math.max(0, Math.min(Math.round(rect.y * imageScaleY), img.naturalHeight - 1));
        const width = Math.max(1, Math.min(Math.round(rect.width * imageScaleX), img.naturalWidth - x));
        const height = Math.max(1, Math.min(Math.round(rect.height * imageScaleY), img.naturalHeight - y));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;

        ctx.drawImage(img, x, y, width, height, 0, 0, width, height);
        return canvas.toDataURL('image/png');
      } catch (err) {
        console.error('Failed to crop screenshot:', err);
        return null;
      }
    },
    [dataUrl]
  );

  const finalizeAction = useCallback(
    async (rect: SelectionRect, action?: 'preview' | 'copy' | 'editor') => {
      const croppedDataUrl = await cropSelectionToDataUrl(rect);
      if (!croppedDataUrl) return;
      const multiMode = isMultiScreenshotEnabled();
      window.electronAPI?.sendCroppedScreenshot(croppedDataUrl, multiMode, action);
    },
    [cropSelectionToDataUrl]
  );

  const saveSelectionToFile = useCallback(
    async (rect: SelectionRect) => {
      const croppedDataUrl = await cropSelectionToDataUrl(rect);
      if (!croppedDataUrl) return;
      const filename = `TesseraDesk_Screenshot_${Date.now()}.png`;
      if (window.electronAPI?.saveImageFile) {
        const res = await window.electronAPI.saveImageFile(croppedDataUrl, filename, 'png');
        if (res.saved) {
          window.electronAPI?.closePreviewWindow?.();
        }
        return;
      }
      const a = document.createElement('a');
      a.href = croppedDataUrl;
      a.download = filename;
      a.click();
      window.electronAPI?.closePreviewWindow?.();
    },
    [cropSelectionToDataUrl]
  );

  const captureFullScreen = useCallback(() => {
    if (!dataUrl) return;
    const multiMode = isMultiScreenshotEnabled();
    window.electronAPI?.sendCroppedScreenshot(
      dataUrl,
      multiMode,
      instantCopyRef.current ? 'copy' : undefined
    );
  }, [dataUrl]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showDelayMenu) {
          setShowDelayMenu(false);
          return;
        }
        if (selection) {
          setSelection(null);
          setIsDrawing(false);
          setDragType(null);
          dragModeRef.current = null;
          return;
        }
        window.electronAPI?.closePreviewWindow();
        window.close();
        return;
      }

      if (selection) {
        if (e.key === 'Enter') {
          e.preventDefault();
          void finalizeAction(selection, undefined);
          return;
        }
        if ((e.ctrlKey || e.metaKey) && (e.code === 'KeyC' || e.key.toLowerCase() === 'c' || e.key === 'с')) {
          e.preventDefault();
          void finalizeAction(selection, 'copy');
          return;
        }
        if ((e.ctrlKey || e.metaKey) && (e.code === 'KeyS' || e.key.toLowerCase() === 's' || e.key === 'ы')) {
          e.preventDefault();
          void saveSelectionToFile(selection);
          return;
        }
      } else if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.code === 'KeyC' || e.key.toLowerCase() === 'c' || e.key === 'с')) {
        if (cursorPos && pickedHex) {
          e.preventDefault();
          void navigator.clipboard?.writeText?.(pickedHex);
          setHexToast(t(language as Lang, 'ssHexCopied').replace('{hex}', pickedHex));
          if (hexToastTimerRef.current) clearTimeout(hexToastTimerRef.current);
          hexToastTimerRef.current = setTimeout(() => {
            setHexToast(null);
            hexToastTimerRef.current = null;
          }, 1500);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selection, showDelayMenu, cursorPos, pickedHex, language, finalizeAction, saveSelectionToFile]);

  // Update pixel loupe & HEX swatch whenever cursor moves
  useEffect(() => {
    if (!cursorPos || !sourceCanvasRef.current || !loupeCanvasRef.current) return;
    if (window.innerWidth <= 0 || window.innerHeight <= 0) return;

    const src = sourceCanvasRef.current;
    const loupe = loupeCanvasRef.current;
    const scaleX = src.width / window.innerWidth;
    const scaleY = src.height / window.innerHeight;
    const px = Math.max(0, Math.min(Math.round(cursorPos.x * scaleX), src.width - 1));
    const py = Math.max(0, Math.min(Math.round(cursorPos.y * scaleY), src.height - 1));

    try {
      const srcCtx = src.getContext('2d');
      if (srcCtx && typeof srcCtx.getImageData === 'function') {
        const pixel = srcCtx.getImageData(px, py, 1, 1).data;
        setPickedHex(rgbToHex(pixel[0], pixel[1], pixel[2]));
      }

      const lCtx = loupe.getContext('2d');
      if (lCtx && typeof lCtx.drawImage === 'function') {
        const half = Math.floor(LOUPE_SAMPLE / 2);
        lCtx.clearRect(0, 0, LOUPE_SIZE, LOUPE_SIZE);
        lCtx.imageSmoothingEnabled = false;
        lCtx.drawImage(
          src,
          Math.max(0, px - half),
          Math.max(0, py - half),
          LOUPE_SAMPLE,
          LOUPE_SAMPLE,
          0,
          0,
          LOUPE_SIZE,
          LOUPE_SIZE
        );
      }
    } catch {
      // Ignore canvas read errors in restricted or mocked environments
    }
  }, [cursorPos, dataUrl]);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (!dataUrl) return;
    if ((e.target as HTMLElement).closest('.screenshot-toolbar')) return;
    if ((e.target as HTMLElement).closest('.selection-actions')) return;
    setShowDelayMenu(false);

    if (mode === 'fullscreen') {
      captureFullScreen();
      return;
    }

    const pos = clampToViewport(e.clientX, e.clientY);
    setSelection(null);
    dragModeRef.current = { type: 'draw', startX: pos.x, startY: pos.y };
    setDragType('draw');
    setIsDrawing(true);
    setStartPos(pos);
    setCurrentPos(pos);
  };

  const handleSelectionMoveStart = (e: React.MouseEvent) => {
    if (!selection) return;
    e.stopPropagation();
    const pos = clampToViewport(e.clientX, e.clientY);
    dragModeRef.current = {
      type: 'move',
      startX: pos.x,
      startY: pos.y,
      orig: { ...selection },
    };
    setDragType('move');
    setIsDrawing(true);
  };

  const handleResizeStart = (handle: ResizeHandle, e: React.MouseEvent) => {
    if (!selection) return;
    e.stopPropagation();
    const pos = clampToViewport(e.clientX, e.clientY);
    dragModeRef.current = {
      type: 'resize',
      handle,
      startX: pos.x,
      startY: pos.y,
      orig: { ...selection },
    };
    setDragType('resize');
    setIsDrawing(true);
  };

  useEffect(() => {
    if (!isDrawing) return;

    const handleWindowMouseMove = (e: MouseEvent) => {
      const pos = clampToViewport(e.clientX, e.clientY);
      setCursorPos(pos);
      const drag = dragModeRef.current;
      if (!drag) return;

      if (drag.type === 'draw') {
        setCurrentPos(pos);
      } else if (drag.type === 'move') {
        const dx = pos.x - drag.startX;
        const dy = pos.y - drag.startY;
        const nextX = Math.max(0, Math.min(drag.orig.x + dx, window.innerWidth - drag.orig.width));
        const nextY = Math.max(0, Math.min(drag.orig.y + dy, window.innerHeight - drag.orig.height));
        setSelection({ ...drag.orig, x: nextX, y: nextY });
      } else if (drag.type === 'resize') {
        const dx = pos.x - drag.startX;
        const dy = pos.y - drag.startY;
        setSelection(applyResize(drag.orig, drag.handle, dx, dy, window.innerWidth, window.innerHeight));
      }
    };

    const handleWindowMouseUp = (e: MouseEvent) => {
      const drag = dragModeRef.current;
      dragModeRef.current = null;
      setDragType(null);
      setIsDrawing(false);
      if (!drag) return;

      const endPos = clampToViewport(e.clientX, e.clientY);
      if (drag.type === 'draw') {
        const rect: SelectionRect = {
          x: Math.min(drag.startX, endPos.x),
          y: Math.min(drag.startY, endPos.y),
          width: Math.abs(endPos.x - drag.startX),
          height: Math.abs(endPos.y - drag.startY),
        };
        if (rect.width < 5 || rect.height < 5) {
          window.electronAPI?.closePreviewWindow();
          return;
        }
        if (instantCopyRef.current) {
          void finalizeAction(rect, 'copy');
          return;
        }
        setSelection(rect);
      }
    };

    window.addEventListener('mousemove', handleWindowMouseMove);
    window.addEventListener('mouseup', handleWindowMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleWindowMouseMove);
      window.removeEventListener('mouseup', handleWindowMouseUp);
    };
  }, [isDrawing, finalizeAction]);

  if (!dataUrl) return null;

  const activeRect: SelectionRect | null = selection
    ? selection
    : isDrawing && dragType === 'draw'
    ? {
        x: Math.min(startPos.x, currentPos.x),
        y: Math.min(startPos.y, currentPos.y),
        width: Math.abs(currentPos.x - startPos.x),
        height: Math.abs(currentPos.y - startPos.y),
      }
    : null;

  const scaleX = imageSize && windowSize.width > 0 ? imageSize.width / windowSize.width : window.devicePixelRatio || 1;
  const scaleY = imageSize && windowSize.height > 0 ? imageSize.height / windowSize.height : window.devicePixelRatio || 1;
  const nearBottom = activeRect ? activeRect.y + activeRect.height + 52 > windowSize.height : false;

  const showLoupe = Boolean(
    cursorPos &&
      mode === 'rectangle' &&
      (!selection || (isDrawing && dragType === 'resize'))
  );

  const loupeLeft = cursorPos
    ? cursorPos.x + 24 + LOUPE_SIZE + 16 > windowSize.width
      ? cursorPos.x - LOUPE_SIZE - 28
      : cursorPos.x + 20
    : 0;
  const loupeTop = cursorPos
    ? cursorPos.y + 24 + LOUPE_SIZE + 54 > windowSize.height
      ? Math.max(8, cursorPos.y - LOUPE_SIZE - 64)
      : cursorPos.y + 20
    : 0;

  return (
    <div
      style={{
        width: '100vw',
        height: '100vh',
        overflow: 'hidden',
        position: 'relative',
        cursor: mode === 'rectangle' ? 'crosshair' : 'pointer',
        backgroundImage: `url(${dataUrl})`,
        backgroundSize: '100vw 100vh',
        userSelect: 'none',
      }}
      onMouseDown={handleMouseDown}
      onMouseMove={(e) => {
        if (!isDrawing) {
          setCursorPos(clampToViewport(e.clientX, e.clientY));
        }
      }}
      onMouseLeave={() => {
        if (!isDrawing) setCursorPos(null);
      }}
    >
      {/* Dim overlay using borders to leave a transparent hole */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          right: 0,
          bottom: 0,
          borderStyle: 'solid',
          borderColor: 'rgba(0,0,0,0.5)',
          borderTopWidth: activeRect ? activeRect.y : mode === 'rectangle' ? windowSize.height : 0,
          borderBottomWidth: activeRect ? Math.max(0, windowSize.height - activeRect.y - activeRect.height) : 0,
          borderLeftWidth: activeRect ? activeRect.x : 0,
          borderRightWidth: activeRect ? Math.max(0, windowSize.width - activeRect.x - activeRect.width) : 0,
          boxSizing: 'border-box',
          pointerEvents: 'none',
          transition: activeRect || isDrawing ? 'none' : 'border-width 0.2s',
        }}
      />

      {/* Interactive selection box with 8 resize handles */}
      {activeRect && (
        <div
          style={{
            position: 'absolute',
            left: activeRect.x,
            top: activeRect.y,
            width: activeRect.width,
            height: activeRect.height,
            border: '1.5px solid #00a8ff',
            boxSizing: 'border-box',
            cursor: selection ? 'move' : 'crosshair',
            pointerEvents: selection ? 'auto' : 'none',
          }}
          onMouseDown={handleSelectionMoveStart}
          onDoubleClick={(e) => {
            e.stopPropagation();
            if (selection) void finalizeAction(selection, undefined);
          }}
        >
          {/* Size badge */}
          <div
            style={{
              position: 'absolute',
              ...(activeRect.y < 26 ? { top: '4px' } : { top: '-26px' }),
              left: 0,
              background: 'rgba(0,0,0,0.78)',
              color: 'white',
              padding: '2px 7px',
              borderRadius: '4px',
              fontSize: '12px',
              whiteSpace: 'nowrap',
              pointerEvents: 'none',
            }}
          >
            {Math.round(activeRect.width * scaleX)} x {Math.round(activeRect.height * scaleY)}
          </div>

          {selection &&
            (Object.keys(HANDLE_POSITIONS) as ResizeHandle[]).map((handle) => (
              <div
                key={handle}
                onMouseDown={(e) => handleResizeStart(handle, e)}
                style={{
                  position: 'absolute',
                  width: '10px',
                  height: '10px',
                  borderRadius: '2px',
                  background: '#ffffff',
                  border: '1.5px solid #00a8ff',
                  cursor: HANDLE_CURSORS[handle],
                  ...HANDLE_POSITIONS[handle],
                }}
              />
            ))}

          {/* Floating Quick Action Bar after releasing mouse */}
          {selection && (
            <div
              className="selection-actions"
              onMouseDown={(e) => e.stopPropagation()}
              style={{
                position: 'absolute',
                ...(nearBottom
                  ? { top: activeRect.y < 46 ? '8px' : '-44px' }
                  : { bottom: '-44px' }),
                right: 0,
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                background: 'rgba(24, 24, 28, 0.92)',
                backdropFilter: 'blur(10px)',
                padding: '5px 8px',
                borderRadius: '8px',
                border: '1px solid rgba(255,255,255,0.16)',
                boxShadow: '0 6px 20px rgba(0,0,0,0.55)',
                zIndex: 110,
                whiteSpace: 'nowrap',
              }}
            >
              <button
                type="button"
                onClick={() => void finalizeAction(selection, 'copy')}
                title={`${t(language as Lang, 'copy')} (Ctrl+C)`}
                aria-label={t(language as Lang, 'copy')}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#ffffff',
                  padding: '5px 7px',
                  borderRadius: '5px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <Copy size={15} />
              </button>
              <button
                type="button"
                onClick={() => void saveSelectionToFile(selection)}
                title={`${t(language as Lang, 'save')} (Ctrl+S)`}
                aria-label={t(language as Lang, 'save')}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#ffffff',
                  padding: '5px 7px',
                  borderRadius: '5px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <Save size={15} />
              </button>
              <button
                type="button"
                onClick={() => void finalizeAction(selection, 'editor')}
                title={t(language as Lang, 'openPaint')}
                aria-label={t(language as Lang, 'openPaint')}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#ffffff',
                  padding: '5px 7px',
                  borderRadius: '5px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <Paintbrush size={15} />
              </button>
              <button
                type="button"
                onClick={() => void finalizeAction(selection, undefined)}
                title={t(language as Lang, 'ssConfirmPreview')}
                aria-label={t(language as Lang, 'ssConfirmPreview')}
                style={{
                  background: '#10b981',
                  border: 'none',
                  color: '#ffffff',
                  padding: '5px 8px',
                  borderRadius: '5px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <Check size={15} />
              </button>
              <button
                type="button"
                onClick={() => setSelection(null)}
                title={t(language as Lang, 'cancel')}
                aria-label={t(language as Lang, 'cancel')}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#ff6666',
                  padding: '5px 7px',
                  borderRadius: '5px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <X size={15} />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Pixel Magnifier & HEX Color Picker */}
      {showLoupe && cursorPos && (
        <div
          style={{
            position: 'absolute',
            left: loupeLeft,
            top: loupeTop,
            width: `${LOUPE_SIZE}px`,
            background: 'rgba(18, 18, 22, 0.9)',
            border: '1px solid rgba(255,255,255,0.22)',
            borderRadius: '8px',
            overflow: 'hidden',
            boxShadow: '0 8px 24px rgba(0,0,0,0.55)',
            pointerEvents: 'none',
            zIndex: 95,
          }}
        >
          <div style={{ position: 'relative', width: `${LOUPE_SIZE}px`, height: `${LOUPE_SIZE}px` }}>
            <canvas ref={loupeCanvasRef} width={LOUPE_SIZE} height={LOUPE_SIZE} style={{ display: 'block' }} />
            <div
              style={{
                position: 'absolute',
                left: '50%',
                top: '50%',
                width: '10px',
                height: '10px',
                transform: 'translate(-50%, -50%)',
                border: '1px solid #00a8ff',
                boxShadow: '0 0 0 1px rgba(0,0,0,0.7)',
              }}
            />
          </div>
          <div style={{ padding: '4px 6px', fontSize: '11px', color: '#e5e7eb', display: 'flex', flexDirection: 'column', gap: '2px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontFamily: 'monospace' }}>
              <span
                style={{
                  width: '10px',
                  height: '10px',
                  borderRadius: '2px',
                  background: pickedHex,
                  border: '1px solid rgba(255,255,255,0.4)',
                  flexShrink: 0,
                }}
              />
              <span>{pickedHex}</span>
            </div>
            <div style={{ fontSize: '10px', opacity: 0.75, display: 'flex', justifyContent: 'space-between' }}>
              <span>
                {Math.round(cursorPos.x * scaleX)}, {Math.round(cursorPos.y * scaleY)}
              </span>
              <Pipette size={10} />
            </div>
            {!selection && (
              <div style={{ fontSize: '10px', opacity: 0.7 }}>{t(language as Lang, 'ssCopyHexHint')}</div>
            )}
          </div>
        </div>
      )}

      {/* HEX Copied Toast */}
      {hexToast && (
        <div
          role="status"
          style={{
            position: 'absolute',
            top: '70px',
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'rgba(20, 20, 24, 0.92)',
            color: '#ffffff',
            padding: '5px 12px',
            borderRadius: '999px',
            fontSize: '12px',
            border: '1px solid rgba(255,255,255,0.2)',
            zIndex: 120,
            pointerEvents: 'none',
          }}
        >
          {hexToast}
        </div>
      )}

      {/* Floating Toolbar */}
      <div
        className="screenshot-toolbar"
        style={{
          position: 'absolute',
          top: '20px',
          left: '50%',
          transform: 'translateX(-50%)',
          display: 'flex',
          gap: '6px',
          background: 'rgba(30, 30, 30, 0.85)',
          backdropFilter: 'blur(10px)',
          padding: '8px',
          borderRadius: '8px',
          border: '1px solid rgba(255,255,255,0.1)',
          boxShadow: '0 4px 15px rgba(0,0,0,0.5)',
          zIndex: 100,
        }}
      >
        <button
          type="button"
          style={{
            background: mode === 'rectangle' ? 'rgba(255,255,255,0.2)' : 'transparent',
            border: 'none',
            color: 'white',
            padding: '6px 12px',
            borderRadius: '4px',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
          }}
          onClick={(e) => {
            e.stopPropagation();
            setMode('rectangle');
          }}
          title={t(language as Lang, 'screenshotRect')}
          aria-label={t(language as Lang, 'screenshotRect')}
        >
          <Square size={16} />
        </button>
        <button
          type="button"
          style={{
            background: mode === 'fullscreen' ? 'rgba(255,255,255,0.2)' : 'transparent',
            border: 'none',
            color: 'white',
            padding: '6px 12px',
            borderRadius: '4px',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
          }}
          onClick={(e) => {
            e.stopPropagation();
            setSelection(null);
            setMode('fullscreen');
          }}
          title={t(language as Lang, 'screenshotFullScreen')}
          aria-label={t(language as Lang, 'screenshotFullScreen')}
        >
          <Maximize size={16} />
        </button>
        {displayCount > 1 && (
          <>
            <button
              type="button"
              style={{
                background: 'transparent',
                border: 'none',
                color: 'white',
                padding: '6px 10px',
                borderRadius: '4px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
              }}
              onClick={(e) => {
                e.stopPropagation();
                window.electronAPI?.captureAllDisplays?.(false);
              }}
              title={t(language as Lang, 'ssSpanAllScreens')}
              aria-label={t(language as Lang, 'ssSpanAllScreens')}
            >
              <Monitor size={16} />
            </button>
            <button
              type="button"
              style={{
                background: 'transparent',
                border: 'none',
                color: 'white',
                padding: '6px 10px',
                borderRadius: '4px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
              }}
              onClick={(e) => {
                e.stopPropagation();
                window.electronAPI?.captureAllDisplays?.(true);
              }}
              title={t(language as Lang, 'ssAllScreensCapture')}
              aria-label={t(language as Lang, 'ssAllScreensCapture')}
            >
              <MonitorUp size={16} />
            </button>
          </>
        )}
        <button
          type="button"
          style={{
            background: instantCopy ? 'rgba(16, 185, 129, 0.35)' : 'transparent',
            border: instantCopy ? '1px solid rgba(16, 185, 129, 0.7)' : '1px solid transparent',
            color: instantCopy ? '#6ee7b7' : 'white',
            padding: '6px 10px',
            borderRadius: '4px',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
          }}
          onClick={(e) => {
            e.stopPropagation();
            setInstantCopy((prev) => !prev);
          }}
          title={t(language as Lang, 'ssInstantCopy')}
          aria-label={t(language as Lang, 'ssInstantCopy')}
          aria-pressed={instantCopy}
        >
          <Zap size={16} />
        </button>
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
          <button
            type="button"
            style={{
              background: showDelayMenu ? 'rgba(255,255,255,0.2)' : 'transparent',
              border: 'none',
              color: 'white',
              padding: '6px 10px',
              borderRadius: '4px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
            }}
            onClick={(e) => {
              e.stopPropagation();
              setShowDelayMenu((prev) => !prev);
            }}
            title={t(language as Lang, 'ssDelayCapture')}
            aria-label={t(language as Lang, 'ssDelayCapture')}
            aria-expanded={showDelayMenu}
          >
            <Timer size={16} />
          </button>
          {showDelayMenu && (
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                position: 'absolute',
                top: 'calc(100% + 8px)',
                left: '50%',
                transform: 'translateX(-50%)',
                display: 'flex',
                gap: '4px',
                background: 'rgba(24, 24, 28, 0.94)',
                backdropFilter: 'blur(10px)',
                padding: '6px',
                borderRadius: '8px',
                border: '1px solid rgba(255,255,255,0.16)',
                boxShadow: '0 6px 20px rgba(0,0,0,0.55)',
                zIndex: 120,
                whiteSpace: 'nowrap',
              }}
            >
              {[3, 5, 10].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  data-testid={`delay-sec-${sec}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowDelayMenu(false);
                    window.electronAPI?.recaptureScreenshotWithDelay?.(sec, isAllDisplaysSpan);
                  }}
                  style={{
                    background: 'rgba(255,255,255,0.08)',
                    border: '1px solid rgba(255,255,255,0.12)',
                    color: '#ffffff',
                    padding: '4px 9px',
                    borderRadius: '5px',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {t(language as Lang, 'ssDelaySec').replace('{n}', String(sec))}
                </button>
              ))}
            </div>
          )}
        </div>
        <div style={{ width: '1px', background: 'rgba(255,255,255,0.2)', margin: '0 4px' }} />
        <button
          type="button"
          style={{
            background: 'transparent',
            border: 'none',
            color: '#ff4444',
            padding: '6px 12px',
            borderRadius: '4px',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
          }}
          onClick={(e) => {
            e.stopPropagation();
            window.electronAPI?.closePreviewWindow();
            window.close();
          }}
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
