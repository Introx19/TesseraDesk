import type { MutableRefObject, RefObject } from 'react';
import * as fabric from 'fabric';
import { t, type Lang } from '../../i18n/texts';
import {
  clampNumber,
  createShape,
  getLayerId,
  setLayerId,
  type CanvasSize,
  type DrawMode,
  type EditorStateSnapshot,
  type Layer,
  type LayeredFabricObject,
  type ResizeState,
  type TextEditorState,
} from './imageEditorTypes';
import {
  applyLayerVisibility,
  buildSprayPathData,
  clampObjectMovementToCanvas,
  constrainShapePoint,
  createMosaicDataUrl,
  isLayerEditable,
  reorderCanvasObjectsByLayers,
  syncObjectInteractivity,
  type SprayDot,
} from './imageEditorLayers';

export function applyZoomToCanvas(
  canvas: fabric.Canvas | null,
  naturalSize: CanvasSize,
  scrollEl: HTMLDivElement | null,
  centeringEl: HTMLDivElement | null,
  nextZoom: number
): number {
  const z = clampNumber(nextZoom, 0.1, 5, 1);
  if (!canvas) return z;
  const displayW = Math.round(naturalSize.w * z);
  const displayH = Math.round(naturalSize.h * z);
  canvas.setZoom(z);
  canvas.setDimensions({ width: displayW, height: displayH });
  if (centeringEl) {
    const PADDING = 40;
    const cW = scrollEl ? scrollEl.clientWidth : 0;
    const cH = scrollEl ? scrollEl.clientHeight : 0;
    centeringEl.style.width = `${Math.max(cW, displayW + PADDING * 2)}px`;
    centeringEl.style.height = `${Math.max(cH, displayH + PADDING * 2)}px`;
  }
  canvas.requestRenderAll();
  return z;
}

export function applyResizePointerMove(
  e: PointerEvent,
  rs: ResizeState,
  canvas: fabric.Canvas,
  zoom: number
): CanvasSize {
  const rawDx = (e.clientX - rs.startX) / zoom;
  const rawDy = (e.clientY - rs.startY) / zoom;
  let newW = rs.startW;
  let newH = rs.startH;
  let shiftX = 0;
  let shiftY = 0;

  if (rs.type.includes('w')) {
    newW = Math.max(10, Math.round(rs.startW - rawDx));
    shiftX = rs.startW - newW;
  } else if (rs.type.includes('e')) {
    newW = Math.max(10, Math.round(rs.startW + rawDx));
  }

  if (rs.type.includes('n')) {
    newH = Math.max(10, Math.round(rs.startH - rawDy));
    shiftY = rs.startH - newH;
  } else if (rs.type.includes('s')) {
    newH = Math.max(10, Math.round(rs.startH + rawDy));
  }

  if (shiftX !== 0 || shiftY !== 0) {
    rs.objs.forEach(({ obj, left, top }) => {
      if (left !== undefined) obj.set('left', left - shiftX);
      if (top !== undefined) obj.set('top', top - shiftY);
      obj.setCoords();
    });
  }

  canvas.setDimensions({ width: Math.round(newW * zoom), height: Math.round(newH * zoom) });
  return { w: newW, h: newH };
}

export interface CanvasSetupContext {
  canvas: fabric.Canvas;
  fabricRef: RefObject<fabric.Canvas | null>;
  naturalSizeRef: MutableRefObject<CanvasSize>;
  canvasScrollRef: RefObject<HTMLDivElement | null>;
  canvasCenteringRef: RefObject<HTMLDivElement | null>;
  languageRef: RefObject<string>;
  stateRef: RefObject<EditorStateSnapshot>;
  textStateRef: RefObject<TextEditorState>;
  isDrawingShape: MutableRefObject<boolean>;
  startPos: MutableRefObject<{ x: number; y: number }>;
  activeShape: MutableRefObject<fabric.Object | null>;
  isSprayingRef: MutableRefObject<boolean>;
  sprayDotsRef: MutableRefObject<SprayDot[]>;
  cropRectRef: MutableRefObject<fabric.Rect | null>;
  isCroppingRef: MutableRefObject<boolean>;
  isSpaceDownRef: MutableRefObject<boolean>;
  isDraggingRef: MutableRefObject<boolean>;
  lastPosRef: MutableRefObject<{ x: number; y: number }>;
  layersRef: RefObject<Layer[]>;
  bgColorRef: MutableRefObject<string>;
  suppressHistoryRef: MutableRefObject<boolean>;
  clearHoverShadowRef?: MutableRefObject<() => void>;
  saveHistory: () => void;
  scheduleTimeout: (fn: () => void, delay: number) => ReturnType<typeof setTimeout>;
  onZoomChange: (zoom: number) => void;
  onModeChange: (mode: DrawMode) => void;
  onColorChange: (color: string) => void;
  onStepCountIncrement: () => void;
  onCropReadyChange: (ready: boolean) => void;
  onSelectionTextSync: (isText: boolean, textObj?: fabric.IText) => void;
}

