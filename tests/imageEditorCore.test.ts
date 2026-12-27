// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import * as fabric from 'fabric';
import {
  applyLayerVisibility,
  applyStyleToSelectedObjects,
  buildSprayPathData,
  clampObjectMovementToCanvas,
  constrainShapePoint,
  createMosaicDataUrl,
  isLayerEditable,
  moveObjectsWithinLayer,
  reorderCanvasObjectsByLayers,
  syncObjectInteractivity,
} from '../src/components/imageEditor/imageEditorLayers';
import {
  createFreeDrawingBrush,
  createShape,
  setLayerId,
  type Layer,
  type LayeredFabricObject,
} from '../src/components/imageEditor/imageEditorTypes';
import { VectorEraserBrush } from '../src/components/imageEditor/imageEditorEraser';

function createTestCanvas(): fabric.Canvas {
  const el = document.createElement('canvas');
  el.width = 800;
  el.height = 600;
  return new fabric.Canvas(el, { width: 800, height: 600 });
}

describe('imageEditorCore', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reorderCanvasObjectsByLayers keeps lower layers beneath upper layers and crop overlay on top', () => {
    const canvas = createTestCanvas();
    const layers: Layer[] = [
      { id: 'bg', name: 'Background', visible: true },
      { id: 'layer-1', name: 'Layer 1', visible: true },
      { id: 'layer-2', name: 'Layer 2', visible: true },
    ];

    const topObj = new fabric.Rect({ left: 10, top: 10, width: 50, height: 50 });
    setLayerId(topObj, 'layer-2');

    const cropOverlay = new fabric.Rect({ left: 0, top: 0, width: 100, height: 100 });
    (cropOverlay as LayeredFabricObject).isCropOverlay = true;

    const lowerObj = new fabric.Rect({ left: 20, top: 20, width: 50, height: 50 });
    setLayerId(lowerObj, 'layer-1');

    const bgObj = new fabric.Rect({ left: 0, top: 0, width: 800, height: 600 });
    setLayerId(bgObj, 'bg');

    canvas.add(topObj, cropOverlay, lowerObj, bgObj);
    reorderCanvasObjectsByLayers(canvas, layers);

    expect(canvas.getObjects()).toEqual([bgObj, lowerObj, topObj, cropOverlay]);
    canvas.dispose();
  });

  it('applyLayerVisibility toggles backgroundColor on bg visibility and hides only target layer objects', () => {
    const canvas = createTestCanvas();
    const obj1 = new fabric.Rect({ left: 10, top: 10, width: 40, height: 40 });
    setLayerId(obj1, 'layer-1');
    const obj2 = new fabric.Rect({ left: 60, top: 60, width: 40, height: 40 });
    setLayerId(obj2, 'layer-2');
    const cropOverlay = new fabric.Rect({ left: 0, top: 0, width: 50, height: 50 });
    (cropOverlay as LayeredFabricObject).isCropOverlay = true;

    canvas.add(obj1, obj2, cropOverlay);

    applyLayerVisibility(
      canvas,
      [
        { id: 'bg', name: 'Background', visible: false },
        { id: 'layer-1', name: 'Layer 1', visible: false },
        { id: 'layer-2', name: 'Layer 2', visible: true },
      ],
      '#123456'
    );

    expect(canvas.backgroundColor).toBe('transparent');
    expect(obj1.visible).toBe(false);
    expect(obj2.visible).toBe(true);
    expect(cropOverlay.visible).toBe(true);

    applyLayerVisibility(
      canvas,
      [
        { id: 'bg', name: 'Background', visible: true },
        { id: 'layer-1', name: 'Layer 1', visible: true },
        { id: 'layer-2', name: 'Layer 2', visible: true },
      ],
      '#123456'
    );

    expect(canvas.backgroundColor).toBe('#123456');
    expect(obj1.visible).toBe(true);
    canvas.dispose();
  });

  it('syncObjectInteractivity updates selectable and evented per DrawMode while keeping bg locked', () => {
    const canvas = createTestCanvas();
    const bgObj = new fabric.Rect({ left: 0, top: 0, width: 100, height: 100 });
    setLayerId(bgObj, 'bg');
    const shapeObj = new fabric.Rect({ left: 10, top: 10, width: 50, height: 50 });
    setLayerId(shapeObj, 'layer-1');
    canvas.add(bgObj, shapeObj);

    syncObjectInteractivity(canvas, 'select');
    expect(bgObj.selectable).toBe(false);
    expect(bgObj.evented).toBe(false);
    expect(shapeObj.selectable).toBe(true);
    expect(shapeObj.evented).toBe(true);

    syncObjectInteractivity(canvas, 'draw');
    expect(shapeObj.selectable).toBe(false);
    expect(shapeObj.evented).toBe(false);

    syncObjectInteractivity(canvas, 'fill');
    expect(shapeObj.selectable).toBe(false);
    expect(shapeObj.evented).toBe(true);

    canvas.dispose();
  });

  it('buildSprayPathData builds a single valid fabric.Path from dot samples', () => {
    expect(buildSprayPathData([])).toBe('');

    const d = buildSprayPathData([
      { x: 10, y: 20, r: 1.5 },
      { x: 30, y: 40, r: 2 },
    ]);
    expect(d).toContain('M 11.5 20 A 1.5 1.5 0 1 1 8.5 20');
    const path = new fabric.Path(d, { fill: '#ff0000', stroke: null, strokeWidth: 0 });
    expect(path.path.length).toBeGreaterThan(0);
  });

  it('createFreeDrawingBrush configures draw, marker, chalk (hex & rgb), and VectorEraserBrush', () => {
    const canvas = createTestCanvas();

    const drawBrush = createFreeDrawingBrush(canvas, 'draw', '#ff0000', 5, 50);
    expect(drawBrush).toBeInstanceOf(fabric.PencilBrush);
    expect(drawBrush.width).toBe(5);
    expect(drawBrush.color).toBe('#ff000080');

    const markerBrush = createFreeDrawingBrush(canvas, 'marker', '#00ff00', 4, 100);
    expect(markerBrush.width).toBe(12);
    expect(markerBrush.color).toBe('#00ff0088');

    const chalkHex = createFreeDrawingBrush(canvas, 'chalk', '#0000ff', 6, 100);
    expect(chalkHex.shadow?.color).toBe('#0000ff55');

    const chalkRgb = createFreeDrawingBrush(canvas, 'chalk', 'rgb(10,20,30)', 6, 100);
    expect(chalkRgb.shadow?.color).toBe('rgba(0,0,0,0.25)');

    const eraserBrush = createFreeDrawingBrush(canvas, 'eraser', '#ffffff', 7, 100);
    expect(eraserBrush).toBeInstanceOf(VectorEraserBrush);
    expect(eraserBrush.width).toBe(21);

    canvas.dispose();
  });

  it('clampObjectMovementToCanvas allows dragging near edges without premature cutoff and keeps 24px reachable', () => {
    const canvas = createTestCanvas();
    const rect = new fabric.Rect({
      left: 300,
      top: 550,
      width: 200,
      height: 200,
      originX: 'center',
      originY: 'center',
    });
    canvas.add(rect);

    // Center-origin rect at top=550 has bounding box top=450..650 on 800x600 canvas (still 150px inside)
    clampObjectMovementToCanvas(rect, 800, 600);
    expect(rect.top).toBe(550);

    // Dragged completely past bottom edge (top=900 -> br.top=800 > 600 - 24 = 576)
    rect.set({ top: 900 });
    clampObjectMovementToCanvas(rect, 800, 600);
    const br = rect.getBoundingRect();
    expect(br.top).toBeCloseTo(576, 0);

    canvas.dispose();
  });

  it('createShape uses top-left origin so rect and roundrect align to dragged bounds', () => {
    const rect = createShape('rect', 100, 100, 220, 180, '#ff0000', 4, true);
    expect(rect).not.toBeNull();
    expect(rect!.originX).toBe('left');
    expect(rect!.originY).toBe('top');
    expect(rect!.left).toBe(100);
    expect(rect!.top).toBe(100);

    const roundrect = createShape('roundrect', 50, 60, 150, 140, '#00ff00', 2, true);
    expect(roundrect).not.toBeNull();
    expect(roundrect!.originX).toBe('left');
    expect(roundrect!.originY).toBe('top');
    expect(roundrect!.left).toBe(50);
    expect(roundrect!.top).toBe(60);
  });

  it('syncObjectInteractivity locks objects on locked layers even in select mode', () => {
    const canvas = createTestCanvas();
    const lockedObj = new fabric.Rect({ left: 10, top: 10, width: 40, height: 40 });
    setLayerId(lockedObj, 'layer-1');
    const freeObj = new fabric.Rect({ left: 60, top: 60, width: 40, height: 40 });
    setLayerId(freeObj, 'layer-2');
    canvas.add(lockedObj, freeObj);

    syncObjectInteractivity(canvas, 'select', [
      { id: 'bg', name: 'Background', visible: true },
      { id: 'layer-1', name: 'Layer 1', visible: true, locked: true },
      { id: 'layer-2', name: 'Layer 2', visible: true, locked: false },
    ]);

    expect(lockedObj.selectable).toBe(false);
    expect(lockedObj.evented).toBe(false);
    expect(freeObj.selectable).toBe(true);
    expect(freeObj.evented).toBe(true);
    canvas.dispose();
  });

  it('constrainShapePoint enforces squares for box tools and 45-degree snapping for lines when Shift is held', () => {
    expect(constrainShapePoint('rect', 10, 20, 90, 60, false)).toEqual({ x: 90, y: 60 });
    expect(constrainShapePoint('rect', 10, 20, 90, 60, true)).toEqual({ x: 90, y: 100 });
    expect(constrainShapePoint('blur', 100, 100, 40, 80, true)).toEqual({ x: 40, y: 40 });

    const snappedLine = constrainShapePoint('arrow', 0, 0, 100, 15, true);
    expect(snappedLine.y).toBeCloseTo(0, 5);
    expect(snappedLine.x).toBeCloseTo(Math.hypot(100, 15), 5);
  });

  it('applyStyleToSelectedObjects live-updates color and strokeWidth across Rect, Path, Arrow Group, Step Group, and IText', () => {
    const rect = new fabric.Rect({ left: 0, top: 0, width: 50, height: 50, stroke: '#ff0000', strokeWidth: 2, fill: 'transparent' });
    const path = new fabric.Path('M 0 0 L 20 20', { stroke: '#ff0000', strokeWidth: 3, fill: null });
    const arrow = createShape('arrow', 0, 0, 100, 0, '#ff0000', 3, true)!;
    const stepCircle = new fabric.Circle({ radius: 20, fill: '#ff0000' });
    const stepText = new fabric.Text('1', { fill: 'white' });
    const stepGroup = new fabric.Group([stepCircle, stepText]);
    const text = new fabric.IText('Hello', { fill: '#ff0000' });

    const changed = applyStyleToSelectedObjects([rect, path, arrow, stepGroup, text], {
      color: '#00aaff',
      strokeWidth: 7,
    });
    expect(changed).toBe(true);
    expect(rect.stroke).toBe('#00aaff');
    expect(rect.strokeWidth).toBe(7);
    expect(path.stroke).toBe('#00aaff');
    expect(path.strokeWidth).toBe(7);
    expect((arrow as fabric.Group).getObjects()[0].stroke).toBe('#00aaff');
    expect((arrow as fabric.Group).getObjects()[0].strokeWidth).toBe(7);
    expect((arrow as fabric.Group).getObjects()[1].fill).toBe('#00aaff');
    expect(stepCircle.fill).toBe('#00aaff');
    expect(stepText.fill).toBe('white');
    expect(text.fill).toBe('#00aaff');
  });

  it('createMosaicDataUrl downsamples and upsamples with imageSmoothingEnabled=false', () => {
    const src = document.createElement('canvas');
    const tinyCtx = { imageSmoothingEnabled: true, drawImage: vi.fn() };
    const outCtx = { imageSmoothingEnabled: true, drawImage: vi.fn() };
    let callIdx = 0;
    const origCreate = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      const el = origCreate(tag);
      if (tag === 'canvas') {
        const idx = callIdx++;
        vi.spyOn(el as HTMLCanvasElement, 'getContext').mockReturnValue(
          (idx === 0 ? tinyCtx : outCtx) as unknown as CanvasRenderingContext2D
        );
        vi.spyOn(el as HTMLCanvasElement, 'toDataURL').mockReturnValue('data:image/png;base64,mosaic');
      }
      return el;
    });

    const url = createMosaicDataUrl(src, { x: 10, y: 20, w: 100, h: 60 }, 100, 60, 10);
    expect(url).toBe('data:image/png;base64,mosaic');
    expect(tinyCtx.drawImage).toHaveBeenCalledWith(src, 10, 20, 100, 60, 0, 0, 10, 6);
    expect(outCtx.imageSmoothingEnabled).toBe(false);
  });

  it('isLayerEditable rejects bg, locked, and hidden layers while allowing visible unlocked layers', () => {
    const layers: Layer[] = [
      { id: 'bg', name: 'Background', visible: true },
      { id: 'layer-1', name: 'Layer 1', visible: true, locked: false },
      { id: 'layer-2', name: 'Layer 2', visible: true, locked: true },
      { id: 'layer-3', name: 'Layer 3', visible: false, locked: false },
    ];
    expect(isLayerEditable(layers, 'bg')).toBe(false);
    expect(isLayerEditable(layers, 'layer-1')).toBe(true);
    expect(isLayerEditable(layers, 'layer-2')).toBe(false);
    expect(isLayerEditable(layers, 'layer-3')).toBe(false);
  });

  it('moveObjectsWithinLayer reorders strictly inside the object layer without crossing bg, other layers, or crop overlay', () => {
    const canvas = createTestCanvas();
    const bgObj = new fabric.Rect({ left: 0, top: 0, width: 100, height: 100 });
    setLayerId(bgObj, 'bg');
    const a1 = new fabric.Rect({ left: 10, top: 10, width: 20, height: 20 });
    setLayerId(a1, 'layer-1');
    const a2 = new fabric.Rect({ left: 20, top: 20, width: 20, height: 20 });
    setLayerId(a2, 'layer-1');
    const b1 = new fabric.Rect({ left: 30, top: 30, width: 20, height: 20 });
    setLayerId(b1, 'layer-2');
    const cropOverlay = new fabric.Rect({ left: 0, top: 0, width: 50, height: 50 });
    (cropOverlay as LayeredFabricObject).isCropOverlay = true;

    canvas.add(bgObj, a1, a2, b1, cropOverlay);

    // Move a1 forward -> swaps with a2, stays beneath b1
    expect(moveObjectsWithinLayer(canvas, [a1], 'forward')).toBe(true);
    expect(canvas.getObjects()).toEqual([bgObj, a2, a1, b1, cropOverlay]);

    // Move a1 forward again -> blocked by layer-2 boundary
    expect(moveObjectsWithinLayer(canvas, [a1], 'forward')).toBe(false);
    expect(canvas.getObjects()).toEqual([bgObj, a2, a1, b1, cropOverlay]);

    // Move a2 backward -> blocked by bg layer boundary
    expect(moveObjectsWithinLayer(canvas, [a2], 'backward')).toBe(false);
    expect(canvas.getObjects()).toEqual([bgObj, a2, a1, b1, cropOverlay]);

    // Move b1 forward -> blocked by cropOverlay
    expect(moveObjectsWithinLayer(canvas, [b1], 'forward')).toBe(false);
    expect(canvas.getObjects()).toEqual([bgObj, a2, a1, b1, cropOverlay]);

    canvas.dispose();
  });
});
