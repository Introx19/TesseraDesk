import * as fabric from 'fabric';
import { VectorEraserBrush } from './imageEditorEraser';

fabric.FabricObject.customProperties = ['layerId'];

export interface HistoryEntry {
  json: string;
  w: number;
  h: number;
  layers: Layer[];
  activeLayerId: string;
  bgColor: string;
}

export type DrawMode =
  | 'select' | 'draw' | 'marker' | 'spray' | 'chalk' | 'eraser'
  | 'rect' | 'roundrect' | 'circle' | 'triangle' | 'diamond' | 'pentagon' | 'star'
  | 'line' | 'arrow'
  | 'text' | 'step' | 'pipette' | 'fill' | 'blur' | 'crop';

export type ExportFormat = 'png' | 'jpeg' | 'webp';

export interface Layer {
  id: string;
  name: string;
  visible: boolean;
  locked?: boolean;
}

export interface CanvasSize {
  w: number;
  h: number;
}

export type LayeredFabricObject = fabric.FabricObject & {
  layerId?: string;
  isCropOverlay?: boolean;
};

export interface TextEditorState {
  textFont: string;
  textSize: number;
  textBold: boolean;
  textItalic: boolean;
  textUnderline: boolean;
}

export interface EditorStateSnapshot {
  mode: DrawMode;
  color: string;
  strokeW: number;
  opacityPct: number;
  fillShapes: boolean;
  stepCnt: number;
  activeLayerId: string;
}

export interface ResizeState {
  active: boolean;
  type: string;
  startX: number;
  startY: number;
  startW: number;
  startH: number;
  objs: { obj: fabric.Object; left: number; top: number }[];
}

export const PALETTE: string[] = [
  '#000000', '#1c1c1c', '#383838', '#555555', '#717171', '#8e8e8e', '#aaaaaa', '#c6c6c6', '#e2e2e2', '#ffffff',
  '#3d0000', '#7a0000', '#b80000', '#e53935', '#ef5350', '#ef9a9a', '#ffcdd2', '#ff8a80', '#ff5252', '#dd2c00',
  '#3e2100', '#7c4300', '#bf6900', '#f57c00', '#ff9800', '#ffb74d', '#ffe0b2', '#ff6d00', '#ff9100', '#ffab40',
  '#3d3800', '#7a7100', '#b8aa00', '#fdd835', '#ffee58', '#fff176', '#fff9c4', '#f9a825', '#f57f17', '#ffca28',
  '#003d00', '#007a00', '#00b800', '#43a047', '#66bb6a', '#a5d6a7', '#c8e6c9', '#00c853', '#2e7d32', '#1b5e20',
  '#003d3d', '#007a7a', '#00b8b8', '#00838f', '#26c6da', '#80deea', '#b2ebf2', '#00e5ff', '#006064', '#00b8d4',
  '#00003d', '#00007a', '#0000b8', '#1565c0', '#42a5f5', '#90caf9', '#bbdefb', '#2962ff', '#0091ea', '#448aff',
  '#3d003d', '#7a007a', '#b800b8', '#7b1fa2', '#ab47bc', '#ce93d8', '#e1bee7', '#aa00ff', '#6200ea', '#d500f9',
];

export const FONTS = [
  { label: 'Inter', value: 'Inter, sans-serif' },
  { label: 'Arial', value: 'Arial, sans-serif' },
  { label: 'Georgia', value: 'Georgia, serif' },
  { label: 'Courier', value: 'Courier New, monospace' },
  { label: 'Impact', value: 'Impact, sans-serif' },
];

export const PAPER_W = 1642;
export const PAPER_H = 855;
export const SIDEBAR_W = 194;

export function getLayerId(obj: fabric.FabricObject | null | undefined): string | undefined {
  return obj ? (obj as LayeredFabricObject).layerId : undefined;
}

export function setLayerId(obj: fabric.FabricObject, layerId: string): void {
  (obj as LayeredFabricObject).layerId = layerId;
}

export function starPoints(outerR: number, innerR: number): { x: number; y: number }[] {
  return Array.from({ length: 10 }, (_, i) => {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    return { x: outerR + r * Math.cos(a), y: outerR + r * Math.sin(a) };
  });
}

export function polygonPoints(sides: number, rx: number, ry: number): { x: number; y: number }[] {
  return Array.from({ length: sides }, (_, i) => {
    const a = (i * 2 * Math.PI) / sides - Math.PI / 2;
    return { x: rx + rx * Math.cos(a), y: ry + ry * Math.sin(a) };
  });
}

export function clampNumber(val: number, min: number, max: number, fallback: number): number {
  return Number.isFinite(val) ? Math.min(max, Math.max(min, val)) : fallback;
}