export function insertImageLayer(
  src: string,
  ctx: {
    fabricRef: RefObject<fabric.Canvas | null>;
    naturalSizeRef: MutableRefObject<CanvasSize>;
    canvasScrollRef: RefObject<HTMLDivElement | null>;
    canvasCenteringRef: RefObject<HTMLDivElement | null>;
    stateRef: RefObject<EditorStateSnapshot>;
    layersRef: RefObject<Layer[]>;
    bgColorRef: MutableRefObject<string>;
    suppressHistoryRef: MutableRefObject<boolean>;
    saveHistory: () => void;
    scheduleTimeout: (fn: () => void, delay: number) => ReturnType<typeof setTimeout>;
    onCanvasSizeChange: (size: CanvasSize) => void;
    onZoomChange: (zoom: number) => void;
  }
): void {
  if (!ctx.fabricRef.current) {
    ctx.scheduleTimeout(() => insertImageLayer(src, ctx), 50);
    return;
  }

  fabric.FabricImage.fromURL(src).then((img: fabric.FabricImage) => {
    const canvas = ctx.fabricRef.current;
    if (!canvas) return;
    let targetLayerId = ctx.stateRef.current.activeLayerId;
    if (!isLayerEditable(ctx.layersRef.current, targetLayerId)) {
      const editable = [...ctx.layersRef.current].reverse().find(l => isLayerEditable(ctx.layersRef.current, l.id));
      if (!editable) return;
      targetLayerId = editable.id;
    }
    setLayerId(img, targetLayerId);

    const imgW = img.width || 0;
    const imgH = img.height || 0;

    let left = 0;
    let top = 0;
    const currentZoom = canvas.getZoom();
    const vpt = canvas.viewportTransform;

    if (vpt) {
      const centerX = (canvas.getWidth() / 2 - vpt[4]) / currentZoom;
      const centerY = (canvas.getHeight() / 2 - vpt[5]) / currentZoom;
      left = centerX - imgW / 2;
      top = centerY - imgH / 2;
    }

    if (left < 0) left = 0;
    if (top < 0) top = 0;

    img.set({ left, top, originX: 'left', originY: 'top' });

    const neededW = Math.ceil(left + imgW);
    const neededH = Math.ceil(top + imgH);
    let currentW = ctx.naturalSizeRef.current.w;
    let currentH = ctx.naturalSizeRef.current.h;
    let expanded = false;

    if (neededW > currentW) { currentW = neededW; expanded = true; }
    if (neededH > currentH) { currentH = neededH; expanded = true; }

    if (expanded) {
      ctx.naturalSizeRef.current = { w: currentW, h: currentH };
      ctx.onCanvasSizeChange({ w: currentW, h: currentH });
      const displayW = Math.round(currentW * currentZoom);
      const displayH = Math.round(currentH * currentZoom);
      canvas.setDimensions({ width: displayW, height: displayH });

      const centerEl = ctx.canvasCenteringRef.current;
      if (centerEl) {
        const PADDING = 80;
        const cont = ctx.canvasScrollRef.current;
        const cW = cont ? cont.clientWidth : 0;
        const cH = cont ? cont.clientHeight : 0;
        centerEl.style.width = `${Math.max(cW, displayW + PADDING * 2)}px`;
        centerEl.style.height = `${Math.max(cH, displayH + PADDING * 2)}px`;
      }
    }

    const isFirstImage = canvas.getObjects().length === 0;
    ctx.suppressHistoryRef.current = true;
    try {
      canvas.add(img);
      reorderCanvasObjectsByLayers(canvas, ctx.layersRef.current);
      applyLayerVisibility(canvas, ctx.layersRef.current, ctx.bgColorRef.current);
      syncObjectInteractivity(canvas, ctx.stateRef.current.mode, ctx.layersRef.current);
      if (ctx.stateRef.current.mode === 'select') {
        canvas.setActiveObject(img);
      }
    } finally {
      ctx.suppressHistoryRef.current = false;
    }
    ctx.saveHistory();

    if (isFirstImage) {
      const fitImage = () => {
        const cont = ctx.canvasScrollRef.current;
        if (cont && ctx.fabricRef.current) {
          const PADDING = 30;
          const cW = cont.clientWidth;
          const cH = cont.clientHeight;
          if (cW > 10 && cH > 10) {
            const w = ctx.naturalSizeRef.current.w;
            const h = ctx.naturalSizeRef.current.h;
            const fitZ = Math.min((cW - PADDING * 2) / w, (cH - PADDING * 2) / h, 1.0);
            const finalZ = Math.max(fitZ, 0.05);
            ctx.fabricRef.current.setZoom(finalZ);
            ctx.onZoomChange(finalZ);
            const displayW = Math.round(w * finalZ);
            const displayH = Math.round(h * finalZ);
            ctx.fabricRef.current.setDimensions({ width: displayW, height: displayH });

            const centerEl = ctx.canvasCenteringRef.current;
            if (centerEl) {
              centerEl.style.width = `${Math.max(cW, displayW + PADDING * 2)}px`;
              centerEl.style.height = `${Math.max(cH, displayH + PADDING * 2)}px`;
            }
            ctx.fabricRef.current.renderAll();
          }
        }
      };
      fitImage();
      ctx.scheduleTimeout(fitImage, 200);
    }

    canvas.renderAll();

    ctx.scheduleTimeout(() => {
      const cont = ctx.canvasScrollRef.current;
      if (!cont) return;
      const cW = cont.clientWidth;
      const cH = cont.clientHeight;

      const z = canvas.getZoom();
      const displayW = Math.round(ctx.naturalSizeRef.current.w * z);
      const displayH = Math.round(ctx.naturalSizeRef.current.h * z);

      const centerEl = ctx.canvasCenteringRef.current;
      const wrapperW = centerEl ? parseInt(centerEl.style.width || '0', 10) : 0;
      const wrapperH = centerEl ? parseInt(centerEl.style.height || '0', 10) : 0;

      const canvasOffsetLeft = (wrapperW - displayW) / 2;
      const canvasOffsetTop = (wrapperH - displayH) / 2;

      const imgCenterX = canvasOffsetLeft + (left + imgW / 2) * z;
      const imgCenterY = canvasOffsetTop + (top + imgH / 2) * z;

      cont.scrollLeft = Math.round(imgCenterX - cW / 2);
      cont.scrollTop = Math.round(imgCenterY - cH / 2);
    }, 0);
  });
}

