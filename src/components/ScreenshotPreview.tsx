import React, { useState, useEffect, useRef, useCallback } from 'react';
import { X, Minus, Trash2, Crop, Check, EyeOff, Eye, Eraser, Type, Loader2, ZoomIn, ZoomOut, MousePointer2, Copy, Download } from 'lucide-react';
import Tesseract from 'tesseract.js';
import { useSettings } from '../contexts/SettingsContext';
import { t, type Lang } from '../i18n/texts';

type PointerInputEvent = React.MouseEvent | React.TouchEvent | MouseEvent | TouchEvent;

function getClientPoint(e: PointerInputEvent): { clientX: number; clientY: number } | null {
  if ('touches' in e) {
    if (e.touches.length === 0) {
      if ('changedTouches' in e && e.changedTouches.length > 0) {
        return { clientX: e.changedTouches[0].clientX, clientY: e.changedTouches[0].clientY };
      }
      return null;
    }
    return { clientX: e.touches[0].clientX, clientY: e.touches[0].clientY };
  }
  return { clientX: e.clientX, clientY: e.clientY };
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header?.match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/png';
  const binary = atob(base64 || '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export default function ScreenshotPreview() {
  const { language } = useSettings();
  const [dataUrl, setDataUrl] = useState<string | null>(null);

  // Drawing & Mode state
  const [mode, setMode] = useState<'none' | 'draw' | 'crop' | 'ocr'>('none');
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [showToolbar, setShowToolbar] = useState(true);
  const [color, setColor] = useState('#ff3333');
  const [isEraser, setIsEraser] = useState(false);
  const [isDrawing, setIsDrawing] = useState(false);
  const [isOcrRunning, setIsOcrRunning] = useState(false);
  const [undoStack, setUndoStack] = useState<string[]>([]);

  const [canvasSize, setCanvasSize] = useState({ width: 1, height: 1 });

  const [cropStart, setCropStart] = useState<{ x: number, y: number } | null>(null);
  const [cropEnd, setCropEnd] = useState<{ x: number, y: number } | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'info' | 'error' } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const lastPos = useRef({ x: 0, y: 0 });
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef(true);
  const dataUrlRef = useRef(dataUrl);
  dataUrlRef.current = dataUrl;
  const scaleRef = useRef(scale);
  scaleRef.current = scale;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const showToast = useCallback((message: string, tone: 'success' | 'info' | 'error' = 'success') => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToast({ message, tone });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const unsubScreenshot = window.electronAPI?.onScreenshotData?.((data) => {
      setDataUrl(data);
    });
    window.electronAPI?.requestScreenshotData?.();
    return () => {
      unsubScreenshot?.();
    };
  }, []);

  useEffect(() => {
    if (!dataUrl || !canvasRef.current) return;
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled || !isMountedRef.current || dataUrlRef.current !== dataUrl || !canvasRef.current) return;
      canvasRef.current.width = img.width;
      canvasRef.current.height = img.height;
      setCanvasSize({ width: img.width, height: img.height });
      const ctx = canvasRef.current.getContext('2d');
      if (ctx) {
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
      }
    };
    img.src = dataUrl;
    return () => {
      cancelled = true;
    };
  }, [dataUrl]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const zoomSpeed = 0.002;
      const newScale = Math.min(Math.max(0.2, scaleRef.current - e.deltaY * zoomSpeed), 5);
      setScale(newScale);
      // Auto-center pan when zooming out completely
      if (newScale <= 1) {
        setPan({ x: 0, y: 0 });
      }
    };
    viewport.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      viewport.removeEventListener('wheel', handleWheel);
    };
  }, []);

  const getCoords = useCallback((e: PointerInputEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
    const point = getClientPoint(e);
    if (!point) return { x: 0, y: 0 };

    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    return {
      x: Math.max(0, Math.min((point.clientX - rect.left) * scaleX, canvas.width)),
      y: Math.max(0, Math.min((point.clientY - rect.top) * scaleY, canvas.height))
    };
  }, []);

  const startInteraction = (e: React.MouseEvent | React.TouchEvent) => {
    // If middle click or left click in 'none' mode, we might want to pan
    if ('button' in e && (e.button === 1 || (e.button === 0 && mode === 'none'))) {
      if (scale > 1) {
        setIsPanning(true);
        lastPos.current = { x: e.clientX, y: e.clientY };
      }
      return;
    }

    if ('button' in e && e.button !== 0) return; // Ignore other buttons for drawing/cropping

    setIsDrawing(true);
    const coords = getCoords(e);
    if (mode === 'draw') {
      lastPos.current = coords;
    } else if (mode === 'crop' || mode === 'ocr') {
      setCropStart(coords);
      setCropEnd(coords);
    }
  };

  const processInteraction = useCallback((e: PointerInputEvent) => {
    if (isPanning) {
      const point = getClientPoint(e);
      if (!point) return;
      const dx = point.clientX - lastPos.current.x;
      const dy = point.clientY - lastPos.current.y;
      setPan(p => ({ x: p.x + dx, y: p.y + dy }));
      lastPos.current = { x: point.clientX, y: point.clientY };
      return;
    }

    if (!isDrawing) return;
    const currentPos = getCoords(e);

    if (mode === 'draw') {
      const ctx = canvasRef.current?.getContext('2d');
      if (!ctx || !canvasRef.current) return;

      ctx.beginPath();
      ctx.globalCompositeOperation = isEraser ? 'destination-out' : 'source-over';
      ctx.moveTo(lastPos.current.x, lastPos.current.y);
      ctx.lineTo(currentPos.x, currentPos.y);
      ctx.strokeStyle = isEraser ? 'rgba(0,0,0,1)' : color;
      ctx.lineWidth = isEraser ? Math.max(15, 15 * (canvasRef.current.width / 800)) : Math.max(4, 4 * (canvasRef.current.width / 800));
      ctx.stroke();
      ctx.globalCompositeOperation = 'source-over'; // reset

      lastPos.current = currentPos;
    } else if (mode === 'crop' || mode === 'ocr') {
      setCropEnd(currentPos);
    }
  }, [isPanning, isDrawing, mode, isEraser, color, getCoords]);

  const stopInteraction = useCallback(() => {
    if (isPanning) {
      setIsPanning(false);
      return;
    }
    if (isDrawing && mode === 'draw' && canvasRef.current) {
      setUndoStack(prev => [...prev, canvasRef.current!.toDataURL('image/png')].slice(-50));
    }
    setIsDrawing(false);
  }, [isPanning, isDrawing, mode]);

  const getMergedDataUrl = useCallback(() => {
    if (!dataUrl || !canvasRef.current) return dataUrl;
    const canvas = canvasRef.current;
    const img = imgRef.current;
    const imgWidth = img?.naturalWidth ?? 0;
    const imgHeight = img?.naturalHeight ?? 0;
    const hasLoadedImg = Boolean(img && imgWidth > 0 && imgHeight > 0);
    const canvasMatchesImg =
      canvas.width > 1 &&
      canvas.height > 1 &&
      (!hasLoadedImg || (canvas.width === imgWidth && canvas.height === imgHeight));

    const targetWidth = hasLoadedImg && !canvasMatchesImg ? imgWidth : canvas.width;
    const targetHeight = hasLoadedImg && !canvasMatchesImg ? imgHeight : canvas.height;

    if (targetWidth <= 1 || targetHeight <= 1) {
      return dataUrl;
    }

    const mergedCanvas = document.createElement('canvas');
    mergedCanvas.width = targetWidth;
    mergedCanvas.height = targetHeight;
    const ctx = mergedCanvas.getContext('2d');
    if (ctx) {
      if (img) {
        ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
      }
      if (canvasMatchesImg) {
        ctx.drawImage(canvas, 0, 0);
      }
      return mergedCanvas.toDataURL('image/png');
    }
    return dataUrl;
  }, [dataUrl]);

  const copyScreenshot = useCallback(async () => {
    const merged = getMergedDataUrl();
    if (!merged) return;
    try {
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        const blob = dataUrlToBlob(merged);
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(merged);
      }
      showToast(t(language as Lang, 'screenshotCopied'), 'success');
    } catch (err) {
      console.error(err);
    }
  }, [getMergedDataUrl, language, showToast]);

  const saveScreenshot = useCallback(() => {
    const merged = getMergedDataUrl();
    if (!merged) return;
    const a = document.createElement('a');
    a.href = merged;
    a.download = `FlowDesk_Screenshot_${Date.now()}.png`;
    a.click();
    showToast(t(language as Lang, 'screenshotSaved'), 'success');
  }, [getMergedDataUrl, language, showToast]);

  const closeWindow = useCallback(() => {
    window.electronAPI?.closePreviewWindow?.();
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        if (mode === 'crop' || mode === 'draw' || mode === 'ocr' || cropStart || cropEnd) {
          setCropStart(null);
          setCropEnd(null);
          setMode('none');
        } else {
          closeWindow();
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && (e.code === 'KeyC' || e.key.toLowerCase() === 'c' || e.key === 'с')) {
        if (!window.getSelection()?.toString()) {
          e.preventDefault();
          void copyScreenshot();
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && (e.code === 'KeyS' || e.key.toLowerCase() === 's' || e.key === 'ы')) {
        e.preventDefault();
        saveScreenshot();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && (e.code === 'KeyZ' || e.key === 'z' || e.key === 'я')) {
        e.preventDefault();
        if (undoStack.length === 0) return;
        const newStack = undoStack.slice(0, -1);
        setUndoStack(newStack);

        const ctx = canvasRef.current?.getContext('2d');
        if (ctx && canvasRef.current) {
          ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
          if (newStack.length > 0) {
            const expectedDataUrl = dataUrlRef.current;
            const img = new Image();
            img.onload = () => {
              if (!isMountedRef.current || dataUrlRef.current !== expectedDataUrl || !canvasRef.current) return;
              ctx.drawImage(img, 0, 0);
            };
            img.src = newStack[newStack.length - 1];
          }
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mode, cropStart, cropEnd, undoStack, closeWindow, copyScreenshot, saveScreenshot]);

  // Listen to global mouse events to support dragging outside the canvas
  useEffect(() => {
    if (!isDrawing && !isPanning) return;
    const handleGlobalMouseMove = (e: MouseEvent | TouchEvent) => {
      processInteraction(e);
    };
    const handleGlobalMouseUp = () => {
      stopInteraction();
    };
    window.addEventListener('mousemove', handleGlobalMouseMove);
    window.addEventListener('mouseup', handleGlobalMouseUp);
    window.addEventListener('touchmove', handleGlobalMouseMove);
    window.addEventListener('touchend', handleGlobalMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleGlobalMouseMove);
      window.removeEventListener('mouseup', handleGlobalMouseUp);
      window.removeEventListener('touchmove', handleGlobalMouseMove);
      window.removeEventListener('touchend', handleGlobalMouseUp);
    };
  }, [isDrawing, isPanning, processInteraction, stopInteraction]);

  const getCropBounds = (
    start: { x: number; y: number },
    end: { x: number; y: number },
    canvas: HTMLCanvasElement
  ) => {
    const x = Math.max(0, Math.min(Math.round(Math.min(start.x, end.x)), Math.max(0, canvas.width - 1)));
    const y = Math.max(0, Math.min(Math.round(Math.min(start.y, end.y)), Math.max(0, canvas.height - 1)));
    const w = Math.max(1, Math.min(Math.round(Math.abs(end.x - start.x)), Math.max(1, canvas.width - x)));
    const h = Math.max(1, Math.min(Math.round(Math.abs(end.y - start.y)), Math.max(1, canvas.height - y)));
    return { x, y, w, h };
  };

  const applyCrop = () => {
    if (!cropStart || !cropEnd || !canvasRef.current || !dataUrl) {
      setMode('draw');
      return;
    }

    const { x, y, w, h } = getCropBounds(cropStart, cropEnd, canvasRef.current);

    if (w < 10 || h < 10) {
      setCropStart(null);
      setCropEnd(null);
      setMode('draw');
      return;
    }

    const mergedData = getMergedDataUrl();
    if (!mergedData) {
      setCropStart(null);
      setCropEnd(null);
      setMode('draw');
      return;
    }
    const expectedDataUrl = dataUrl;
    const img = new Image();
    img.onload = () => {
      if (!isMountedRef.current || dataUrlRef.current !== expectedDataUrl) return;
      const cropCanvas = document.createElement('canvas');
      cropCanvas.width = w;
      cropCanvas.height = h;
      const ctx = cropCanvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, x, y, w, h, 0, 0, w, h);
        const newDataUrl = cropCanvas.toDataURL('image/png');
        setDataUrl(newDataUrl);

        // Reset crop state and annotation undo history (pre-crop coordinates are invalid after crop)
        setUndoStack([]);
        setCropStart(null);
        setCropEnd(null);
        setMode('draw');
      }
    };
    img.src = mergedData;
  };

  const cancelCrop = () => {
    setCropStart(null);
    setCropEnd(null);
    setMode('draw');
  };

  const clearCanvas = () => {
    const ctx = canvasRef.current?.getContext('2d');
    if (ctx && canvasRef.current) {
      setUndoStack(prev => [...prev, canvasRef.current!.toDataURL('image/png')].slice(-50));
      ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    }
  };

  const runOcr = async () => {
    if (isOcrRunning) return;
    let mergedData = getMergedDataUrl();
    if (!mergedData) return;

    setIsOcrRunning(true);
    try {
      // If we have an OCR crop area, crop the image before OCR
      if (mode === 'ocr' && cropStart && cropEnd && canvasRef.current) {
        const { x, y, w, h } = getCropBounds(cropStart, cropEnd, canvasRef.current);
        if (w >= 10 && h >= 10) {
          const cropCanvas = document.createElement('canvas');
          cropCanvas.width = w;
          cropCanvas.height = h;
          const ctx = cropCanvas.getContext('2d');
          if (ctx) {
            const img = new Image();
            await new Promise<void>((resolve, reject) => {
              img.onload = () => resolve();
              img.onerror = () => reject(new Error('Failed to load image for OCR crop'));
              img.src = mergedData!;
            });
            ctx.drawImage(img, x, y, w, h, 0, 0, w, h);
            mergedData = cropCanvas.toDataURL('image/png');
          }
        }
      }

      const result = await Tesseract.recognize(mergedData, 'eng+rus+ukr');

      // Clean up text: keep only letters, numbers, punctuation, spaces, and newlines.
      // This removes emojis and weird symbols.
      const cleanedText = result.data.text
        .replace(/[^\p{L}\p{N}\p{P}\p{Z}\n]/gu, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

      if (!cleanedText) {
        showToast(t(language as Lang, 'screenshotNoText'), 'info');
      } else {
        await navigator.clipboard?.writeText?.(cleanedText);
        window.electronAPI?.showNotification?.('OCR', t(language as Lang, 'ocrSuccess') || 'Text copied to clipboard!');
        showToast(t(language as Lang, 'screenshotCopied'), 'success');
      }
    } catch (err) {
      console.error(err);
      window.electronAPI?.showNotification?.('OCR Error', t(language as Lang, 'ocrError') || 'Failed to recognize text.');
      showToast(t(language as Lang, 'ocrError') || 'Failed to recognize text.', 'error');
    } finally {
      if (isMountedRef.current) {
        setIsOcrRunning(false);
        setCropStart(null);
        setCropEnd(null);
        setMode('draw');
      }
    }
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    if (dataUrl && window.electronAPI) {
      const merged = getMergedDataUrl();
      if (merged) {
        window.electronAPI.showScreenshotMenu(merged, {
          saveAs: t(language as Lang, 'saveAs'),
          copy: t(language as Lang, 'copy'),
          openPaint: t(language as Lang, 'openPaint')
        });
      }
    }
  };

  const minimizeWindow = () => {
    window.electronAPI?.windowMinimize?.();
  };

  const cropRect = cropStart && cropEnd ? {
    left: Math.min(cropStart.x, cropEnd.x),
    top: Math.min(cropStart.y, cropEnd.y),
    width: Math.abs(cropEnd.x - cropStart.x),
    height: Math.abs(cropEnd.y - cropStart.y),
  } : null;

  return (
    <div className="app-container" style={{ display: 'flex', flexDirection: 'column' }}>
      <div className="titlebar-drag-region">
        <div className="titlebar-controls" style={{ marginLeft: 'auto' }}>
          {dataUrl && (
            <button
              className="win-btn"
              onClick={() => setShowToolbar(prev => !prev)}
              title={showToolbar ? t(language as Lang, 'spHideToolbar') : t(language as Lang, 'spShowToolbar')}
              aria-label={showToolbar ? t(language as Lang, 'spHideToolbar') : t(language as Lang, 'spShowToolbar')}
              aria-pressed={showToolbar}
            >
              {showToolbar ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          )}
          <button
            className="win-btn"
            onClick={minimizeWindow}
            title={t(language as Lang, 'minimizeWindow')}
            aria-label={t(language as Lang, 'minimizeWindow')}
          >
            <Minus size={14} />
          </button>
          <button
            className="win-btn close"
            onClick={closeWindow}
            title={t(language as Lang, 'close')}
            aria-label={t(language as Lang, 'close')}
          >
            <X size={14} />
          </button>
        </div>
      </div>
      <div
        ref={viewportRef}
        style={{ flex: 1, padding: showToolbar ? '30px 20px 76px 20px' : '30px 20px 20px 20px', display: 'flex', justifyContent: 'center', alignItems: 'center', overflow: 'hidden' }}
        onContextMenu={handleContextMenu}
        title={t(language as Lang, 'screenshotPreviewHint')}
      >
        {dataUrl ? (
          <div style={{ position: 'relative', display: 'flex', justifyContent: 'center', alignItems: 'center', aspectRatio: canvasSize.width > 1 && canvasSize.height > 1 ? `${canvasSize.width} / ${canvasSize.height}` : undefined, maxWidth: '100%', maxHeight: '100%', boxShadow: '0 5px 15px rgba(0,0,0,0.5)', borderRadius: '8px', overflow: 'hidden', transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})`, transformOrigin: 'center', transition: isPanning || isDrawing ? 'none' : 'transform 0.1s' }}>
            <img ref={imgRef} src={dataUrl} style={{ display: 'block', width: '100%', height: '100%' }} alt={t(language as Lang, 'screenshot')} draggable={false} />
            <canvas
              ref={canvasRef}
              style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', cursor: mode === 'none' ? (scale > 1 ? 'grab' : 'default') : 'crosshair', touchAction: 'none' }}
              onMouseDown={startInteraction}
              onTouchStart={startInteraction}
            />

            {/* Crop/OCR Overlay */}
            {(mode === 'crop' || mode === 'ocr') && cropRect && (
              <div style={{
                position: 'absolute',
                left: 0, top: 0, right: 0, bottom: 0,
                pointerEvents: 'none'
              }}>
                {/* CSS pixels conversion: we need to scale canvas pixels back to CSS pixels */}
                <div style={{
                  position: 'absolute',
                  border: mode === 'ocr' ? '2px dashed var(--status-warning)' : '2px dashed var(--accent)',
                  backgroundColor: mode === 'ocr' ? 'var(--status-warning-bg)' : 'rgba(0,0,0,0.2)',
                  boxShadow: '0 0 0 9999px rgba(0,0,0,0.5)',
                  // We must scale back based on canvas actual vs displayed size
                  left: `calc(${cropRect.left} / ${canvasSize.width} * 100%)`,
                  top: `calc(${cropRect.top} / ${canvasSize.height} * 100%)`,
                  width: `calc(${cropRect.width} / ${canvasSize.width} * 100%)`,
                  height: `calc(${cropRect.height} / ${canvasSize.height} * 100%)`,
                }}>
                  <div style={{
                    position: 'absolute',
                    bottom: '6px',
                    right: '6px',
                    background: 'rgba(0,0,0,0.75)',
                    color: '#ffffff',
                    padding: '2px 6px',
                    borderRadius: '4px',
                    fontSize: '12px',
                    whiteSpace: 'nowrap',
                    pointerEvents: 'none'
                  }}>
                    {Math.round(cropRect.width)} x {Math.round(cropRect.height)}
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          <p style={{ color: 'var(--text-muted)' }}>{t(language as Lang, 'screenshotPreviewLoading')}</p>
        )}
      </div>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          style={{
            position: 'absolute',
            top: '36px',
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'var(--bg-card)',
            color: 'var(--text-main)',
            border: `1px solid ${toast.tone === 'error' ? 'var(--status-danger)' : toast.tone === 'success' ? 'var(--status-success)' : 'var(--glass-border)'}`,
            borderRadius: '999px',
            padding: '5px 12px',
            fontSize: '12px',
            fontWeight: 500,
            boxShadow: '0 4px 12px rgba(0,0,0,0.35)',
            zIndex: 30,
            pointerEvents: 'none',
            whiteSpace: 'nowrap',
            display: 'flex',
            alignItems: 'center',
            gap: '6px'
          }}
        >
          <span
            style={{
              width: '7px',
              height: '7px',
              borderRadius: '50%',
              background: toast.tone === 'error' ? 'var(--status-danger)' : toast.tone === 'success' ? 'var(--status-success)' : 'var(--accent)',
              flexShrink: 0
            }}
          />
          {toast.message}
        </div>
      )}

      {dataUrl && (
        <div
          aria-hidden={!showToolbar}
          style={{
            position: 'absolute',
            bottom: showToolbar ? '12px' : '-120px',
            left: '50%',
            transform: 'translateX(-50%)',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: '4px',
            maxWidth: 'calc(100% - 24px)',
            background: 'var(--bg-card)',
            padding: '6px 10px',
            borderRadius: '16px',
            border: '1px solid var(--glass-border)',
            boxShadow: '0 4px 10px rgba(0,0,0,0.3)',
            zIndex: 10,
            visibility: showToolbar ? 'visible' : 'hidden',
            pointerEvents: showToolbar ? 'auto' : 'none',
            transition: 'bottom 0.3s, visibility 0.3s',
            alignItems: 'center'
          }}
        >
            {mode === 'draw' || mode === 'none' ? (
              <>
                <div style={{ display: 'flex', gap: '4px', borderRight: '1px solid var(--glass-border)', paddingRight: '8px', marginRight: '2px', alignItems: 'center' }}>
                  {['#ff3333', '#33ff33', '#3388ff', '#ffff33', '#ffffff'].map(c => (
                    <button
                      key={c}
                      onClick={() => { setMode('draw'); setColor(c); setIsEraser(false); }}
                      style={{
                        width: '18px',
                        height: '18px',
                        borderRadius: '50%',
                        background: c,
                        border: mode === 'draw' && !isEraser && color === c ? '2px solid var(--accent)' : '2px solid transparent',
                        outline: mode === 'draw' && !isEraser && color === c ? '1px solid var(--text-main)' : 'none',
                        cursor: 'pointer',
                        transition: 'border 0.2s'
                      }}
                      title={t(language as Lang, 'spMarkerColor')}
                      aria-label={t(language as Lang, 'spMarkerColor')}
                    />
                  ))}
                </div>
                <button
                  className="win-btn"
                  onClick={() => { setMode('draw'); setIsEraser(true); }}
                  title={t(language as Lang, 'spEraser')}
                  aria-label={t(language as Lang, 'spEraser')}
                  aria-pressed={mode === 'draw' && isEraser}
                  style={{
                    padding: '4px 7px',
                    borderRadius: '8px',
                    color: mode === 'draw' && isEraser ? 'var(--on-accent)' : 'var(--text-main)',
                    background: mode === 'draw' && isEraser ? 'var(--accent)' : 'transparent'
                  }}
                >
                  <Eraser size={15} />
                </button>
                <button
                  className="win-btn"
                  onClick={clearCanvas}
                  title={t(language as Lang, 'spClearDrawings')}
                  aria-label={t(language as Lang, 'spClearDrawings')}
                  style={{ padding: '4px 7px', borderRadius: '8px', color: 'var(--text-main)' }}
                >
                  <Trash2 size={15} />
                </button>
                <button
                  className="win-btn"
                  onClick={() => setMode('none')}
                  title={t(language as Lang, 'spCursorPan')}
                  aria-label={t(language as Lang, 'spCursorPan')}
                  aria-pressed={mode === 'none'}
                  style={{
                    padding: '4px 7px',
                    borderRadius: '8px',
                    color: mode === 'none' ? 'var(--on-accent)' : 'var(--text-main)',
                    background: mode === 'none' ? 'var(--accent)' : 'transparent'
                  }}
                >
                  <MousePointer2 size={15} />
                </button>
                <div style={{ width: '1px', height: '16px', background: 'var(--glass-border)', margin: '0 2px' }} />
                <button
                  className="win-btn"
                  onClick={() => setMode('crop')}
                  title={t(language as Lang, 'spCrop')}
                  aria-label={t(language as Lang, 'spCrop')}
                  aria-pressed={(mode as string) === 'crop'}
                  style={{
                    padding: '4px 7px',
                    borderRadius: '8px',
                    color: (mode as string) === 'crop' ? 'var(--on-accent)' : 'var(--text-main)',
                    background: (mode as string) === 'crop' ? 'var(--accent)' : 'transparent'
                  }}
                >
                  <Crop size={15} />
                </button>
                <button
                  className="win-btn"
                  onClick={() => setMode('ocr')}
                  disabled={isOcrRunning}
                  title={t(language as Lang, 'spOcr')}
                  aria-label={t(language as Lang, 'spOcr')}
                  aria-pressed={(mode as string) === 'ocr'}
                  style={{
                    padding: '4px 7px',
                    borderRadius: '8px',
                    color: (mode as string) === 'ocr' ? 'var(--on-accent)' : 'var(--text-main)',
                    background: (mode as string) === 'ocr' ? 'var(--accent)' : 'transparent',
                    opacity: isOcrRunning ? 0.5 : 1,
                    pointerEvents: isOcrRunning ? 'none' : 'auto'
                  }}
                >
                  {isOcrRunning ? <Loader2 size={15} className="spinner" /> : <Type size={15} />}
                </button>
                <div style={{ width: '1px', height: '16px', background: 'var(--glass-border)', margin: '0 2px' }} />
                <button
                  className="win-btn"
                  onClick={() => setScale(s => Math.min(5, s + 0.2))}
                  style={{ padding: '4px 7px', borderRadius: '8px', color: 'var(--text-main)' }}
                  title={t(language as Lang, 'spZoomIn')}
                  aria-label={t(language as Lang, 'spZoomIn')}
                >
                  <ZoomIn size={15} />
                </button>
                <button
                  className="win-btn"
                  onClick={() => {
                    const newScale = Math.max(0.2, scale - 0.2);
                    setScale(newScale);
                    if (newScale <= 1) {
                      setPan({ x: 0, y: 0 });
                    }
                  }}
                  style={{ padding: '4px 7px', borderRadius: '8px', color: 'var(--text-main)' }}
                  title={t(language as Lang, 'spZoomOut')}
                  aria-label={t(language as Lang, 'spZoomOut')}
                >
                  <ZoomOut size={15} />
                </button>
                <div style={{ width: '1px', height: '16px', background: 'var(--glass-border)', margin: '0 2px' }} />
                <button
                  className="win-btn"
                  onClick={() => { void copyScreenshot(); }}
                  style={{ padding: '4px 7px', borderRadius: '8px', color: 'var(--text-main)' }}
                  title={`${t(language as Lang, 'copy')} (Ctrl+C)`}
                  aria-label={t(language as Lang, 'copy')}
                >
                  <Copy size={15} />
                </button>
                <button
                  className="win-btn"
                  onClick={saveScreenshot}
                  style={{ padding: '4px 7px', borderRadius: '8px', color: 'var(--text-main)' }}
                  title={`${t(language as Lang, 'save')} (Ctrl+S)`}
                  aria-label={t(language as Lang, 'save')}
                >
                  <Download size={15} />
                </button>
              </>
            ) : (
              <>
                <span style={{ fontSize: '12px', color: 'var(--text-main)', opacity: 0.85, marginRight: '5px' }}>
                  {mode === 'ocr' ? t(language as Lang, 'spSelectTextOcr') : t(language as Lang, 'spSelectRegion')}
                </span>
                {mode === 'ocr' && (!cropRect || cropRect.width === 0) && (
                  <button
                    className="win-btn"
                    onClick={runOcr}
                    disabled={isOcrRunning}
                    title={t(language as Lang, 'spScanFullImage')}
                    aria-label={t(language as Lang, 'spScanFullImage')}
                    style={{ padding: '4px 8px', color: 'var(--status-warning)', opacity: isOcrRunning ? 0.5 : 1 }}
                  >
                    {isOcrRunning ? <Loader2 size={16} className="spinner" /> : <Type size={16} />}
                    <span style={{ marginLeft: '5px', fontSize: '12px' }}>{t(language as Lang, 'screenshotFullScreen')}</span>
                  </button>
                )}
                {(mode !== 'ocr' || (cropRect && cropRect.width > 0)) && (
                  <button
                    className="win-btn"
                    onClick={mode === 'ocr' ? runOcr : applyCrop}
                    disabled={mode === 'ocr' && isOcrRunning}
                    title={mode === 'ocr' ? t(language as Lang, 'spRecognize') : t(language as Lang, 'spApplyCrop')}
                    aria-label={mode === 'ocr' ? t(language as Lang, 'spRecognize') : t(language as Lang, 'spApplyCrop')}
                    style={{ padding: '4px 8px', color: mode === 'ocr' ? 'var(--status-warning)' : 'var(--status-success)', opacity: mode === 'ocr' && isOcrRunning ? 0.5 : 1 }}
                  >
                    {mode === 'ocr' && isOcrRunning ? <Loader2 size={16} className="spinner" /> : <Check size={16} />}
                  </button>
                )}
                <button
                  className="win-btn"
                  onClick={cancelCrop}
                  title={t(language as Lang, 'cancel')}
                  aria-label={t(language as Lang, 'cancel')}
                  style={{ padding: '4px 8px', color: 'var(--status-danger)' }}
                >
                  <X size={16} />
                </button>
              </>
            )}
        </div>
      )}
    </div>
  );
}
