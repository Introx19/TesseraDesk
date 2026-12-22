import { useEffect, useRef, useState, useCallback } from 'react';
import { useSettings } from '../contexts/SettingsContext';
import { t, type Lang } from '../i18n/texts';
import { CURRENT_VERSION } from '../utils/whatsNew';
import * as fabric from 'fabric';
import {
  clampNumber,
  createFreeDrawingBrush,
  exportCanvasDataUrl,
  getLayerId,
  PAPER_H,
  PAPER_W,
  setLayerId,
  type CanvasSize,
  type DrawMode,
  type ExportFormat,
  type HistoryEntry,
  type Layer,
  type ResizeState,
  type TextEditorState,
} from './imageEditor/imageEditorTypes';
import {
  applyResizePointerMove,
  applyZoomToCanvas,
  attachCanvasListeners,
  insertImageLayer,
} from './imageEditor/imageEditorCanvasSetup';
import { ImageEditorTextBar, ImageEditorTopBar } from './imageEditor/ImageEditorTopBar';
import { ImageEditorLeftBar } from './imageEditor/ImageEditorLeftBar';
import { ImageEditorCloseModal, ImageEditorLayersPanel } from './imageEditor/ImageEditorPropertiesPanel';

const RESIZE_HANDLES: { type: string; style: React.CSSProperties }[] = [
  { type: 'n', style: { top: -4, left: '50%', cursor: 'ns-resize', transform: 'translateX(-50%)' } },
  { type: 's', style: { bottom: -4, left: '50%', cursor: 'ns-resize', transform: 'translateX(-50%)' } },
  { type: 'w', style: { top: '50%', left: -4, cursor: 'ew-resize', transform: 'translateY(-50%)' } },
  { type: 'e', style: { top: '50%', right: -4, cursor: 'ew-resize', transform: 'translateY(-50%)' } },
  { type: 'nw', style: { top: -4, left: -4, cursor: 'nwse-resize' } },
  { type: 'ne', style: { top: -4, right: -4, cursor: 'nesw-resize' } },
  { type: 'sw', style: { bottom: -4, left: -4, cursor: 'nesw-resize' } },
  { type: 'se', style: { bottom: -4, right: -4, cursor: 'nwse-resize' } },
];

