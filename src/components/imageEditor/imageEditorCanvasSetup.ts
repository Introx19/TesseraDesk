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
  type LayeredFabricObject,
  type ResizeState,
  type TextEditorState,
} from './imageEditorTypes';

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
  sprayDotsRef: MutableRefObject<fabric.Circle[]>;
  cropRectRef: MutableRefObject<fabric.Rect | null>;
  isCroppingRef: MutableRefObject<boolean>;
  isSpaceDownRef: MutableRefObject<boolean>;
  isDraggingRef: MutableRefObject<boolean>;
  lastPosRef: MutableRefObject<{ x: number; y: number }>;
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
    setLayerId(img, ctx.stateRef.current.activeLayerId);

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
    canvas.add(img);
    canvas.setActiveObject(img);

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

  canvas.on('object:modified', e => { if (!isCropOverlay(e.target)) ctx.saveHistory(); });
  canvas.on('object:removed', e => {
    if (!ctx.isDrawingShape.current && !ctx.isSprayingRef.current && !isCropOverlay(e.target)) {
      ctx.saveHistory();
    }
  });
  canvas.on('object:added', e => {
    if (!ctx.isDrawingShape.current && !ctx.isSprayingRef.current && !isCropOverlay(e.target)) {
      ctx.saveHistory();
    }
  });
  canvas.on('path:created', e => {
    if (e.path) setLayerId(e.path, ctx.stateRef.current.activeLayerId);
  });

  canvas.on('object:moving', e => {
    const obj = e.target;
    if (!obj) return;
    const { w: W, h: H } = ctx.naturalSizeRef.current;
    const width = obj.getScaledWidth();
    const height = obj.getScaledHeight();
    let l = obj.left ?? 0;
    let topPos = obj.top ?? 0;
    if (width <= W) {
      if (l < 0) l = 0;
      if (l + width > W) l = W - width;
    }
    if (height <= H) {
      if (topPos < 0) topPos = 0;
      if (topPos + height > H) topPos = H - height;
    }
    obj.set({ left: l, top: topPos });
    obj.setCoords();
  });

  canvas.on('mouse:over', e => {
    const obj = e.target;
    if (!obj || getLayerId(obj) === 'bg' || ctx.stateRef.current.mode !== 'select') return;
    obj.set('shadow', new fabric.Shadow({ color: 'rgba(59,130,246,0.5)', blur: 16, offsetX: 0, offsetY: 0 }));
    canvas.renderAll();
  });
  canvas.on('mouse:out', e => {
    const obj = e.target;
    if (!obj || getLayerId(obj) === 'bg' || ctx.stateRef.current.mode !== 'select') return;
    obj.set('shadow', undefined);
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
    let z = canvas.getZoom() * (0.999 ** opt.e.deltaY);
    z = Math.max(0.05, Math.min(20, z));
    const { w: nW, h: nH } = ctx.naturalSizeRef.current;
    canvas.setZoom(z);
    canvas.setDimensions({ width: Math.round(nW * z), height: Math.round(nH * z) });
    ctx.onZoomChange(z);
  });

  canvas.on('mouse:down', o => {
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
      const mult = nW / (canvas.width || nW);
      const exportUrl = canvas.toDataURL({ format: 'png', multiplier: mult });
      const img = new Image();
      img.src = exportUrl;
      img.onload = () => {
        const tmp = document.createElement('canvas');
        tmp.width = nW;
        tmp.height = nH;
        const tc = tmp.getContext('2d');
        if (!tc) return;
        tc.drawImage(img, 0, 0);
        const px = Math.floor(pointer.x);
        const py = Math.floor(pointer.y);
        const d = tc.getImageData(px, py, 1, 1).data;
        ctx.onColorChange('#' + [d[0], d[1], d[2]].map(v => v.toString(16).padStart(2, '0')).join(''));
        ctx.onModeChange('draw');
      };
      return;
    }

    if (m === 'fill') {
      const target = o.target;
      if (target && target.type !== 'image' && target.type !== 'group') {
        target.set('fill', c);
      } else {
        canvas.backgroundColor = c;
      }
      canvas.renderAll();
      ctx.saveHistory();
      ctx.onModeChange('select');
      return;
    }

    if (m === 'text') {
      const ts = ctx.textStateRef.current;
      const text = new fabric.IText(t(ctx.languageRef.current as Lang, 'ieDefaultText'), {
        left: pointer.x,
        top: pointer.y,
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
      canvas.add(text);
      canvas.setActiveObject(text);
      text.enterEditing();
      text.selectAll();
      ctx.onModeChange('select');
      return;
    }

    if (m === 'step') {
      const circ = new fabric.Circle({ radius: 20, fill: c, originX: 'center', originY: 'center' });
      const lbl = new fabric.Text(sc.toString(), {
        fontSize: 22, fill: 'white', originX: 'center', originY: 'center',
        fontWeight: 'bold', fontFamily: 'Inter,sans-serif',
      });
      const grp = new fabric.Group([circ, lbl], {
        left: pointer.x - 20, top: pointer.y - 20, selectable: false, evented: false,
      });
      setLayerId(grp, al);
      canvas.add(grp);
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

    if (m === 'spray') {
      canvas.selection = false;
      ctx.isSprayingRef.current = true;
      ctx.sprayDotsRef.current = [];
      return;
    }

    if (['rect', 'roundrect', 'circle', 'triangle', 'diamond', 'pentagon', 'star', 'line', 'arrow'].includes(m)) {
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
      for (let i = 0; i < 10; i++) {
        const spread = sw * 6;
        const dx = (Math.random() - 0.5) * spread;
        const dy = (Math.random() - 0.5) * spread;
        const ex = pointer.x + dx;
        const ey = pointer.y + dy;
        if (ex < 0 || ex > nW || ey < 0 || ey > nH) continue;
        const dot = new fabric.Circle({
          left: ex, top: ey, radius: Math.random() * 1.5 + 0.5,
          fill: c, opacity: op / 100, selectable: false, evented: false,
        });
        setLayerId(dot, al);
        canvas.add(dot);
        ctx.sprayDotsRef.current.push(dot);
      }
      canvas.renderAll();
      return;
    }

    if (m === 'crop' && ctx.isCroppingRef.current && ctx.cropRectRef.current) {
      const pointer = o.scenePoint;
      if (!pointer) return;
      const px = clampNumber(pointer.x, 0, nW, 0);
      const py = clampNumber(pointer.y, 0, nH, 0);
      const left = Math.min(ctx.startPos.current.x, px);
      const top = Math.min(ctx.startPos.current.y, py);
      const width = Math.abs(px - ctx.startPos.current.x);
      const height = Math.abs(py - ctx.startPos.current.y);
      ctx.cropRectRef.current.set({ left, top, width, height });
      ctx.cropRectRef.current.setCoords();
      canvas.requestRenderAll();
      return;
    }

    if (!ctx.isDrawingShape.current || !ctx.activeShape.current) return;
    const pointer = o.scenePoint;
    if (!pointer) return;
    const { x: sx, y: sy } = ctx.startPos.current;

    canvas.remove(ctx.activeShape.current);
    ctx.activeShape.current = createShape(m, sx, sy, pointer.x, pointer.y, c, sw, false, fs, op / 100);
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
      if (ctx.sprayDotsRef.current.length > 0) {
        const grp = new fabric.Group(ctx.sprayDotsRef.current, { selectable: isSelect, evented: isSelect });
        setLayerId(grp, al);
        ctx.sprayDotsRef.current.forEach(d => canvas.remove(d));
        ctx.isSprayingRef.current = false;
        canvas.add(grp);
        canvas.renderAll();
        ctx.sprayDotsRef.current = [];
      } else {
        ctx.isSprayingRef.current = false;
      }
      return;
    }

    if (!ctx.isDrawingShape.current || !ctx.activeShape.current) return;

    const placeholder = ctx.activeShape.current;
    const pointer = o.scenePoint || { x: ctx.startPos.current.x, y: ctx.startPos.current.y };
    const pw = Math.abs(ctx.startPos.current.x - pointer.x);
    const ph = Math.abs(ctx.startPos.current.y - pointer.y);

    if (m !== 'line' && m !== 'arrow' && (pw < 5 || ph < 5)) {
      canvas.remove(placeholder);
      ctx.isDrawingShape.current = false;
      ctx.activeShape.current = null;
      return;
    }

    const targetOpacity = ctx.stateRef.current.opacityPct / 100;
    placeholder.set({ selectable: isSelect, evented: isSelect, opacity: 0 });
    canvas.renderAll();
    const startTime = performance.now();
    const animate = (time: number) => {
      const progress = Math.min((time - startTime) / 250, 1);
      placeholder.set({ opacity: progress * targetOpacity });
      canvas.renderAll();
      if (progress < 1) requestAnimationFrame(animate);
      else ctx.saveHistory();
    };
    requestAnimationFrame(animate);

    ctx.isDrawingShape.current = false;
    ctx.activeShape.current = null;
    ctx.onModeChange('select');
  });
}
