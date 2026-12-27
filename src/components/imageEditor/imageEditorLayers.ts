import * as fabric from 'fabric';
import {
  getLayerId,
  type DrawMode,
  type Layer,
  type LayeredFabricObject,
} from './imageEditorTypes';

/**
 * Returns true if new objects/strokes may be drawn on the given layer
 * (must not be 'bg', must be visible, and must not be locked).
 */
export function isLayerEditable(layers: Layer[], layerId: string): boolean {
  if (!layerId || layerId === 'bg') return false;
  const layer = layers.find(l => l.id === layerId);
  if (!layer) return true;
  return layer.visible && !layer.locked;
}

/**
 * Moves selected objects one step forward or backward strictly within
 * their own layer, without crossing into 'bg', other layers, or crop overlays.
 */
export function moveObjectsWithinLayer(
  canvas: fabric.Canvas,
  objects: fabric.FabricObject[],
  direction: 'forward' | 'backward'
): boolean {
  if (objects.length === 0) return false;
  let moved = false;

  const targetSet = new Set(objects);
  const all = canvas.getObjects();
  const orderedTargets = direction === 'forward'
    ? all.filter(o => targetSet.has(o)).reverse()
    : all.filter(o => targetSet.has(o));

  for (const obj of orderedTargets) {
    if ((obj as LayeredFabricObject).isCropOverlay) continue;
    const lid = getLayerId(obj) ?? 'layer-1';
    if (lid === 'bg') continue;

    const current = canvas.getObjects();
    const idx = current.indexOf(obj);
    if (idx === -1) continue;

    const step = direction === 'forward' ? 1 : -1;
    let swapIdx = idx + step;
    while (swapIdx >= 0 && swapIdx < current.length) {
      const candidate = current[swapIdx];
      if ((candidate as LayeredFabricObject).isCropOverlay) break;
      const candLayer = getLayerId(candidate) ?? 'layer-1';
      if (candLayer !== lid) break;
      if (!targetSet.has(candidate)) {
        canvas.moveObjectTo(obj, swapIdx);
        moved = true;
        break;
      }
      swapIdx += step;
    }
  }

  return moved;
}

/**
 * Stably reorders Fabric canvas objects according to the layer stack order,
 * keeping 'bg' at the bottom and crop overlays at the very top.
 */
export function reorderCanvasObjectsByLayers(canvas: fabric.Canvas, layers: Layer[]): void {
  const layerOrder = new Map<string, number>();
  layers.forEach((layer, idx) => {
    layerOrder.set(layer.id, layer.id === 'bg' ? -1 : idx);
  });

  const indexed = canvas.getObjects().map((obj, idx) => ({ obj, idx }));
  const regular = indexed.filter(item => !(item.obj as LayeredFabricObject).isCropOverlay);
  const overlays = indexed.filter(item => Boolean((item.obj as LayeredFabricObject).isCropOverlay));

  regular.sort((a, b) => {
    const la = layerOrder.get(getLayerId(a.obj) ?? 'layer-1') ?? 0;
    const lb = layerOrder.get(getLayerId(b.obj) ?? 'layer-1') ?? 0;
    if (la !== lb) return la - lb;
    return a.idx - b.idx;
  });

  const finalOrder = [...regular, ...overlays];
  finalOrder.forEach((item, targetIdx) => {
    canvas.moveObjectTo(item.obj, targetIdx);
  });
}

/**
 * Applies layer visibility to all objects and toggles canvas backgroundColor
 * when the 'bg' layer is hidden or shown.
 */
export function applyLayerVisibility(
  canvas: fabric.Canvas,
  layers: Layer[],
  bgColor: string
): void {
  const bgLayer = layers.find(l => l.id === 'bg');
  canvas.backgroundColor = bgLayer && !bgLayer.visible ? 'transparent' : bgColor;

  const visMap = new Map(layers.map(l => [l.id, l.visible]));
  for (const obj of canvas.getObjects()) {
    if ((obj as LayeredFabricObject).isCropOverlay) continue;
    const lid = getLayerId(obj) ?? 'layer-1';
    obj.visible = visMap.get(lid) ?? true;
  }
}

/**
 * Syncs selectable/evented flags on all non-bg, non-overlay objects
 * for the active DrawMode (respecting locked layers).
 */
export function syncObjectInteractivity(
  canvas: fabric.Canvas,
  mode: DrawMode,
  layers?: Layer[]
): void {
  const isSelect = mode === 'select';
  const isFill = mode === 'fill';
  const lockedMap = new Map((layers ?? []).map(l => [l.id, Boolean(l.locked)]));

  for (const obj of canvas.getObjects()) {
    if ((obj as LayeredFabricObject).isCropOverlay) continue;
    const lid = getLayerId(obj) ?? 'layer-1';
    if (lid === 'bg' || lockedMap.get(lid)) {
      obj.selectable = false;
      obj.evented = false;
    } else {
      obj.selectable = isSelect;
      obj.evented = isSelect || isFill;
    }
  }
}

export interface SprayDot {
  x: number;
  y: number;
  r: number;
}

function fmt(n: number): string {
  return Number(n.toFixed(2)).toString();
}

/**
 * Builds a single SVG path string containing all spray dots as closed circles,
 * avoiding hundreds of separate Fabric objects per stroke.
 */
export function buildSprayPathData(dots: SprayDot[]): string {
  if (dots.length === 0) return '';
  const parts: string[] = [];
  for (const dot of dots) {
    if (!Number.isFinite(dot.r) || dot.r <= 0) continue;
    const r = fmt(dot.r);
    const xPlus = fmt(dot.x + dot.r);
    const xMinus = fmt(dot.x - dot.r);
    const y = fmt(dot.y);
    parts.push(`M ${xPlus} ${y} A ${r} ${r} 0 1 1 ${xMinus} ${y} A ${r} ${r} 0 1 1 ${xPlus} ${y} Z`);
  }
  return parts.join(' ');
}