export function attachCanvasListeners(ctx: CanvasSetupContext): void {
  const { canvas } = ctx;

  const PADDING = 30;
  const attemptAutoFit = (attempts: number) => {
    if (canvas.getObjects().length > 0) return;
    const cont = ctx.canvasScrollRef.current;
    if (!cont || !ctx.fabricRef.current) return;
    const cW = cont.clientWidth;
    const cH = cont.clientHeight;
    if (cW < 10 || cH < 10) {
      if (attempts < 20) ctx.scheduleTimeout(() => attemptAutoFit(attempts + 1), 100);
      return;
    }
    const currW = ctx.naturalSizeRef.current.w;
    const currH = ctx.naturalSizeRef.current.h;
    const fitZ = Math.min((cW - PADDING * 2) / currW, (cH - PADDING * 2) / currH, 1.0);
    const finalZ = Math.max(fitZ, 0.05);
    canvas.setZoom(finalZ);
    const displayW = Math.round(currW * finalZ);
    const displayH = Math.round(currH * finalZ);
    canvas.setDimensions({ width: displayW, height: displayH });
    ctx.onZoomChange(finalZ);

    const centerEl = ctx.canvasCenteringRef.current;
    if (centerEl) {
      const wrapperW = Math.max(cW, displayW + PADDING * 2);
      const wrapperH = Math.max(cH, displayH + PADDING * 2);
      centerEl.style.width = `${wrapperW}px`;
      centerEl.style.height = `${wrapperH}px`;

      ctx.scheduleTimeout(() => {
        if (cont) {
          cont.scrollLeft = Math.round((wrapperW - cW) / 2);
          cont.scrollTop = Math.round((wrapperH - cH) / 2);
        }
      }, 0);
    }
  };
  ctx.scheduleTimeout(() => attemptAutoFit(0), 100);

  const isCropOverlay = (obj?: fabric.FabricObject | null) =>
    Boolean(obj && (obj === ctx.cropRectRef.current || (obj as LayeredFabricObject).isCropOverlay));

  canvas.on('object:modified', e => {
    if (!ctx.suppressHistoryRef.current && !isCropOverlay(e.target)) ctx.saveHistory();
  });
  canvas.on('object:removed', e => {
    if (!ctx.suppressHistoryRef.current && !ctx.isDrawingShape.current && !ctx.isSprayingRef.current && !isCropOverlay(e.target)) {
      ctx.saveHistory();
    }
  });
  canvas.on('object:added', e => {
    if (
      !ctx.suppressHistoryRef.current &&
      !canvas.isDrawingMode &&
      !ctx.isDrawingShape.current &&
      !ctx.isSprayingRef.current &&
      !isCropOverlay(e.target)
    ) {
      ctx.saveHistory();
    }
  });
  canvas.on('path:created', e => {
    if (!e.path) return;
    setLayerId(e.path, ctx.stateRef.current.activeLayerId);
    reorderCanvasObjectsByLayers(canvas, ctx.layersRef.current);
    applyLayerVisibility(canvas, ctx.layersRef.current, ctx.bgColorRef.current);
    syncObjectInteractivity(canvas, ctx.stateRef.current.mode, ctx.layersRef.current);
    canvas.requestRenderAll();
    ctx.saveHistory();
  });

  canvas.on('object:moving', e => {
    const obj = e.target;
    if (!obj) return;
    const { w: W, h: H } = ctx.naturalSizeRef.current;
    clampObjectMovementToCanvas(obj, W, H);
  });

  const savedShadows = new WeakMap<fabric.FabricObject, fabric.Shadow | null>();
  let hoveredObj: fabric.FabricObject | null = null;

  const clearHoverShadow = () => {
    if (!hoveredObj) return;
    const prevShadow = savedShadows.get(hoveredObj);
    hoveredObj.set('shadow', prevShadow ?? undefined);
    savedShadows.delete(hoveredObj);
    hoveredObj = null;
  };
  if (ctx.clearHoverShadowRef) {
    ctx.clearHoverShadowRef.current = clearHoverShadow;
  }

  canvas.on('mouse:over', e => {
    const obj = e.target;
    if (!obj || getLayerId(obj) === 'bg' || ctx.stateRef.current.mode !== 'select') return;
    if (hoveredObj && hoveredObj !== obj) {
      clearHoverShadow();
    }
    if (!savedShadows.has(obj)) {
      savedShadows.set(obj, (obj.shadow as fabric.Shadow | null | undefined) ?? null);
    }
    hoveredObj = obj;
    obj.set('shadow', new fabric.Shadow({ color: 'rgba(59,130,246,0.5)', blur: 16, offsetX: 0, offsetY: 0 }));
    canvas.renderAll();
  });
  canvas.on('mouse:out', e => {
    const obj = e.target;
    if (!obj || obj !== hoveredObj) return;
    clearHoverShadow();
    canvas.renderAll();
  });

  const handleSelection = (e: { selected?: fabric.FabricObject[] }) => {
    const obj = e.selected?.[0];
    if (obj?.type === 'i-text') {
      ctx.onSelectionTextSync(true, obj as fabric.IText);
    } else {
      ctx.onSelectionTextSync(false);
    }
  };
  canvas.on('selection:created', handleSelection);
  canvas.on('selection:updated', handleSelection);
  canvas.on('selection:cleared', () => ctx.onSelectionTextSync(false));

  canvas.on('mouse:wheel', opt => {
    if (!opt.e.ctrlKey) return;
    opt.e.preventDefault();
    opt.e.stopPropagation();
    const rawZoom = canvas.getZoom() * (0.999 ** opt.e.deltaY);
    const nextZoom = applyZoomToCanvas(
      canvas,
      ctx.naturalSizeRef.current,
      ctx.canvasScrollRef.current,
      ctx.canvasCenteringRef.current,
      rawZoom
    );
    ctx.onZoomChange(nextZoom);
  });

  canvas.on('mouse:down', o => {
    clearHoverShadow();
    if (ctx.isSpaceDownRef.current) {
      ctx.isDraggingRef.current = true;
      canvas.selection = false;
      canvas.defaultCursor = 'grabbing';
      ctx.lastPosRef.current = { x: (o.e as MouseEvent).clientX, y: (o.e as MouseEvent).clientY };
      return;
    }

    const { mode: m, color: c, strokeW: sw, opacityPct: op, fillShapes: fs, stepCnt: sc, activeLayerId: al } = ctx.stateRef.current;
    const pointer = o.scenePoint;
    if (!pointer) return;
    const { w: nW, h: nH } = ctx.naturalSizeRef.current;

    if (m === 'pipette') {
      const el = canvas.getElement();
      const rawCtx = el.getContext('2d');
      if (rawCtx) {
        const retina = canvas.getRetinaScaling();
        const vp = o.viewportPoint;
        const px = clampNumber(Math.floor(vp.x * retina), 0, Math.max(0, el.width - 1), 0);
        const py = clampNumber(Math.floor(vp.y * retina), 0, Math.max(0, el.height - 1), 0);
        const d = rawCtx.getImageData(px, py, 1, 1).data;
        ctx.onColorChange('#' + [d[0], d[1], d[2]].map(v => v.toString(16).padStart(2, '0')).join(''));
        ctx.onModeChange('draw');
      }
      return;
    }

    if (m === 'fill') {
      const target = o.target;
      if (target && target.type !== 'image' && target.type !== 'group') {
        target.set('fill', c);
      } else {
        const bgLayer = ctx.layersRef.current.find(l => l.id === 'bg');
        if (bgLayer && !bgLayer.visible) return;
        ctx.bgColorRef.current = c;
        applyLayerVisibility(canvas, ctx.layersRef.current, c);
      }
      canvas.renderAll();
      ctx.saveHistory();
      return;
    }

    if (m === 'text') {
      if (!isLayerEditable(ctx.layersRef.current, al)) return;
      const ts = ctx.textStateRef.current;
      const text = new fabric.IText(t(ctx.languageRef.current as Lang, 'ieDefaultText'), {
        left: pointer.x,
        top: pointer.y,
        originX: 'left',
        originY: 'top',
        fill: c,
        fontFamily: ts.textFont,
        fontSize: ts.textSize,
        fontWeight: ts.textBold ? 'bold' : 'normal',
        fontStyle: ts.textItalic ? 'italic' : 'normal',
        underline: ts.textUnderline,
        selectable: true,
        evented: true,
      });
      setLayerId(text, al);
      ctx.suppressHistoryRef.current = true;
      try {
        canvas.add(text);
        reorderCanvasObjectsByLayers(canvas, ctx.layersRef.current);
        applyLayerVisibility(canvas, ctx.layersRef.current, ctx.bgColorRef.current);
        canvas.setActiveObject(text);
      } finally {
        ctx.suppressHistoryRef.current = false;
      }
      text.enterEditing();
      text.selectAll();
      ctx.saveHistory();
      ctx.onModeChange('select');
      return;
    }

    if (m === 'step') {
      if (!isLayerEditable(ctx.layersRef.current, al)) return;
      const circ = new fabric.Circle({ radius: 20, fill: c, originX: 'center', originY: 'center' });
      const lbl = new fabric.Text(sc.toString(), {
        fontSize: 22, fill: 'white', originX: 'center', originY: 'center',
        fontWeight: 'bold', fontFamily: 'Inter,sans-serif',
      });
      const grp = new fabric.Group([circ, lbl], {
        left: pointer.x - 20, top: pointer.y - 20, selectable: false, evented: false,
      });
      setLayerId(grp, al);
      ctx.suppressHistoryRef.current = true;
      try {
        canvas.add(grp);
        reorderCanvasObjectsByLayers(canvas, ctx.layersRef.current);
        applyLayerVisibility(canvas, ctx.layersRef.current, ctx.bgColorRef.current);
      } finally {
        ctx.suppressHistoryRef.current = false;
      }
      ctx.saveHistory();
      ctx.onStepCountIncrement();
      return;
    }

    if (m === 'crop') {
      canvas.selection = false;
      if (ctx.cropRectRef.current) {
        canvas.remove(ctx.cropRectRef.current);
        ctx.cropRectRef.current = null;
      }
      ctx.onCropReadyChange(false);
      const sx = clampNumber(pointer.x, 0, nW, 0);
      const sy = clampNumber(pointer.y, 0, nH, 0);
      ctx.isCroppingRef.current = true;
      ctx.startPos.current = { x: sx, y: sy };
      const rect = new fabric.Rect({
        left: sx, top: sy, width: 0, height: 0,
        originX: 'left', originY: 'top',
        fill: 'rgba(234,179,8,0.08)',
        stroke: '#eab308',
        strokeWidth: 2,
        strokeDashArray: [6, 4],
        selectable: false,
        evented: false,
        excludeFromExport: true,
      });
      (rect as LayeredFabricObject).isCropOverlay = true;
      ctx.cropRectRef.current = rect;
      canvas.add(rect);
      canvas.requestRenderAll();
      return;
    }

    if (m === 'blur') {
      if (!isLayerEditable(ctx.layersRef.current, al)) return;
      canvas.selection = false;
      ctx.isDrawingShape.current = true;
      const sx = clampNumber(pointer.x, 0, nW, 0);
      const sy = clampNumber(pointer.y, 0, nH, 0);
      ctx.startPos.current = { x: sx, y: sy };
      const preview = new fabric.Rect({
        left: sx,
        top: sy,
        width: 0,
        height: 0,
        originX: 'left',
        originY: 'top',
        fill: 'rgba(59,130,246,0.12)',
        stroke: '#3b82f6',
        strokeWidth: 1.5,
        strokeDashArray: [5, 4],
        selectable: false,
        evented: false,
        excludeFromExport: true,
      });
      (preview as LayeredFabricObject).isCropOverlay = true;
      ctx.activeShape.current = preview;
      canvas.add(preview);
      canvas.requestRenderAll();
      return;
    }

    if (m === 'spray') {
      if (!isLayerEditable(ctx.layersRef.current, al)) return;
      canvas.selection = false;
      ctx.isSprayingRef.current = true;
      ctx.sprayDotsRef.current = [];
      return;
    }

    if (['rect', 'roundrect', 'circle', 'triangle', 'diamond', 'pentagon', 'star', 'line', 'arrow'].includes(m)) {
      if (!isLayerEditable(ctx.layersRef.current, al)) return;
      ctx.isDrawingShape.current = true;
      canvas.selection = false;
      ctx.startPos.current = { x: pointer.x, y: pointer.y };
      ctx.activeShape.current = createShape(m, pointer.x, pointer.y, pointer.x, pointer.y, c, sw, false, fs, op / 100);
      if (ctx.activeShape.current) canvas.add(ctx.activeShape.current);
    }
  });

  canvas.on('mouse:move', o => {
    if (ctx.isDraggingRef.current && ctx.isSpaceDownRef.current) {
      const e = o.e as MouseEvent;
      const wrapper = ctx.canvasScrollRef.current;
      if (wrapper) {
        wrapper.scrollLeft -= e.clientX - ctx.lastPosRef.current.x;
        wrapper.scrollTop -= e.clientY - ctx.lastPosRef.current.y;
      }
      ctx.lastPosRef.current = { x: e.clientX, y: e.clientY };
      return;
    }

    const { mode: m, color: c, strokeW: sw, opacityPct: op, fillShapes: fs, activeLayerId: al } = ctx.stateRef.current;
    const { w: nW, h: nH } = ctx.naturalSizeRef.current;

    if (m === 'spray' && ctx.isSprayingRef.current) {
      const pointer = o.scenePoint;
      if (!pointer) return;
      if (pointer.x < 0 || pointer.x > nW || pointer.y < 0 || pointer.y > nH) return;
      const ctxTop = canvas.contextTop;
      const vpt = canvas.viewportTransform;
      ctxTop.save();
      if (vpt) ctxTop.transform(vpt[0], vpt[1], vpt[2], vpt[3], vpt[4], vpt[5]);
      ctxTop.fillStyle = c;
      ctxTop.globalAlpha = op / 100;
      for (let i = 0; i < 10; i++) {
        const spread = sw * 6;
        const dx = (Math.random() - 0.5) * spread;
        const dy = (Math.random() - 0.5) * spread;
        const ex = pointer.x + dx;
        const ey = pointer.y + dy;
        if (ex < 0 || ex > nW || ey < 0 || ey > nH) continue;
        const r = Math.random() * 1.5 + 0.5;
        ctx.sprayDotsRef.current.push({ x: ex, y: ey, r });
        ctxTop.beginPath();
        ctxTop.arc(ex, ey, r, 0, Math.PI * 2);
        ctxTop.fill();
      }
      ctxTop.restore();
      return;
    }

    const shiftKey = Boolean((o.e as MouseEvent).shiftKey);

    if (m === 'crop' && ctx.isCroppingRef.current && ctx.cropRectRef.current) {
      const pointer = o.scenePoint;
      if (!pointer) return;
      const constrained = constrainShapePoint('crop', ctx.startPos.current.x, ctx.startPos.current.y, pointer.x, pointer.y, shiftKey);
      const px = clampNumber(constrained.x, 0, nW, 0);
      const py = clampNumber(constrained.y, 0, nH, 0);
      const left = Math.min(ctx.startPos.current.x, px);
      const top = Math.min(ctx.startPos.current.y, py);
      const width = Math.abs(px - ctx.startPos.current.x);
      const height = Math.abs(py - ctx.startPos.current.y);
      ctx.cropRectRef.current.set({ left, top, width, height });
      ctx.cropRectRef.current.setCoords();
      canvas.requestRenderAll();
      return;
    }

    if (m === 'blur' && ctx.isDrawingShape.current && ctx.activeShape.current) {
      const pointer = o.scenePoint;
      if (!pointer) return;
      const constrained = constrainShapePoint('blur', ctx.startPos.current.x, ctx.startPos.current.y, pointer.x, pointer.y, shiftKey);
      const px = clampNumber(constrained.x, 0, nW, 0);
      const py = clampNumber(constrained.y, 0, nH, 0);
      const left = Math.min(ctx.startPos.current.x, px);
      const top = Math.min(ctx.startPos.current.y, py);
      const width = Math.abs(px - ctx.startPos.current.x);
      const height = Math.abs(py - ctx.startPos.current.y);
      ctx.activeShape.current.set({ left, top, width, height });
      ctx.activeShape.current.setCoords();
      canvas.requestRenderAll();
      return;
    }

    if (!ctx.isDrawingShape.current || !ctx.activeShape.current) return;
    const pointer = o.scenePoint;
    if (!pointer) return;
    const { x: sx, y: sy } = ctx.startPos.current;
    const constrained = constrainShapePoint(m, sx, sy, pointer.x, pointer.y, shiftKey);

    canvas.remove(ctx.activeShape.current);
    ctx.activeShape.current = createShape(m, sx, sy, constrained.x, constrained.y, c, sw, false, fs, op / 100);
    if (ctx.activeShape.current) {
      setLayerId(ctx.activeShape.current, al);
      canvas.add(ctx.activeShape.current);
    }
    canvas.renderAll();
  });

  canvas.on('mouse:up', o => {
    if (ctx.isSpaceDownRef.current) {
      ctx.isDraggingRef.current = false;
      canvas.defaultCursor = 'grab';
      return;
    }

    const { mode: m, activeLayerId: al } = ctx.stateRef.current;
    const isSelect = m === 'select';
    canvas.selection = isSelect;

    if (m === 'crop' && ctx.isCroppingRef.current) {
      ctx.isCroppingRef.current = false;
      const rect = ctx.cropRectRef.current;
      if (!rect || (rect.width ?? 0) < 5 || (rect.height ?? 0) < 5) {
        if (rect) canvas.remove(rect);
        ctx.cropRectRef.current = null;
        ctx.onCropReadyChange(false);
        canvas.requestRenderAll();
      } else {
        ctx.onCropReadyChange(true);
      }
      return;
    }

    if (m === 'spray') {
      canvas.clearContext(canvas.contextTop);
      const pathData = buildSprayPathData(ctx.sprayDotsRef.current);
      ctx.sprayDotsRef.current = [];
      ctx.isSprayingRef.current = false;
      if (pathData) {
        const { color: c, opacityPct: op } = ctx.stateRef.current;
        const sprayPath = new fabric.Path(pathData, {
          fill: c,
          opacity: op / 100,
          stroke: null,
          strokeWidth: 0,
          selectable: isSelect,
          evented: isSelect,
        });
        setLayerId(sprayPath, al);
        ctx.suppressHistoryRef.current = true;
        try {
          canvas.add(sprayPath);
          reorderCanvasObjectsByLayers(canvas, ctx.layersRef.current);
          applyLayerVisibility(canvas, ctx.layersRef.current, ctx.bgColorRef.current);
        } finally {
          ctx.suppressHistoryRef.current = false;
        }
        canvas.requestRenderAll();
        ctx.saveHistory();
      }
      return;
    }

    if (m === 'blur' && ctx.isDrawingShape.current && ctx.activeShape.current) {
      const placeholder = ctx.activeShape.current;
      const left = Math.round(placeholder.left ?? 0);
      const top = Math.round(placeholder.top ?? 0);
      const width = Math.round(placeholder.width ?? 0);
      const height = Math.round(placeholder.height ?? 0);
      canvas.remove(placeholder);
      ctx.isDrawingShape.current = false;
      ctx.activeShape.current = null;

      if (width < 4 || height < 4) {
        canvas.requestRenderAll();
        return;
      }

      canvas.renderAll();
      const el = canvas.getElement();
      const zoom = canvas.getZoom() || 1;
      const retina = canvas.getRetinaScaling() || 1;
      const factor = zoom * retina;
      const srcRect = {
        x: Math.max(0, Math.round(left * factor)),
        y: Math.max(0, Math.round(top * factor)),
        w: Math.max(1, Math.round(width * factor)),
        h: Math.max(1, Math.round(height * factor)),
      };
      const blockSize = Math.max(6, Math.round(ctx.stateRef.current.strokeW * 1.8));
      const dataUrl = createMosaicDataUrl(el, srcRect, width, height, blockSize);
      if (dataUrl) {
        fabric.FabricImage.fromURL(dataUrl).then(img => {
          img.set({
            left,
            top,
            originX: 'left',
            originY: 'top',
            selectable: isSelect,
            evented: isSelect,
          });
          setLayerId(img, al);
          ctx.suppressHistoryRef.current = true;
          try {
            canvas.add(img);
            reorderCanvasObjectsByLayers(canvas, ctx.layersRef.current);
            applyLayerVisibility(canvas, ctx.layersRef.current, ctx.bgColorRef.current);
            syncObjectInteractivity(canvas, ctx.stateRef.current.mode, ctx.layersRef.current);
          } finally {
            ctx.suppressHistoryRef.current = false;
          }
          canvas.requestRenderAll();
          ctx.saveHistory();
        }).catch(err => console.error('Mosaic blur failed:', err));
      } else {
        canvas.requestRenderAll();
      }
      return;
    }

    if (!ctx.isDrawingShape.current || !ctx.activeShape.current) return;

    const placeholder = ctx.activeShape.current;
    const pointer = o.scenePoint || { x: ctx.startPos.current.x, y: ctx.startPos.current.y };
    const shiftKey = Boolean((o.e as MouseEvent).shiftKey);
    const constrained = constrainShapePoint(m, ctx.startPos.current.x, ctx.startPos.current.y, pointer.x, pointer.y, shiftKey);
    const pw = Math.abs(ctx.startPos.current.x - constrained.x);
    const ph = Math.abs(ctx.startPos.current.y - constrained.y);

    if (m !== 'line' && m !== 'arrow' && (pw < 5 || ph < 5)) {
      canvas.remove(placeholder);
      ctx.isDrawingShape.current = false;
      ctx.activeShape.current = null;
      return;
    }

    const targetOpacity = ctx.stateRef.current.opacityPct / 100;
    placeholder.set({ selectable: isSelect, evented: isSelect, opacity: targetOpacity });
    reorderCanvasObjectsByLayers(canvas, ctx.layersRef.current);
    applyLayerVisibility(canvas, ctx.layersRef.current, ctx.bgColorRef.current);
    syncObjectInteractivity(canvas, ctx.stateRef.current.mode, ctx.layersRef.current);
    canvas.requestRenderAll();

    ctx.isDrawingShape.current = false;
    ctx.activeShape.current = null;
    ctx.saveHistory();
  });
}