// ─── Main Component ────────────────────────────────────────────────────
export default function ImageEditor() {
  const { language } = useSettings();
  const languageRef = useRef(language);
  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  const timeoutsRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const scheduleTimeout = useCallback((fn: () => void, delay: number) => {
    const id = setTimeout(() => {
      timeoutsRef.current.delete(id);
      fn();
    }, delay);
    timeoutsRef.current.add(id);
    return id;
  }, []);
  useEffect(() => {
    const timeouts = timeoutsRef.current;
    return () => {
      timeouts.forEach(id => clearTimeout(id));
      timeouts.clear();
    };
  }, []);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fabricRef = useRef<fabric.Canvas | null>(null);
  const naturalSizeRef = useRef<CanvasSize>({ w: PAPER_W, h: PAPER_H });
  const canvasScrollRef = useRef<HTMLDivElement>(null);
  const canvasCenteringRef = useRef<HTMLDivElement>(null);
  const resizeStateRef = useRef<ResizeState | null>(null);

  const isDrawingShape = useRef(false);
  const startPos = useRef({ x: 0, y: 0 });
  const activeShape = useRef<fabric.Object | null>(null);
  const isSprayingRef = useRef(false);
  const sprayDotsRef = useRef<fabric.Circle[]>([]);
  const cropRectRef = useRef<fabric.Rect | null>(null);
  const isCroppingRef = useRef(false);
  const isSpaceDownRef = useRef(false);
  const isDraggingRef = useRef(false);
  const lastPosRef = useRef({ x: 0, y: 0 });

  const historyRef = useRef<HistoryEntry[]>([]);
  const historyIdxRef = useRef(-1);
  const isUndoingRef = useRef(false);
  const restoreSeqRef = useRef(0);

  const [cropReady, setCropReady] = useState(false);
  const [exportFormat, setExportFormat] = useState<ExportFormat>('png');
  const [mode, setMode] = useState<DrawMode>('draw');
  const [color, setColor] = useState('#ff3333');
  const [strokeW, setStrokeW] = useState(5);
  const [opacityPct, setOpacityPct] = useState(100);
  const [fillShapes, setFillShapes] = useState(false);
  const [stepCnt, setStepCnt] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [canvasSize, setCanvasSize] = useState<CanvasSize>({ w: PAPER_W, h: PAPER_H });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const addImageLayerRef = useRef<((src: string) => void) | null>(null);

  const [layers, setLayers] = useState<Layer[]>(() => [
    { id: 'bg', name: t(language as Lang, 'ieBackgroundLayer'), visible: true },
    { id: 'layer-1', name: `${t(language as Lang, 'ieLayerPrefix')} 1`, visible: true },
  ]);
  const [activeLayerId, setActiveLayerId] = useState('layer-1');
  const [showLayers, setShowLayers] = useState(false);
  const dragLayerIdRef = useRef<string | null>(null);

  const [textFont, setTextFont] = useState('Inter, sans-serif');
  const [textSize, setTextSize] = useState(32);
  const [textBold, setTextBold] = useState(false);
  const [textItalic, setTextItalic] = useState(false);
  const [textUnderline, setTextUnderline] = useState(false);
  const [selIsText, setSelIsText] = useState(false);
  const [showClose, setShowClose] = useState(false);
  const [copiedFlash, setCopiedFlash] = useState(false);

  const stateRef = useRef({ mode, color, strokeW, opacityPct, fillShapes, stepCnt, activeLayerId });
  const textStateRef = useRef<TextEditorState>({
    textFont: 'Inter, sans-serif',
    textSize: 32,
    textBold: false,
    textItalic: false,
    textUnderline: false,
  });
  useEffect(() => {
    stateRef.current = { mode, color, strokeW, opacityPct, fillShapes, stepCnt, activeLayerId };
  }, [mode, color, strokeW, opacityPct, fillShapes, stepCnt, activeLayerId]);

  const selectMode = useCallback((nextMode: DrawMode) => {
    if (nextMode !== 'crop') {
      setCropReady(false);
    }
    setMode(nextMode);
  }, []);

  const applyZoom = useCallback((nextZoom: number) => {
    const z = applyZoomToCanvas(
      fabricRef.current,
      naturalSizeRef.current,
      canvasScrollRef.current,
      canvasCenteringRef.current,
      nextZoom
    );
    setZoom(z);
  }, []);

  const fitToScreen = useCallback(() => {
    const cont = canvasScrollRef.current;
    if (!cont) return;
    const PADDING = 30;
    const cW = cont.clientWidth;
    const cH = cont.clientHeight;
    if (cW < 10 || cH < 10) return;
    const { w: nW, h: nH } = naturalSizeRef.current;
    const fitZ = Math.min((cW - PADDING * 2) / nW, (cH - PADDING * 2) / nH, 1.0);
    applyZoom(Math.max(fitZ, 0.1));
  }, [applyZoom]);

  // ─── History ─────────────────────────────────────────────────────────
  const saveHistory = useCallback(() => {
    if (isUndoingRef.current || !fabricRef.current) return;
    try {
      const json = JSON.stringify(fabricRef.current.toJSON());
      const { w, h } = naturalSizeRef.current;
      const next = historyRef.current.slice(0, historyIdxRef.current + 1);
      next.push({ json, w, h });
      if (next.length > 50) next.shift();
      historyRef.current = next;
      historyIdxRef.current = next.length - 1;
    } catch (e) { console.error(e); }
  }, []);

  const syncLayersFromCanvas = useCallback(() => {
    const c = fabricRef.current;
    if (!c) return;
    const objLayerIds = new Set<string>();
    c.getObjects().forEach(o => {
      const lid = getLayerId(o);
      if (lid && lid !== 'bg') objLayerIds.add(lid);
    });
    if (objLayerIds.size === 0) return;
    setLayers(prev => {
      const existingIds = new Set(prev.map(l => l.id));
      const missing = [...objLayerIds].filter(id => !existingIds.has(id));
      if (missing.length === 0) return prev;
      const layerPrefix = t(languageRef.current as Lang, 'ieLayerPrefix');
      const added = missing.map((id, idx) => ({
        id,
        name: `${layerPrefix} ${prev.length + idx}`,
        visible: true,
      }));
      return [...prev, ...added];
    });
  }, []);

  const restoreHistoryAt = useCallback((idx: number) => {
    const c = fabricRef.current;
    const entry = historyRef.current[idx];
    if (!c || !entry) return;
    const seq = ++restoreSeqRef.current;
    isUndoingRef.current = true;
    historyIdxRef.current = idx;
    c.loadFromJSON(JSON.parse(entry.json)).then(() => {
      if (seq !== restoreSeqRef.current || fabricRef.current !== c) return;
      naturalSizeRef.current = { w: entry.w, h: entry.h };
      setCanvasSize({ w: entry.w, h: entry.h });
      const z = applyZoomToCanvas(
        c,
        { w: entry.w, h: entry.h },
        canvasScrollRef.current,
        canvasCenteringRef.current,
        c.getZoom()
      );
      setZoom(z);
      c.renderAll();
      syncLayersFromCanvas();
      isUndoingRef.current = false;
    }).catch(e => {
      console.error(e);
      if (seq === restoreSeqRef.current) {
        isUndoingRef.current = false;
      }
    });
  }, [syncLayersFromCanvas]);

  const handleUndo = useCallback(() => {
    if (historyIdxRef.current <= 0) return;
    restoreHistoryAt(historyIdxRef.current - 1);
  }, [restoreHistoryAt]);

  const handleRedo = useCallback(() => {
    if (historyIdxRef.current >= historyRef.current.length - 1) return;
    restoreHistoryAt(historyIdxRef.current + 1);
  }, [restoreHistoryAt]);

  // ─── Electron / Paste ─────────────────────────────────────────────────
  useEffect(() => {
    const addImageLayer = (src: string) => {
      insertImageLayer(src, {
        fabricRef,
        naturalSizeRef,
        canvasScrollRef,
        canvasCenteringRef,
        stateRef,
        saveHistory,
        scheduleTimeout,
        onCanvasSizeChange: setCanvasSize,
        onZoomChange: setZoom,
      });
    };

    addImageLayerRef.current = addImageLayer;
    let cleanupScreenshot: (() => void) | undefined;
    let cleanupAddLayer: (() => void) | undefined;
    if (window.electronAPI) {
      cleanupScreenshot = window.electronAPI.onScreenshotData(dataUrl => {
        if (dataUrl) addImageLayer(dataUrl);
      });
      cleanupAddLayer = window.electronAPI.onAddScreenshotLayer(dataUrl => {
        if (dataUrl) addImageLayer(dataUrl);
      });
      window.electronAPI.requestScreenshotData?.();
    }

    const onPaste = (e: ClipboardEvent) => {
      if (!fabricRef.current || !e.clipboardData) return;
      for (const item of Array.from(e.clipboardData.items)) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (!blob) continue;
          const reader = new FileReader();
          reader.onload = ev => {
            const src = ev.target?.result as string;
            if (src) addImageLayer(src);
          };
          reader.readAsDataURL(blob);
          break;
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('paste', onPaste);
      cleanupScreenshot?.();
      cleanupAddLayer?.();
    };
  }, [saveHistory, scheduleTimeout]);

  // ─── Canvas init ──────────────────────────────────────────────────────
  useEffect(() => {
    if (!canvasRef.current) return;
    if (fabricRef.current) {
      fabricRef.current.dispose();
      fabricRef.current = null;
    }

    naturalSizeRef.current = { w: PAPER_W, h: PAPER_H };

    const canvas = new fabric.Canvas(canvasRef.current, {
      width: PAPER_W,
      height: PAPER_H,
      backgroundColor: 'white',
      isDrawingMode: true,
      selection: false,
      preserveObjectStacking: true,
    });
    fabricRef.current = canvas;
    canvas.renderAll();
    saveHistory();

    if (window.electronAPI?.requestScreenshotData) {
      scheduleTimeout(() => window.electronAPI?.requestScreenshotData?.(), 100);
    }

    attachCanvasListeners({
      canvas,
      fabricRef,
      naturalSizeRef,
      canvasScrollRef,
      canvasCenteringRef,
      languageRef,
      stateRef,
      textStateRef,
      isDrawingShape,
      startPos,
      activeShape,
      isSprayingRef,
      sprayDotsRef,
      cropRectRef,
      isCroppingRef,
      isSpaceDownRef,
      isDraggingRef,
      lastPosRef,
      saveHistory,
      scheduleTimeout,
      onZoomChange: setZoom,
      onModeChange: selectMode,
      onColorChange: setColor,
      onStepCountIncrement: () => setStepCnt(p => p + 1),
      onCropReadyChange: setCropReady,
      onSelectionTextSync: (isText, textObj) => {
        if (isText && textObj) {
          setSelIsText(true);
          setTextFont(textObj.fontFamily || 'Inter, sans-serif');
          setTextSize(clampNumber(textObj.fontSize || 32, 8, 200, 32));
          setTextBold(textObj.fontWeight === 'bold');
          setTextItalic(textObj.fontStyle === 'italic');
          setTextUnderline(Boolean(textObj.underline));
          setColor((typeof textObj.fill === 'string' && textObj.fill) || '#000000');
        } else {
          setSelIsText(false);
        }
      },
    });

    const ro = new ResizeObserver(() => {
      const cont = canvasScrollRef.current;
      const centerEl = canvasCenteringRef.current;
      const c = fabricRef.current;
      if (!cont || !centerEl || !c) return;
      const PADDING = 80;
      centerEl.style.width = `${Math.max(cont.clientWidth, c.getWidth() + PADDING * 2)}px`;
      centerEl.style.height = `${Math.max(cont.clientHeight, c.getHeight() + PADDING * 2)}px`;
    });
    if (canvasScrollRef.current) ro.observe(canvasScrollRef.current);

    return () => {
      ro.disconnect();
      fabricRef.current?.dispose();
      fabricRef.current = null;
    };
  }, [saveHistory, scheduleTimeout, selectMode]);

  // ─── Mode / Brush effect ───────────────────────────────────────────────
  useEffect(() => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    if (mode !== 'crop' && cropRectRef.current) {
      canvas.remove(cropRectRef.current);
      cropRectRef.current = null;
      isCroppingRef.current = false;
    }
    const isSelect = mode === 'select';
    const isFreeDraw = ['draw', 'marker', 'chalk', 'eraser'].includes(mode);
    const isFill = mode === 'fill';

    canvas.isDrawingMode = isFreeDraw;
    canvas.selection = isSelect;

    canvas.getObjects().forEach(o => {
      if (getLayerId(o) === 'bg') return;
      o.selectable = isSelect;
      o.evented = isSelect || isFill;
    });

    if (isFreeDraw) {
      canvas.freeDrawingBrush = createFreeDrawingBrush(canvas, mode, color, strokeW, opacityPct);
    }

    if (isSelect) canvas.defaultCursor = 'default';
    else if (mode === 'fill') canvas.defaultCursor = 'cell';
    else canvas.defaultCursor = 'crosshair';

    canvas.requestRenderAll();
  }, [mode, color, strokeW, opacityPct]);

  // ─── Actions ──────────────────────────────────────────────────────────
  const deleteSelected = useCallback(() => {
    const c = fabricRef.current;
    if (!c) return;
    const objs = c.getActiveObjects();
    if (!objs.length) return;
    objs.forEach(o => c.remove(o));
    c.discardActiveObject();
    c.renderAll();
    saveHistory();
  }, [saveHistory]);

  const duplicateSelected = useCallback(async () => {
    const c = fabricRef.current;
    if (!c) return;
    const obj = c.getActiveObject();
    if (!obj) return;
    try {
      const cloned = await obj.clone();
      cloned.set({
        left: (obj.left ?? 0) + 18,
        top: (obj.top ?? 0) + 18,
        evented: true,
        selectable: true,
      });
      setLayerId(cloned, stateRef.current.activeLayerId);
      c.add(cloned);
      c.setActiveObject(cloned);
      c.requestRenderAll();
    } catch (e) { console.error(e); }
  }, []);

  const flipHorizontal = useCallback(() => {
    const c = fabricRef.current;
    if (!c) return;
    const objs = c.getActiveObjects();
    if (!objs.length) return;
    objs.forEach(o => o.set('flipX', !o.flipX));
    c.requestRenderAll();
    saveHistory();
  }, [saveHistory]);

  const rotate90 = useCallback(() => {
    const c = fabricRef.current;
    if (!c) return;
    const objs = c.getActiveObjects();
    if (!objs.length) return;
    objs.forEach(o => {
      o.rotate(((o.angle ?? 0) + 90) % 360);
      o.setCoords();
    });
    c.requestRenderAll();
    saveHistory();
  }, [saveHistory]);

  const clearCanvas = () => {
    const c = fabricRef.current;
    if (!c) return;
    const bg = c.getObjects().filter(o => getLayerId(o) === 'bg');
    c.clear();
    c.backgroundColor = 'white';
    bg.forEach(o => c.add(o));
    setStepCnt(1);
    c.renderAll();
    saveHistory();
  };

  const cancelCrop = useCallback(() => {
    const c = fabricRef.current;
    if (c && cropRectRef.current) {
      c.remove(cropRectRef.current);
      cropRectRef.current = null;
      c.requestRenderAll();
    }
    isCroppingRef.current = false;
    setCropReady(false);
  }, []);

  const applyCrop = useCallback(() => {
    const c = fabricRef.current;
    const rect = cropRectRef.current;
    if (!c || !rect) return;
    const cropLeft = Math.round(rect.left ?? 0);
    const cropTop = Math.round(rect.top ?? 0);
    const cropW = Math.max(20, Math.round(rect.width ?? 0));
    const cropH = Math.max(20, Math.round(rect.height ?? 0));

    c.remove(rect);
    cropRectRef.current = null;
    isCroppingRef.current = false;
    setCropReady(false);

    c.getObjects().forEach(obj => {
      obj.set({
        left: (obj.left ?? 0) - cropLeft,
        top: (obj.top ?? 0) - cropTop,
      });
      obj.setCoords();
    });

    naturalSizeRef.current = { w: cropW, h: cropH };
    setCanvasSize({ w: cropW, h: cropH });
    applyZoom(zoom);
    c.renderAll();
    saveHistory();
    setMode('select');
  }, [applyZoom, zoom, saveHistory]);

  const getExportDataUrl = useCallback((fmt: ExportFormat = 'png') => {
    const c = fabricRef.current;
    if (!c) return '';
    return exportCanvasDataUrl(c, naturalSizeRef.current, cropRectRef.current, fmt);
  }, []);

  const saveToDisk = () => {
    const data = getExportDataUrl(exportFormat);
    if (!data) return;
    const ext = exportFormat === 'jpeg' ? 'jpg' : exportFormat;
    const a = document.createElement('a');
    a.href = data;
    a.download = `TesseraDesk_${Date.now()}.${ext}`;
    a.click();
  };

  const copyToClipboard = useCallback(async () => {
    const data = getExportDataUrl('png');
    if (!data) return;
    try {
      const blob = await (await fetch(data)).blob();
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopiedFlash(true);
      scheduleTimeout(() => setCopiedFlash(false), 1500);
    } catch (e) { console.error(e); }
  }, [getExportDataUrl, scheduleTimeout]);

  // ─── Text options → apply to selected text ─────────────────────────────
  useEffect(() => {
    textStateRef.current = { textFont, textSize, textBold, textItalic, textUnderline };
    const canvas = fabricRef.current;
    if (!canvas) return;
    const obj = canvas.getActiveObject();
    if (obj?.type === 'i-text') {
      (obj as fabric.IText).set({
        fontFamily: textFont,
        fontSize: textSize,
        fontWeight: textBold ? 'bold' : 'normal',
        fontStyle: textItalic ? 'italic' : 'normal',
        underline: textUnderline,
        fill: color,
      });
      canvas.renderAll();
    }
  }, [textFont, textSize, textBold, textItalic, textUnderline, color]);

  // ─── Keyboard shortcuts & canvas resize pointer listeners ──────────────
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && showClose) {
        e.preventDefault();
        setShowClose(false);
        return;
      }
      const tag = (document.activeElement as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        isSpaceDownRef.current = true;
        if (fabricRef.current) {
          fabricRef.current.defaultCursor = 'grab';
          fabricRef.current.requestRenderAll();
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyY') { e.preventDefault(); handleRedo(); return; }
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyD') { e.preventDefault(); duplicateSelected(); return; }
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyC') {
        const a = fabricRef.current?.getActiveObject();
        if (!a || (a as fabric.IText).type !== 'i-text') copyToClipboard();
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        const a = fabricRef.current?.getActiveObject();
        if (a && (a as fabric.IText).isEditing) return;
        deleteSelected();
      }
      const keyMap: Record<string, DrawMode> = {
        KeyV: 'select', KeyP: 'draw', KeyH: 'marker', KeyE: 'eraser',
        KeyR: 'rect', KeyC: 'circle', KeyL: 'line', KeyA: 'arrow', KeyT: 'text',
      };
      if (keyMap[e.code] && !e.ctrlKey && !e.metaKey) selectMode(keyMap[e.code]);
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        isSpaceDownRef.current = false;
        isDraggingRef.current = false;
        if (fabricRef.current) {
          const m = stateRef.current.mode;
          fabricRef.current.defaultCursor = m === 'select' ? 'default' : m === 'fill' ? 'cell' : 'crosshair';
          fabricRef.current.requestRenderAll();
        }
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      const rs = resizeStateRef.current;
      if (!rs || !rs.active || !fabricRef.current) return;
      const nextSize = applyResizePointerMove(e, rs, fabricRef.current, zoom);
      naturalSizeRef.current = nextSize;
      setCanvasSize(nextSize);
    };
    const onPointerUp = () => {
      if (resizeStateRef.current?.active) {
        resizeStateRef.current.active = false;
        saveHistory();
      }
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [handleUndo, handleRedo, zoom, saveHistory, copyToClipboard, deleteSelected, duplicateSelected, showClose, selectMode]);

  const bringForward = () => {
    const c = fabricRef.current;
    if (!c) return;
    c.getActiveObjects().forEach(o => c.bringObjectForward(o));
    c.discardActiveObject();
    c.renderAll();
    saveHistory();
  };
  const sendBackward = () => {
    const c = fabricRef.current;
    if (!c) return;
    c.getActiveObjects().forEach(o => c.sendObjectBackwards(o));
    c.discardActiveObject();
    c.renderAll();
    saveHistory();
  };
  const doSaveAndClose = async () => {
    const data = getExportDataUrl(exportFormat);
    if (!data) return;
    const ext = exportFormat === 'jpeg' ? 'jpg' : exportFormat;
    const filename = `TesseraDesk_${Date.now()}.${ext}`;
    if (window.electronAPI?.saveImageFile) {
      const res = await window.electronAPI.saveImageFile(data, filename, exportFormat);
      if (!res?.saved) return;
      window.electronAPI.closePreviewWindow?.();
      window.close();
      return;
    }
    const a = document.createElement('a');
    a.href = data;
    a.download = filename;
    a.click();
    scheduleTimeout(() => {
      window.electronAPI?.closePreviewWindow?.();
      window.close();
    }, 400);
  };
  const doCloseNoSave = () => {
    window.electronAPI?.closePreviewWindow();
    window.close();
  };

  // ─── Layer management ─────────────────────────────────────────────────
  const addLayer = () => {
    const id = `layer-${Date.now()}`;
    const layerPrefix = t(language as Lang, 'ieLayerPrefix');
    setLayers(p => [...p, { id, name: `${layerPrefix} ${p.length}`, visible: true }]);
    setActiveLayerId(id);
  };
  const delLayer = (id: string) => {
    if (id === 'bg') return;
    const c = fabricRef.current;
    if (c) {
      c.getObjects().filter(o => getLayerId(o) === id).forEach(o => c.remove(o));
      c.renderAll();
      saveHistory();
    }
    setLayers(p => {
      const n = p.filter(l => l.id !== id);
      setActiveLayerId(n[n.length - 1]?.id ?? 'bg');
      return n;
    });
  };
  const toggleVisible = (id: string) => {
    const c = fabricRef.current;
    setLayers(p => p.map(l => {
      if (l.id !== id) return l;
      const nv = !l.visible;
      if (c) {
        c.getObjects().filter(o => getLayerId(o) === id).forEach(o => { o.visible = nv; });
        c.renderAll();
      }
      return { ...l, visible: nv };
    }));
  };
  const renameLayer = (id: string, name: string) =>
    setLayers(p => p.map(l => (l.id === id ? { ...l, name } : l)));
  const onLayerDragStart = (id: string) => { dragLayerIdRef.current = id; };
  const onLayerDrop = (targetId: string) => {
    const fromId = dragLayerIdRef.current;
    dragLayerIdRef.current = null;
    if (!fromId || fromId === targetId || fromId === 'bg' || targetId === 'bg') return;
    const fi = layers.findIndex(l => l.id === fromId);
    const ti = layers.findIndex(l => l.id === targetId);
    if (fi === -1 || ti === -1) return;
    const next = [...layers];
    const [moved] = next.splice(fi, 1);
    next.splice(ti, 0, moved);
    setLayers(next);
    const c = fabricRef.current;
    if (c) {
      const layerOrder = new Map(next.map((l, idx) => [l.id, idx]));
      const sorted = [...c.getObjects()].sort((a, b) => {
        const la = layerOrder.get(getLayerId(a) ?? 'bg') ?? 0;
        const lb = layerOrder.get(getLayerId(b) ?? 'bg') ?? 0;
        return la - lb;
      });
      sorted.forEach((obj, idx) => c.moveObjectTo(obj, idx));
      c.requestRenderAll();
      saveHistory();
    }
  };

  const handleOpacityChange = (nextOp: number) => {
    setOpacityPct(nextOp);
    const c = fabricRef.current;
    const active = c?.getActiveObjects() || [];
    if (c && active.length > 0) {
      active.forEach(o => o.set('opacity', nextOp / 100));
      c.requestRenderAll();
    }
  };

  const handleResizeStart = (type: string) => (e: React.PointerEvent) => {
    e.preventDefault();
    const c = fabricRef.current;
    const objs = c ? c.getObjects().map(o => ({ obj: o, left: o.left ?? 0, top: o.top ?? 0 })) : [];
    resizeStateRef.current = {
      active: true,
      type,
      startX: e.clientX,
      startY: e.clientY,
      startW: canvasSize.w,
      startH: canvasSize.h,
      objs,
    };
  };

  const zoomPct = Math.round(zoom * 100);
  const showTextBar = mode === 'text' || selIsText;

  return (
    <div style={{
      width: '100vw', height: '100vh', display: 'flex', flexDirection: 'column',
      backgroundColor: 'var(--bg-main)', overflow: 'hidden', fontFamily: 'Inter, sans-serif',
    }}>
      {showClose && (
        <ImageEditorCloseModal
          language={language}
          onSaveAndClose={doSaveAndClose}
          onCloseNoSave={doCloseNoSave}
          onCancel={() => setShowClose(false)}
        />
      )}

      {showTextBar && (
        <ImageEditorTextBar
          language={language}
          textFont={textFont}
          onTextFontChange={setTextFont}
          textSize={textSize}
          onTextSizeChange={setTextSize}
          textBold={textBold}
          onToggleBold={() => setTextBold(p => !p)}
          textItalic={textItalic}
          onToggleItalic={() => setTextItalic(p => !p)}
          textUnderline={textUnderline}
          onToggleUnderline={() => setTextUnderline(p => !p)}
          color={color}
          onColorChange={setColor}
        />
      )}

      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        <ImageEditorLeftBar
          language={language}
          mode={mode}
          onSelectMode={selectMode}
          color={color}
          onColorChange={setColor}
          strokeW={strokeW}
          onStrokeWChange={setStrokeW}
          opacityPct={opacityPct}
          onOpacityChange={handleOpacityChange}
          fillShapes={fillShapes}
          onFillShapesChange={setFillShapes}
          onBringForward={bringForward}
          onSendBackward={sendBackward}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onDuplicateSelected={duplicateSelected}
          onFlipHorizontal={flipHorizontal}
          onRotate90={rotate90}
          onDeleteSelected={deleteSelected}
          onClearCanvas={clearCanvas}
        />

        {/* ── Canvas area (scrollable, properly centered) ── */}
        <div style={{ flex: 1, position: 'relative', overflow: 'hidden', background: 'var(--bg-main)' }}>
          <div
            ref={canvasScrollRef}
            style={{ position: 'absolute', inset: 0, overflow: 'auto', scrollbarColor: 'var(--glass-border) transparent' }}
          >
            <ImageEditorTopBar
              language={language}
              cropReady={cropReady}
              onApplyCrop={applyCrop}
              onCancelCrop={cancelCrop}
              fileInputRef={fileInputRef}
              onImportImage={src => addImageLayerRef.current?.(src)}
              zoom={zoom}
              zoomPct={zoomPct}
              onApplyZoom={applyZoom}
              onFitToScreen={fitToScreen}
              showLayers={showLayers}
              onToggleLayers={() => setShowLayers(p => !p)}
              copiedFlash={copiedFlash}
              onCopyToClipboard={copyToClipboard}
              exportFormat={exportFormat}
              onCycleExportFormat={() => setExportFormat(f => (f === 'png' ? 'jpeg' : f === 'jpeg' ? 'webp' : 'png'))}
              onSaveToDisk={saveToDisk}
              onMinimize={() => window.electronAPI?.windowMinimize()}
              onCloseEditor={() => setShowClose(true)}
            />

            <div ref={canvasCenteringRef} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <div style={{ position: 'relative', boxShadow: '0 16px 70px rgba(0,0,0,0.85)', borderRadius: 2, background: 'var(--bg-main)', flexShrink: 0 }}>
                <canvas ref={canvasRef} style={{ display: 'block' }} />
                {RESIZE_HANDLES.map(h => (
                  <div
                    key={h.type}
                    onPointerDown={handleResizeStart(h.type)}
                    style={{
                      position: 'absolute', width: 8, height: 8,
                      background: 'var(--bg-main)', border: '1px solid var(--text-main)', zIndex: 10,
                      ...h.style,
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        {showLayers && (
          <ImageEditorLayersPanel
            language={language}
            layers={layers}
            activeLayerId={activeLayerId}
            onSelectLayer={setActiveLayerId}
            onAddLayer={addLayer}
            onDeleteLayer={delLayer}
            onToggleVisible={toggleVisible}
            onRenameLayer={renameLayer}
            onLayerDragStart={onLayerDragStart}
            onLayerDrop={onLayerDrop}
          />
        )}
      </div>

      {/* ── Status bar ── */}
      <div style={{
        height: 22, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 16,
        fontSize: 10, color: 'var(--text-muted)', background: 'var(--bg-card)',
        borderTop: '1px solid var(--glass-border)', flexShrink: 0,
      }}>
        <span>{canvasSize.w}×{canvasSize.h}px</span>
        <span>·</span>
        <span>{t(language as Lang, 'ieZoom')} {zoomPct}%</span>
        <span>·</span>
        <span>{t(language as Lang, 'editorStatusLayer')}: {layers.find(l => l.id === activeLayerId)?.name ?? '—'}</span>
        <span>·</span>
        <span>{t(language as Lang, 'editorStatusHint')}</span>
        <span>·</span>
        <span>v{CURRENT_VERSION}</span>
      </div>
    </div>
  );
}