/**
 * Keeps dragged objects reachable inside the canvas (at least 24px visible)
 * without prematurely locking center-origin Fabric 7 objects.
 */
export function clampObjectMovementToCanvas(
  obj: fabric.FabricObject,
  canvasW: number,
  canvasH: number
): void {
  obj.setCoords();
  const br = obj.getBoundingRect();
  const margin = Math.min(24, br.width * 0.5, br.height * 0.5);
  let dx = 0;
  let dy = 0;

  if (br.left + br.width < margin) dx = margin - (br.left + br.width);
  else if (br.left > canvasW - margin) dx = canvasW - margin - br.left;

  if (br.top + br.height < margin) dy = margin - (br.top + br.height);
  else if (br.top > canvasH - margin) dy = canvasH - margin - br.top;

  if (dx !== 0 || dy !== 0) {
    obj.set({
      left: (obj.left ?? 0) + dx,
      top: (obj.top ?? 0) + dy,
    });
    obj.setCoords();
  }
}

/**
 * Constrains dragged pointer coordinates when Shift is held:
 * - lines/arrows snap to 45-degree angles;
 * - box shapes, blur, and crop enforce equal width and height.
 */
export function constrainShapePoint(
  mode: DrawMode,
  sx: number,
  sy: number,
  px: number,
  py: number,
  shiftKey: boolean
): { x: number; y: number } {
  if (!shiftKey) return { x: px, y: py };

  const dx = px - sx;
  const dy = py - sy;

  if (mode === 'line' || mode === 'arrow') {
    const len = Math.hypot(dx, dy);
    if (len < 0.001) return { x: px, y: py };
    const snappedAngle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
    return {
      x: sx + len * Math.cos(snappedAngle),
      y: sy + len * Math.sin(snappedAngle),
    };
  }

  const side = Math.max(Math.abs(dx), Math.abs(dy));
  return {
    x: sx + (dx < 0 ? -side : side),
    y: sy + (dy < 0 ? -side : side),
  };
}

/**
 * Live-updates color and/or strokeWidth on selected Fabric objects (shapes, paths, arrows, steps, text).
 */
export function applyStyleToSelectedObjects(
  objects: fabric.FabricObject[],
  patch: { color?: string; strokeWidth?: number }
): boolean {
  let changed = false;

  for (const obj of objects) {
    if (obj.type === 'image') continue;

    if (obj.type === 'i-text' || obj.type === 'text') {
      if (patch.color !== undefined) {
        obj.set('fill', patch.color);
        changed = true;
      }
      continue;
    }

    if (obj instanceof fabric.Group) {
      let groupChanged = false;
      for (const child of obj.getObjects()) {
        const hasStroke = Boolean(child.stroke && child.stroke !== 'transparent');
        if (hasStroke) {
          if (patch.color !== undefined) {
            child.set('stroke', patch.color);
            groupChanged = true;
          }
          if (patch.strokeWidth !== undefined) {
            child.set('strokeWidth', patch.strokeWidth);
            groupChanged = true;
          }
        }
        if ((child.type === 'triangle' || child.type === 'circle') && child.fill && child.fill !== 'transparent') {
          if (patch.color !== undefined) {
            child.set('fill', patch.color);
            groupChanged = true;
          }
        }
      }
      if (groupChanged) {
        obj.dirty = true;
        changed = true;
      }
      continue;
    }

    const hasStroke = Boolean(obj.stroke && obj.stroke !== 'transparent');
    const hasFill = Boolean(obj.fill && obj.fill !== 'transparent');
    let objChanged = false;

    if (patch.color !== undefined) {
      if (hasStroke) {
        obj.set('stroke', patch.color);
        objChanged = true;
      }
      if (hasFill) {
        obj.set('fill', patch.color);
        objChanged = true;
      }
    }
    if (patch.strokeWidth !== undefined && hasStroke) {
      obj.set('strokeWidth', patch.strokeWidth);
      objChanged = true;
    }

    if (objChanged) {
      obj.dirty = true;
      changed = true;
    }
  }

  return changed;
}

/**
 * Generates a pixelated mosaic PNG data URL from a region of the source canvas.
 */
export function createMosaicDataUrl(
  sourceCanvas: HTMLCanvasElement,
  srcRect: { x: number; y: number; w: number; h: number },
  outW: number,
  outH: number,
  blockSize: number
): string {
  const safeOutW = Math.round(outW);
  const safeOutH = Math.round(outH);
  if (safeOutW < 1 || safeOutH < 1 || srcRect.w < 1 || srcRect.h < 1) return '';

  const safeBlock = Math.max(2, Math.round(blockSize));
  const tinyW = Math.max(1, Math.round(safeOutW / safeBlock));
  const tinyH = Math.max(1, Math.round(safeOutH / safeBlock));

  const tinyCanvas = document.createElement('canvas');
  tinyCanvas.width = tinyW;
  tinyCanvas.height = tinyH;
  const tinyCtx = tinyCanvas.getContext('2d');
  if (!tinyCtx) return '';

  tinyCtx.imageSmoothingEnabled = true;
  tinyCtx.drawImage(sourceCanvas, srcRect.x, srcRect.y, srcRect.w, srcRect.h, 0, 0, tinyW, tinyH);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = safeOutW;
  outCanvas.height = safeOutH;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) return '';

  outCtx.imageSmoothingEnabled = false;
  outCtx.drawImage(tinyCanvas, 0, 0, tinyW, tinyH, 0, 0, safeOutW, safeOutH);
  return outCanvas.toDataURL('image/png');
}
