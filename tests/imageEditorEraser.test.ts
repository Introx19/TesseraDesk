// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import * as fabric from 'fabric';
import {
  buildEraserStrokePathData,
  applyEraserStrokeToCanvas,
  VectorEraserBrush,
} from '../src/components/imageEditor/imageEditorEraser';
import { setLayerId, type LayeredFabricObject } from '../src/components/imageEditor/imageEditorTypes';

function createTestCanvas(): fabric.Canvas {
  const el = document.createElement('canvas');
  el.width = 800;
  el.height = 600;
  return new fabric.Canvas(el, { width: 800, height: 600 });
}

describe('imageEditorEraser', () => {
  it('buildEraserStrokePathData handles empty, single-point, and multi-point strokes', () => {
    expect(buildEraserStrokePathData([], 10)).toBe('');
    expect(buildEraserStrokePathData([{ x: 10, y: 20 }], 0)).toBe('');

    const single = buildEraserStrokePathData([{ x: 10, y: 20 }], 5);
    expect(single).toContain('A 5 5 0 1 1');
    expect(single).not.toContain(' L ');

    const multi = buildEraserStrokePathData(
      [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
      10
    );
    expect(multi).toContain('A 10 10 0 1 1');
    expect(multi).toContain('L 100 -10 L 100 10');
  });

  it('applyEraserStrokeToCanvas attaches inverted clipPath only to intersecting active-layer objects without adding objects', async () => {
    const canvas = createTestCanvas();

    const rectTransformed = new fabric.Rect({
      left: 100,
      top: 100,
      width: 120,
      height: 80,
      angle: 30,
      scaleX: 1.5,
      flipX: true,
      fill: '#ff0000',
    });
    setLayerId(rectTransformed, 'layer-1');

    const strokePath = new fabric.Path('M 90 120 L 200 120', {
      stroke: '#00ff00',
      strokeWidth: 8,
      fill: null,
    });
    setLayerId(strokePath, 'layer-1');

    const otherLayerRect = new fabric.Rect({
      left: 100,
      top: 100,
      width: 120,
      height: 80,
      fill: '#0000ff',
    });
    setLayerId(otherLayerRect, 'layer-2');

    const farRect = new fabric.Rect({
      left: 600,
      top: 500,
      width: 50,
      height: 50,
      fill: '#ffff00',
    });
    setLayerId(farRect, 'layer-1');

    const cropOverlay = new fabric.Rect({
      left: 90,
      top: 90,
      width: 200,
      height: 200,
      fill: 'transparent',
    });
    setLayerId(cropOverlay, 'layer-1');
    (cropOverlay as LayeredFabricObject).isCropOverlay = true;

    canvas.add(rectTransformed, strokePath, otherLayerRect, farRect, cropOverlay);
    const initialCount = canvas.getObjects().length;

    const modified1 = applyEraserStrokeToCanvas(
      canvas,
      [
        { x: 110, y: 120 },
        { x: 170, y: 120 },
      ],
      20,
      'layer-1'
    );

    expect(modified1).toBe(2);
    expect(canvas.getObjects().length).toBe(initialCount);

    expect(rectTransformed.clipPath).toBeInstanceOf(fabric.Group);
    expect((rectTransformed.clipPath as fabric.Group).inverted).toBe(true);
    expect((rectTransformed.clipPath as fabric.Group).getObjects().length).toBe(1);
    expect(rectTransformed.dirty).toBe(true);

    expect(strokePath.clipPath).toBeInstanceOf(fabric.Group);
    expect((strokePath.clipPath as fabric.Group).inverted).toBe(true);
    expect((strokePath.clipPath as fabric.Group).getObjects().length).toBe(1);

    expect(otherLayerRect.clipPath).toBeUndefined();
    expect(farRect.clipPath).toBeUndefined();
    expect(cropOverlay.clipPath).toBeUndefined();

    // Second stroke appends to existing inverted clipPath Group
    const modified2 = applyEraserStrokeToCanvas(
      canvas,
      [
        { x: 120, y: 130 },
        { x: 150, y: 140 },
      ],
      16,
      'layer-1'
    );
    expect(modified2).toBe(2);
    expect((rectTransformed.clipPath as fabric.Group).getObjects().length).toBe(2);

    // Serialization + enlivenObjects preserves inverted clipPath
    const serialized = rectTransformed.toObject();
    const [revived] = await fabric.util.enlivenObjects([serialized]);
    const revivedObj = revived as fabric.FabricObject;
    expect(revivedObj.clipPath).toBeInstanceOf(fabric.Group);
    expect((revivedObj.clipPath as fabric.Group).inverted).toBe(true);
    expect((revivedObj.clipPath as fabric.Group).getObjects().length).toBe(2);

    canvas.dispose();
  });

  it('VectorEraserBrush._finalizeAndAddPath calls onErased only when objects are modified and never calls canvas.add', () => {
    const canvas = createTestCanvas();
    const rect = new fabric.Rect({ left: 50, top: 50, width: 100, height: 100, fill: '#000' });
    setLayerId(rect, 'layer-1');
    canvas.add(rect);

    const addSpy = vi.spyOn(canvas, 'add');
    const clearCtxSpy = vi.spyOn(canvas, 'clearContext').mockImplementation(() => {});
    const onErased = vi.fn();

    const brush = new VectorEraserBrush(canvas, () => 'layer-1', onErased);
    brush.width = 20;

    // 1. Stroke missing any object -> onErased NOT called
    (brush as unknown as { _points: fabric.Point[] })._points = [
      new fabric.Point(500, 500),
      new fabric.Point(550, 550),
    ];
    brush._finalizeAndAddPath();
    expect(onErased).not.toHaveBeenCalled();
    expect(addSpy).not.toHaveBeenCalled();
    expect(clearCtxSpy).toHaveBeenCalled();

    // 2. Stroke hitting rect -> onErased called once, canvas.add still never called
    (brush as unknown as { _points: fabric.Point[] })._points = [
      new fabric.Point(60, 80),
      new fabric.Point(120, 80),
    ];
    brush._finalizeAndAddPath();
    expect(onErased).toHaveBeenCalledTimes(1);
    expect(addSpy).not.toHaveBeenCalled();
    expect(rect.clipPath).toBeInstanceOf(fabric.Group);

    canvas.dispose();
  });

  it('applyEraserStrokeToCanvas skips objects on locked layers', () => {
    const canvas = createTestCanvas();
    const lockedRect = new fabric.Rect({ left: 50, top: 50, width: 100, height: 100, fill: '#000' });
    setLayerId(lockedRect, 'layer-1');
    canvas.add(lockedRect);

    const modified = applyEraserStrokeToCanvas(
      canvas,
      [{ x: 60, y: 80 }, { x: 120, y: 80 }],
      20,
      'layer-1',
      id => id === 'layer-1'
    );
    expect(modified).toBe(0);
    expect(lockedRect.clipPath).toBeUndefined();
    canvas.dispose();
  });
});
