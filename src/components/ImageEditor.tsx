import { useEffect, useRef, useState, useCallback } from 'react';
import { Minus, Square, X } from 'lucide-react';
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
import {
  applyLayerVisibility,
  applyStyleToSelectedObjects,
  isLayerEditable,
  moveObjectsWithinLayer,
  reorderCanvasObjectsByLayers,
  syncObjectInteractivity,
  type SprayDot,
} from './imageEditor/imageEditorLayers';
import { ImageEditorTextBar, ImageEditorTopBar } from './imageEditor/ImageEditorTopBar';
import { ImageEditorLeftBar } from './imageEditor/ImageEditorLeftBar';
import {
  ImageEditorCloseModal,
  ImageEditorLayersPanel,
  ImageEditorShortcutsModal,
} from './imageEditor/ImageEditorPropertiesPanel';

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
  const sprayDotsRef = useRef<SprayDot[]>([]);
  const cropRectRef = useRef<fabric.Rect | null>(null);
  const isCroppingRef = useRef(false);
  const isSpaceDownRef = useRef(false);
  const isDraggingRef = useRef(false);
  const wasDrawingModeBeforeSpaceRef = useRef(false);
  const lastPosRef = useRef({ x: 0, y: 0 });

  const historyRef = useRef<HistoryEntry[]>([]);
  const historyIdxRef = useRef(-1);
  const savedHistoryIdxRef = useRef(0);
  const isUndoingRef = useRef(false);
  const suppressHistoryRef = useRef(false);
  const restoreSeqRef = useRef(0);
  const bgColorRef = useRef('white');
  const clearHoverShadowRef = useRef<() => void>(() => {});
  const colorDirtyRef = useRef(false);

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
  const layersRef = useRef<Layer[]>(layers);
  useEffect(() => {
    layersRef.current = layers;
  }, [layers]);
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
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [copiedFlash, setCopiedFlash] = useState(false);
  const [isMaximized, setIsMaximized] = useState(true);

  useEffect(() => {
    const unsub = window.electronAPI?.onWindowMaximized?.(setIsMaximized);
    return () => { unsub?.(); };
  }, []);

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
    if (isUndoingRef.current || suppressHistoryRef.current || !fabricRef.current) return;
    try {
      clearHoverShadowRef.current();
      const json = JSON.stringify(fabricRef.current.toJSON());
      const { w, h } = naturalSizeRef.current;
      const next = historyRef.current.slice(0, historyIdxRef.current + 1);
      next.push({
        json,
        w,
        h,
        layers: layersRef.current.map(l => ({ ...l })),
        activeLayerId: stateRef.current.activeLayerId,
        bgColor: bgColorRef.current,
      });
      if (next.length > 50) {
        next.shift();
        if (savedHistoryIdxRef.current > 0) savedHistoryIdxRef.current -= 1;
        else savedHistoryIdxRef.current = -1;
      }
      historyRef.current = next;
      historyIdxRef.current = next.length - 1;
    } catch (e) { console.error(e); }
  }, []);

  const runHistoryBatch = useCallback((fn: () => void) => {
    suppressHistoryRef.current = true;
    try {
      fn();
    } finally {
      suppressHistoryRef.current = false;
    }
    saveHistory();
  }, [saveHistory]);

  const syncLayersFromCanvas = useCallback((baseLayers: Layer[]): Layer[] => {
    const c = fabricRef.current;
    if (!c) return baseLayers;
    const objLayerIds = new Set<string>();
    c.getObjects().forEach(o => {
      const lid = getLayerId(o);
      if (lid && lid !== 'bg') objLayerIds.add(lid);
    });
    if (objLayerIds.size === 0) return baseLayers;
    const existingIds = new Set(baseLayers.map(l => l.id));
    const missing = [...objLayerIds].filter(id => !existingIds.has(id));
    if (missing.length === 0) return baseLayers;
    const layerPrefix = t(languageRef.current as Lang, 'ieLayerPrefix');
    const added = missing.map((id, idx) => ({
      id,
      name: `${layerPrefix} ${baseLayers.length + idx}`,
      visible: true,
    }));
    return [...baseLayers, ...added];
  }, []);

  const restoreHistoryAt = useCallback((idx: number) => {
    const c = fabricRef.current;
    const entry = historyRef.current[idx];
    if (!c || !entry) return;
    const seq = ++restoreSeqRef.current;
    isUndoingRef.current = true;
    suppressHistoryRef.current = true;
    historyIdxRef.current = idx;
    c.loadFromJSON(JSON.parse(entry.json)).then(() => {
      if (seq !== restoreSeqRef.current || fabricRef.current !== c) return;
      naturalSizeRef.current = { w: entry.w, h: entry.h };
      setCanvasSize({ w: entry.w, h: entry.h });
      const restoredBg = entry.bgColor || 'white';
      bgColorRef.current = restoredBg;
      const syncedLayers = syncLayersFromCanvas(
        entry.layers ? entry.layers.map(l => ({ ...l })) : layersRef.current
      );
      layersRef.current = syncedLayers;
      setLayers(syncedLayers);
      if (entry.activeLayerId) {
        setActiveLayerId(entry.activeLayerId);
      }
      applyLayerVisibility(c, syncedLayers, restoredBg);
      syncObjectInteractivity(c, stateRef.current.mode, syncedLayers);
      const z = applyZoomToCanvas(
        c,
        { w: entry.w, h: entry.h },
        canvasScrollRef.current,
        canvasCenteringRef.current,
        c.getZoom()
      );
      setZoom(z);
      c.renderAll();
      suppressHistoryRef.current = false;
      isUndoingRef.current = false;
    }).catch(e => {
      console.error(e);
      if (seq === restoreSeqRef.current) {
        suppressHistoryRef.current = false;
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
        layersRef,
        bgColorRef,
        suppressHistoryRef,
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
      layersRef,
      bgColorRef,
      suppressHistoryRef,
      clearHoverShadowRef,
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
    const activeLayerBlocked = !isLayerEditable(layers, activeLayerId);

    canvas.isDrawingMode = isFreeDraw && !activeLayerBlocked;
    canvas.selection = isSelect;

    syncObjectInteractivity(canvas, mode, layers);

    if (isFreeDraw && !activeLayerBlocked) {
      canvas.freeDrawingBrush = createFreeDrawingBrush(canvas, mode, color, strokeW, opacityPct, {
        getActiveLayerId: () => stateRef.current.activeLayerId,
        onErased: saveHistory,
        isLayerLocked: (id: string) => Boolean(layersRef.current.find(l => l.id === id)?.locked),
      });
    }

    if (isSelect) canvas.defaultCursor = 'default';
    else if (activeLayerBlocked && mode !== 'pipette' && mode !== 'crop' && mode !== 'fill') canvas.defaultCursor = 'not-allowed';
    else if (mode === 'fill') canvas.defaultCursor = 'cell';
    else canvas.defaultCursor = 'crosshair';

    canvas.requestRenderAll();
  }, [mode, color, strokeW, opacityPct, layers, activeLayerId, saveHistory]);

  // ─── Actions ──────────────────────────────────────────────────────────
  const deleteSelected = useCallback(() => {
    const c = fabricRef.current;
    if (!c) return;
    const objs = c.getActiveObjects();
    if (!objs.length) return;
    runHistoryBatch(() => {
      objs.forEach(o => c.remove(o));
      c.discardActiveObject();
      c.renderAll();
    });
  }, [runHistoryBatch]);

  const duplicateSelected = useCallback(async () => {
    const c = fabricRef.current;
    if (!c) return;
    const active = c.getActiveObjects();
    if (!active.length) return;
    try {
      const clonedList = await Promise.all(active.map(o => o.clone()));
      runHistoryBatch(() => {
        clonedList.forEach(cloned => {
          cloned.set({
            left: (cloned.left ?? 0) + 18,
            top: (cloned.top ?? 0) + 18,
            evented: true,
            selectable: true,
          });
          setLayerId(cloned, stateRef.current.activeLayerId);
          c.add(cloned);
        });
        reorderCanvasObjectsByLayers(c, layersRef.current);
        applyLayerVisibility(c, layersRef.current, bgColorRef.current);
        if (clonedList.length === 1) {
          c.setActiveObject(clonedList[0]);
        } else {
          c.discardActiveObject();
          const sel = new fabric.ActiveSelection(clonedList, { canvas: c });
          c.setActiveObject(sel);
        }
        c.requestRenderAll();
      });
    } catch (e) { console.error(e); }
  }, [runHistoryBatch]);

  const flipHorizontal = useCallback(() => {
    const c = fabricRef.current;
    if (!c) return;
    const objs = c.getActiveObjects();
    if (!objs.length) return;
    runHistoryBatch(() => {
      objs.forEach(o => o.set('flipX', !o.flipX));
      c.requestRenderAll();
    });
  }, [runHistoryBatch]);

  const rotate90 = useCallback(() => {
    const c = fabricRef.current;
    if (!c) return;
    const objs = c.getActiveObjects();
    if (!objs.length) return;
    runHistoryBatch(() => {
      objs.forEach(o => {
        o.rotate(((o.angle ?? 0) + 90) % 360);
        o.setCoords();
      });
      c.requestRenderAll();
    });
  }, [runHistoryBatch]);

  const clearCanvas = () => {
    const c = fabricRef.current;
    if (!c) return;
    runHistoryBatch(() => {
      const bg = c.getObjects().filter(o => getLayerId(o) === 'bg');
      c.clear();
      bgColorRef.current = 'white';
      bg.forEach(o => c.add(o));
      applyLayerVisibility(c, layersRef.current, bgColorRef.current);
      setStepCnt(1);
      c.renderAll();
    });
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

    runHistoryBatch(() => {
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
    });
    setMode('select');
  }, [applyZoom, zoom, runHistoryBatch]);

  const getExportDataUrl = useCallback((fmt: ExportFormat = 'png') => {
    const c = fabricRef.current;
    if (!c) return '';
    clearHoverShadowRef.current();
    return exportCanvasDataUrl(c, naturalSizeRef.current, cropRectRef.current, fmt);
  }, []);

  const saveToDisk = async () => {
    const data = getExportDataUrl(exportFormat);
    if (!data) return;
    const ext = exportFormat === 'jpeg' ? 'jpg' : exportFormat;
    const filename = `TesseraDesk_${Date.now()}.${ext}`;
    if (window.electronAPI?.saveImageFile) {
      const res = await window.electronAPI.saveImageFile(data, filename, exportFormat);
      if (res?.saved) {
        savedHistoryIdxRef.current = historyIdxRef.current;
      }
      return;
    }
    const a = document.createElement('a');
    a.href = data;
    a.download = filename;
    a.click();
    savedHistoryIdxRef.current = historyIdxRef.current;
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
  }, [textFont, textSize, textBold, textItalic, textUnderline]);

  const applyTextStyleToSelected = useCallback((patch: Partial<{
    fontFamily: string;
    fontSize: number;
    fontWeight: string;
    fontStyle: string;
    underline: boolean;
    fill: string;
  }>) => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const obj = canvas.getActiveObject();
    if (obj?.type === 'i-text') {
      (obj as fabric.IText).set(patch);
      canvas.requestRenderAll();
      saveHistory();
    }
  }, [saveHistory]);

  const handleColorPreview = useCallback((nextColor: string) => {
    setColor(nextColor);
    const canvas = fabricRef.current;
    if (!canvas) return;
    const active = canvas.getActiveObjects();
    if (active.length > 0 && applyStyleToSelectedObjects(active, { color: nextColor })) {
      colorDirtyRef.current = true;
      canvas.requestRenderAll();
    }
  }, []);

  const handleColorCommit = useCallback(() => {
    if (!colorDirtyRef.current) return;
    colorDirtyRef.current = false;
    saveHistory();
  }, [saveHistory]);

  const handleColorChange = useCallback((nextColor: string) => {
    setColor(nextColor);
    const canvas = fabricRef.current;
    if (!canvas) return;
    const active = canvas.getActiveObjects();
    if (active.length > 0 && applyStyleToSelectedObjects(active, { color: nextColor })) {
      colorDirtyRef.current = false;
      canvas.requestRenderAll();
      saveHistory();
    }
  }, [saveHistory]);

  const handleStrokeWChange = useCallback((nextW: number) => {
    setStrokeW(nextW);
    const canvas = fabricRef.current;
    if (!canvas) return;
    const active = canvas.getActiveObjects();
    if (active.length > 0 && applyStyleToSelectedObjects(active, { strokeWidth: nextW })) {
      canvas.requestRenderAll();
    }
  }, []);

  const handleStrokeWCommit = useCallback(() => {
    const active = fabricRef.current?.getActiveObjects() || [];
    if (active.length > 0) {
      saveHistory();
    }
  }, [saveHistory]);

  // ─── Keyboard shortcuts & canvas resize pointer listeners ──────────────
  useEffect(() => {
    const releaseSpacePan = () => {
      if (!isSpaceDownRef.current) return;
      isSpaceDownRef.current = false;
      isDraggingRef.current = false;
      const c = fabricRef.current;
      if (c) {
        const m = stateRef.current.mode;
        const activeLayerBlocked = !isLayerEditable(layersRef.current, stateRef.current.activeLayerId);
        c.isDrawingMode = ['draw', 'marker', 'chalk', 'eraser'].includes(m) && !activeLayerBlocked;
        c.selection = m === 'select';
        c.defaultCursor = m === 'select'
          ? 'default'
          : activeLayerBlocked && m !== 'pipette' && m !== 'crop' && m !== 'fill'
            ? 'not-allowed'
            : m === 'fill'
              ? 'cell'
              : 'crosshair';
        c.requestRenderAll();
      }
    };

    const onDown = (e: KeyboardEvent) => {
      if (showShortcuts) {
        if (e.key === 'Escape') {
          e.preventDefault();
          setShowShortcuts(false);
        }
        return;
      }
      if (showClose) {
        if (e.key === 'Escape') {
          e.preventDefault();
          setShowClose(false);
        }
        return;
      }
      const tag = (document.activeElement as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const activeObj = fabricRef.current?.getActiveObject();
      if (activeObj && (activeObj as fabric.IText).isEditing) return;

      if (e.key === 'Escape' && cropRectRef.current) {
        e.preventDefault();
        cancelCrop();
        return;
      }
      if ((e.key === '?' || e.key === 'F1') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setShowShortcuts(prev => !prev);
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        if (e.repeat) return;
        isSpaceDownRef.current = true;
        const c = fabricRef.current;
        if (c) {
          wasDrawingModeBeforeSpaceRef.current = c.isDrawingMode;
          c.isDrawingMode = false;
          c.selection = false;
          c.defaultCursor = 'grab';
          c.requestRenderAll();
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
        deleteSelected();
      }
      const keyMap: Record<string, DrawMode> = {
        KeyV: 'select', KeyP: 'draw', KeyH: 'marker', KeyE: 'eraser',
        KeyR: 'rect', KeyC: 'circle', KeyL: 'line', KeyA: 'arrow', KeyT: 'text', KeyB: 'blur',
      };
      if (keyMap[e.code] && !e.ctrlKey && !e.metaKey) selectMode(keyMap[e.code]);
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        releaseSpacePan();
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
    window.addEventListener('blur', releaseSpacePan);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', releaseSpacePan);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [handleUndo, handleRedo, zoom, saveHistory, copyToClipboard, deleteSelected, duplicateSelected, cancelCrop, showClose, showShortcuts, selectMode]);

  const bringForward = () => {
    const c = fabricRef.current;
    if (!c) return;
    if (moveObjectsWithinLayer(c, c.getActiveObjects(), 'forward')) {
      c.renderAll();
      saveHistory();
    }
  };
  const sendBackward = () => {
    const c = fabricRef.current;
    if (!c) return;
    if (moveObjectsWithinLayer(c, c.getActiveObjects(), 'backward')) {
      c.renderAll();
      saveHistory();
    }
  };
  const doSaveAndClose = async () => {
    const data = getExportDataUrl(exportFormat);
    if (!data) return;
    const ext = exportFormat === 'jpeg' ? 'jpg' : exportFormat;
    const filename = `TesseraDesk_${Date.now()}.${ext}`;
    if (window.electronAPI?.saveImageFile) {
      const res = await window.electronAPI.saveImageFile(data, filename, exportFormat);
      if (!res?.saved) return;
      savedHistoryIdxRef.current = historyIdxRef.current;
      window.electronAPI.closePreviewWindow?.();
      window.close();
      return;
    }
    const a = document.createElement('a');
    a.href = data;
    a.download = filename;
    a.click();
    savedHistoryIdxRef.current = historyIdxRef.current;
    scheduleTimeout(() => {
      window.electronAPI?.closePreviewWindow?.();
      window.close();
    }, 400);
  };
  const doCloseNoSave = () => {
    window.electronAPI?.closePreviewWindow();
    window.close();
  };
  const handleCloseEditor = () => {
    if (historyIdxRef.current === savedHistoryIdxRef.current) {
      doCloseNoSave();
    } else {
      setShowClose(true);
    }
  };

  // ─── Layer management ─────────────────────────────────────────────────
  const addLayer = () => {
    const id = `layer-${Date.now()}`;
    const layerPrefix = t(language as Lang, 'ieLayerPrefix');
    const next = [...layersRef.current, { id, name: `${layerPrefix} ${layersRef.current.length}`, visible: true }];
    layersRef.current = next;
    setLayers(next);
    setActiveLayerId(id);
  };
  const delLayer = (id: string) => {
    if (id === 'bg') return;
    const next = layersRef.current.filter(l => l.id !== id);
    layersRef.current = next;
    setLayers(next);
    setActiveLayerId(next[next.length - 1]?.id ?? 'bg');
    const c = fabricRef.current;
    if (c) {
      runHistoryBatch(() => {
        c.getObjects().filter(o => getLayerId(o) === id).forEach(o => c.remove(o));
        c.renderAll();
      });
    }
  };
  const toggleVisible = (id: string) => {
    const c = fabricRef.current;
    const next = layersRef.current.map(l => (l.id === id ? { ...l, visible: !l.visible } : l));
    layersRef.current = next;
    setLayers(next);
    if (c) {
      runHistoryBatch(() => {
        applyLayerVisibility(c, next, bgColorRef.current);
        c.renderAll();
      });
    }
  };
  const toggleLock = (id: string) => {
    if (id === 'bg') return;
    const c = fabricRef.current;
    const next = layersRef.current.map(l => (l.id === id ? { ...l, locked: !l.locked } : l));
    layersRef.current = next;
    setLayers(next);
    if (c) {
      runHistoryBatch(() => {
        syncObjectInteractivity(c, stateRef.current.mode, next);
        const active = c.getActiveObjects();
        if (active.some(o => (getLayerId(o) ?? 'layer-1') === id)) {
          c.discardActiveObject();
        }
        c.requestRenderAll();
      });
    }
  };
  const renameLayer = (id: string, name: string) => {
    const next = layersRef.current.map(l => (l.id === id ? { ...l, name } : l));
    layersRef.current = next;
    setLayers(next);
  };
  const onLayerDragStart = (id: string) => { dragLayerIdRef.current = id; };
  const onLayerDrop = (targetId: string) => {
    const fromId = dragLayerIdRef.current;
    dragLayerIdRef.current = null;
    if (!fromId || fromId === targetId || fromId === 'bg' || targetId === 'bg') return;
    const fi = layersRef.current.findIndex(l => l.id === fromId);
    const ti = layersRef.current.findIndex(l => l.id === targetId);
    if (fi === -1 || ti === -1) return;
    const next = [...layersRef.current];
    const [moved] = next.splice(fi, 1);
    next.splice(ti, 0, moved);
    layersRef.current = next;
    setLayers(next);
    const c = fabricRef.current;
    if (c) {
      runHistoryBatch(() => {
        reorderCanvasObjectsByLayers(c, next);
        c.requestRenderAll();
      });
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

  const handleOpacityCommit = useCallback(() => {
    const active = fabricRef.current?.getActiveObjects() || [];
    if (active.length > 0) {
      saveHistory();
    }
  }, [saveHistory]);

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

      {showShortcuts && (
        <ImageEditorShortcutsModal
          language={language}
          onClose={() => setShowShortcuts(false)}
        />
      )}

      {/* ── Window titlebar (draggable, supports windowed / maximized toggle) ── */}
      <div
        onDoubleClick={() => window.electronAPI?.windowToggleMaximize?.()}
        style={{
          height: 30,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 8px 0 12px',
          background: 'var(--bg-card)',
          borderBottom: '1px solid var(--glass-border)',
          flexShrink: 0,
          WebkitAppRegion: 'drag',
          userSelect: 'none',
        } as React.CSSProperties}
      >
        <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', letterSpacing: 0.3 }}>
          TesseraDesk · {t(language as Lang, 'paint')}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, WebkitAppRegion: 'no-drag' } as React.CSSProperties}>
          <button
            type="button"
            className="icon-btn"
            onClick={() => window.electronAPI?.windowMinimize()}
            title={t(language as Lang, 'minimizeWindow')}
            style={{ width: 26, height: 22, padding: 0, background: 'transparent', color: 'var(--text-muted)' }}
          >
            <Minus size={14} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => window.electronAPI?.windowToggleMaximize?.()}
            title={t(language as Lang, isMaximized ? 'restoreWindow' : 'maximizeWindow')}
            style={{ width: 26, height: 22, padding: 0, background: 'transparent', color: 'var(--text-muted)' }}
          >
            {isMaximized ? (
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="8" y="3" width="13" height="13" rx="2" />
                <path d="M5 8H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-1" />
              </svg>
            ) : (
              <Square size={12} />
            )}
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={handleCloseEditor}
            title={t(language as Lang, 'closeWindow')}
            style={{ width: 26, height: 22, padding: 0, background: 'transparent', color: 'rgba(255,80,80,0.9)' }}
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {showTextBar && (
        <ImageEditorTextBar
          language={language}
          textFont={textFont}
          onTextFontChange={font => {
            setTextFont(font);
            applyTextStyleToSelected({ fontFamily: font });
          }}
          textSize={textSize}
          onTextSizeChange={size => {
            setTextSize(size);
            applyTextStyleToSelected({ fontSize: size });
          }}
          textBold={textBold}
          onToggleBold={() => {
            const next = !textBold;
            setTextBold(next);
            applyTextStyleToSelected({ fontWeight: next ? 'bold' : 'normal' });
          }}
          textItalic={textItalic}
          onToggleItalic={() => {
            const next = !textItalic;
            setTextItalic(next);
            applyTextStyleToSelected({ fontStyle: next ? 'italic' : 'normal' });
          }}
          textUnderline={textUnderline}
          onToggleUnderline={() => {
            const next = !textUnderline;
            setTextUnderline(next);
            applyTextStyleToSelected({ underline: next });
          }}
          color={color}
          onColorChange={handleColorChange}
          onColorPreview={handleColorPreview}
          onColorCommit={handleColorCommit}
        />
      )}

      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        <ImageEditorLeftBar
          language={language}
          mode={mode}
          onSelectMode={selectMode}
          color={color}
          onColorChange={handleColorChange}
          onColorPreview={handleColorPreview}
          onColorCommit={handleColorCommit}
          strokeW={strokeW}
          onStrokeWChange={handleStrokeWChange}
          onStrokeWCommit={handleStrokeWCommit}
          opacityPct={opacityPct}
          onOpacityChange={handleOpacityChange}
          onOpacityCommit={handleOpacityCommit}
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

        {/* ── Canvas area (scrollable, properly centered, fixed floating topbar) ── */}
        <div style={{ flex: 1, position: 'relative', overflow: 'hidden', background: 'var(--bg-main)' }}>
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
            showShortcuts={showShortcuts}
            onToggleShortcuts={() => setShowShortcuts(p => !p)}
            copiedFlash={copiedFlash}
            onCopyToClipboard={copyToClipboard}
            exportFormat={exportFormat}
            onCycleExportFormat={() => setExportFormat(f => (f === 'png' ? 'jpeg' : f === 'jpeg' ? 'webp' : 'png'))}
            onSaveToDisk={saveToDisk}
          />

          <div
            ref={canvasScrollRef}
            style={{ position: 'absolute', inset: 0, overflow: 'auto', scrollbarColor: 'var(--glass-border) transparent' }}
          >
            <div ref={canvasCenteringRef} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <div
                style={{
                  position: 'relative',
                  boxShadow: '0 16px 70px rgba(0,0,0,0.85)',
                  borderRadius: 2,
                  backgroundImage:
                    'linear-gradient(45deg, rgba(128,128,128,0.18) 25%, transparent 25%), ' +
                    'linear-gradient(-45deg, rgba(128,128,128,0.18) 25%, transparent 25%), ' +
                    'linear-gradient(45deg, transparent 75%, rgba(128,128,128,0.18) 75%), ' +
                    'linear-gradient(-45deg, transparent 75%, rgba(128,128,128,0.18) 75%)',
                  backgroundSize: '16px 16px',
                  backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0',
                  backgroundColor: '#1e1e24',
                  flexShrink: 0,
                }}
              >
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
            onToggleLock={toggleLock}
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
        <span>
          {t(language as Lang, 'editorStatusLayer')}: {layers.find(l => l.id === activeLayerId)?.name ?? '—'}
          {layers.find(l => l.id === activeLayerId)?.locked ? ' 🔒' : ''}
          {layers.find(l => l.id === activeLayerId)?.visible === false ? (language === 'ru' ? ' (скрыт)' : ' (hidden)') : ''}
        </span>
        <span>·</span>
        <span>{t(language as Lang, 'editorStatusHint')}</span>
        <span>·</span>
        <span>v{CURRENT_VERSION}</span>
      </div>
    </div>
  );
}