export function createShape(
  m: string,
  sx: number,
  sy: number,
  px: number,
  py: number,
  c: string,
  sw: number,
  isSelect: boolean,
  fillShapes = false,
  opacity = 1
): fabric.FabricObject | null {
  const pl = Math.min(sx, px);
  const pt = Math.min(sy, py);
  const pw = Math.abs(sx - px);
  const ph = Math.abs(sy - py);
  const strokeProps = {
    stroke: c,
    strokeWidth: sw,
    fill: fillShapes ? c : 'transparent',
    opacity,
    originX: 'left' as const,
    originY: 'top' as const,
    selectable: isSelect,
    evented: isSelect,
  };

  switch (m) {
    case 'rect':
      return new fabric.Rect({ left: pl, top: pt, width: pw, height: ph, ...strokeProps });
    case 'roundrect':
      return new fabric.Rect({ left: pl, top: pt, width: pw, height: ph, ...strokeProps, rx: 14, ry: 14 });
    case 'circle':
      return new fabric.Ellipse({ left: pl, top: pt, rx: pw / 2, ry: ph / 2, ...strokeProps });
    case 'triangle':
      return new fabric.Triangle({ left: pl, top: pt, width: pw, height: ph, ...strokeProps });
    case 'diamond': {
      const pts = [{ x: pw / 2, y: 0 }, { x: pw, y: ph / 2 }, { x: pw / 2, y: ph }, { x: 0, y: ph / 2 }];
      return new fabric.Polygon(pts, { left: pl, top: pt, ...strokeProps });
    }
    case 'pentagon': {
      const pts = polygonPoints(5, pw / 2, ph / 2);
      return new fabric.Polygon(pts, { left: pl, top: pt, ...strokeProps });
    }
    case 'star': {
      const outerR = Math.min(pw, ph) / 2;
      const pts = starPoints(outerR, outerR * 0.4);
      return new fabric.Polygon(pts, { left: pl, top: pt, ...strokeProps });
    }
    case 'line':
      return new fabric.Line([sx, sy, px, py], strokeProps);
    case 'arrow': {
      const angle = Math.atan2(py - sy, px - sx);
      const hl = Math.max(sw * 5, 12);
      const head = new fabric.Triangle({
        width: hl,
        height: hl,
        fill: c,
        left: px,
        top: py,
        originX: 'center',
        originY: 'center',
        selectable: false,
        evented: false,
        angle: (angle * 180) / Math.PI + 90,
      });
      const line2 = new fabric.Line([sx, sy, px, py], { stroke: c, strokeWidth: sw, selectable: false, evented: false });
      return new fabric.Group([line2, head], { opacity, selectable: isSelect, evented: isSelect });
    }
    default:
      return null;
  }
}

export function createFreeDrawingBrush(
  canvas: fabric.Canvas,
  mode: DrawMode,
  color: string,
  strokeW: number,
  opacityPct: number,
  options?: {
    getActiveLayerId?: () => string;
    onErased?: () => void;
    isLayerLocked?: (layerId: string) => boolean;
  }
): fabric.PencilBrush {
  if (mode === 'eraser') {
    const eraser = new VectorEraserBrush(
      canvas,
      options?.getActiveLayerId ?? (() => 'layer-1'),
      options?.onErased ?? (() => {}),
      options?.isLayerLocked
    );
    eraser.width = strokeW * 3;
    return eraser;
  }

  const brush = new fabric.PencilBrush(canvas);
  const alphaHex = Math.round((opacityPct / 100) * 255).toString(16).padStart(2, '0');
  const colorWithAlpha = /^#[0-9a-f]{6}$/i.test(color) && opacityPct < 100 ? color + alphaHex : color;
  switch (mode) {
    case 'marker':
      brush.color = /^#[0-9a-f]{6}$/i.test(color) ? color + '88' : color;
      brush.width = strokeW * 3;
      break;
    case 'chalk': {
      brush.color = colorWithAlpha;
      brush.width = strokeW;
      const shadowColor = /^#[0-9a-f]{6}$/i.test(color) ? color + '55' : 'rgba(0,0,0,0.25)';
      brush.shadow = new fabric.Shadow({ color: shadowColor, blur: strokeW * 3, offsetX: 1, offsetY: 1 });
      break;
    }
    default:
      brush.color = colorWithAlpha;
      brush.width = strokeW;
  }
  return brush;
}

export function exportCanvasDataUrl(
  canvas: fabric.Canvas,
  naturalSize: CanvasSize,
  cropOverlay: fabric.Rect | null,
  fmt: ExportFormat = 'png'
): string {
  const prevVisible = cropOverlay?.visible;
  const currentZ = canvas.getZoom();
  const currentW = canvas.getWidth();
  const currentH = canvas.getHeight();

  try {
    if (cropOverlay) cropOverlay.visible = false;
    canvas.setZoom(1);
    canvas.setDimensions({ width: naturalSize.w, height: naturalSize.h });
    return canvas.toDataURL({ format: fmt, multiplier: 1, quality: 0.92 });
  } finally {
    canvas.setZoom(currentZ);
    canvas.setDimensions({ width: currentW, height: currentH });
    if (cropOverlay) cropOverlay.visible = prevVisible ?? true;
  }
}
