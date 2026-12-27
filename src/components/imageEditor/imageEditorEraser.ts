import * as fabric from 'fabric';
import { getLayerId, type LayeredFabricObject } from './imageEditorTypes';

export interface StrokePoint {
  x: number;
  y: number;
}

/**
 * Downsamples dense pointer samples while preserving endpoints.
 */
export function simplifyStrokePoints(points: StrokePoint[], minDist: number): StrokePoint[] {
  if (points.length <= 2 || minDist <= 0) {
    return points.slice();
  }
  const minDistSq = minDist * minDist;
  const result: StrokePoint[] = [points[0]];
  let last = points[0];

  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    const dx = p.x - last.x;
    const dy = p.y - last.y;
    if (dx * dx + dy * dy >= minDistSq) {
      result.push(p);
      last = p;
    }
  }

  result.push(points[points.length - 1]);
  return result;
}

function fmt(n: number): string {
  return Number(n.toFixed(2)).toString();
}

/**
 * Builds a single closed, filled SVG path representing a round-capped stroke
 * using consistent clockwise screen winding (Y-down) for nonzero fillRule.
 */
export function buildEraserStrokePathData(points: StrokePoint[], radius: number): string {
  if (points.length === 0 || !Number.isFinite(radius) || radius <= 0) {
    return '';
  }

  const simplified = simplifyStrokePoints(points, Math.max(1.5, radius * 0.25));
  const parts: string[] = [];
  const r = fmt(radius);

  for (const pt of simplified) {
    const xPlus = fmt(pt.x + radius);
    const xMinus = fmt(pt.x - radius);
    const y = fmt(pt.y);
    parts.push(`M ${xPlus} ${y} A ${r} ${r} 0 1 1 ${xMinus} ${y} A ${r} ${r} 0 1 1 ${xPlus} ${y} Z`);
  }

  for (let i = 0; i < simplified.length - 1; i++) {
    const a = simplified[i];
    const b = simplified[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len <= 0.001) continue;

    const ux = dx / len;
    const uy = dy / len;
    const nx = -uy;
    const ny = ux;

    const ax1 = fmt(a.x - radius * nx);
    const ay1 = fmt(a.y - radius * ny);
    const bx1 = fmt(b.x - radius * nx);
    const by1 = fmt(b.y - radius * ny);
    const bx2 = fmt(b.x + radius * nx);
    const by2 = fmt(b.y + radius * ny);
    const ax2 = fmt(a.x + radius * nx);
    const ay2 = fmt(a.y + radius * ny);

    parts.push(`M ${ax1} ${ay1} L ${bx1} ${by1} L ${bx2} ${by2} L ${ax2} ${ay2} Z`);
  }

  return parts.join(' ');
}

function rectsIntersect(
  a: { left: number; top: number; width: number; height: number },
  b: { left: number; top: number; width: number; height: number }
): boolean {
  return !(
    a.left + a.width < b.left ||
    b.left + b.width < a.left ||
    a.top + a.height < b.top ||
    b.top + b.height < a.top
  );
}

/**
 * Applies an eraser stroke non-destructively to all intersecting visible objects
 * on the active layer using an inverted Fabric clipPath Group.
 */
export function applyEraserStrokeToCanvas(
  canvas: fabric.Canvas,
  points: StrokePoint[],
  width: number,
  activeLayerId: string,
  isLayerLocked?: (layerId: string) => boolean
): number {
  const pathData = buildEraserStrokePathData(points, Math.max(1, width / 2));
  if (!pathData) return 0;

  const eraserPath = new fabric.Path(pathData, {
    fill: '#000000',
    stroke: null,
    strokeWidth: 0,
    fillRule: 'nonzero',
  });
  const eraserBounds = eraserPath.getBoundingRect();
  const eraserMatrix = eraserPath.calcTransformMatrix();

  let erasedCount = 0;

  for (const obj of canvas.getObjects()) {
    if (!obj.visible || (obj as LayeredFabricObject).isCropOverlay) continue;
    const objLayer = getLayerId(obj) ?? 'layer-1';
    if (objLayer !== activeLayerId || isLayerLocked?.(objLayer)) continue;

    if (!rectsIntersect(obj.getBoundingRect(), eraserBounds)) continue;

    const rel = fabric.util.multiplyTransformMatrices(
      fabric.util.invertTransform(obj.calcTransformMatrix()),
      eraserMatrix
    );
    const dec = fabric.util.qrDecompose(rel);

    const localMask = new fabric.Path(eraserPath.path, {
      originX: 'center',
      originY: 'center',
      left: dec.translateX,
      top: dec.translateY,
      scaleX: dec.scaleX,
      scaleY: dec.scaleY,
      angle: dec.angle,
      skewX: dec.skewX,
      skewY: dec.skewY,
      fill: '#000000',
      stroke: null,
      strokeWidth: 0,
      fillRule: 'nonzero',
      selectable: false,
      evented: false,
    });

    if (obj.clipPath instanceof fabric.Group && obj.clipPath.inverted) {
      obj.clipPath.add(localMask);
      obj.clipPath.dirty = true;
    } else if (obj.clipPath) {
      obj.clipPath = new fabric.Group([obj.clipPath as fabric.FabricObject, localMask], { inverted: true });
    } else {
      obj.clipPath = new fabric.Group([localMask], { inverted: true });
    }

    obj.dirty = true;
    erasedCount += 1;
  }

  if (erasedCount > 0) {
    canvas.requestRenderAll();
  }

  return erasedCount;
}

/**
 * Custom Fabric brush that previews the eraser path on contextTop and
 * commits an inverted clipPath mask instead of adding white objects.
 */
export class VectorEraserBrush extends fabric.PencilBrush {
  private getActiveLayerId: () => string;
  private onErased: () => void;
  private isLayerLocked?: (layerId: string) => boolean;

  constructor(
    canvas: fabric.Canvas,
    getActiveLayerId: () => string,
    onErased: () => void,
    isLayerLocked?: (layerId: string) => boolean
  ) {
    super(canvas);
    this.getActiveLayerId = getActiveLayerId;
    this.onErased = onErased;
    this.isLayerLocked = isLayerLocked;
    this.color = 'rgba(239, 68, 68, 0.35)';
  }

  override _finalizeAndAddPath(): void {
    this.canvas.contextTop.closePath();
    const pts = this._points.map(p => ({ x: p.x, y: p.y }));
    this.canvas.clearContext(this.canvas.contextTop);

    const modified = applyEraserStrokeToCanvas(
      this.canvas,
      pts,
      this.width,
      this.getActiveLayerId(),
      this.isLayerLocked
    );
    if (modified > 0) {
      this.onErased();
    } else {
      this.canvas.requestRenderAll();
    }
  }
}
