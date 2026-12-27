// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { rgbToHex, drawArrow, applyMosaicBlur, stitchDisplayBundle } from '../src/utils/screenshotHelpers';

describe('screenshotHelpers', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('rgbToHex formats clamped uppercase hex strings', () => {
    expect(rgbToHex(0, 255, 16)).toBe('#00FF10');
    expect(rgbToHex(-10, 300, 128)).toBe('#00FF80');
  });

  it('drawArrow strokes shaft and fills arrowhead', () => {
    const ctx = {
      save: vi.fn(),
      restore: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      closePath: vi.fn(),
      stroke: vi.fn(),
      fill: vi.fn(),
      strokeStyle: '',
      fillStyle: '',
      lineWidth: 1,
      lineCap: 'butt',
      lineJoin: 'miter',
    } as unknown as CanvasRenderingContext2D;

    drawArrow(ctx, 10, 10, 110, 10, 4, '#ff0000');
    expect(ctx.save).toHaveBeenCalledTimes(1);
    expect(ctx.stroke).toHaveBeenCalledTimes(1);
    expect(ctx.fill).toHaveBeenCalledTimes(1);
    expect(ctx.restore).toHaveBeenCalledTimes(1);
  });

  it('applyMosaicBlur downsamples and upsamples with imageSmoothingEnabled = false', () => {
    const tinyCtx = {
      imageSmoothingEnabled: true,
      drawImage: vi.fn(),
    };
    const origCreate = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      const el = origCreate(tag);
      if (tag === 'canvas') {
        vi.spyOn(el as HTMLCanvasElement, 'getContext').mockReturnValue(tinyCtx as unknown as CanvasRenderingContext2D);
      }
      return el;
    });

    const targetCtx = {
      imageSmoothingEnabled: true,
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D;

    applyMosaicBlur(targetCtx, {} as CanvasImageSource, 10, 20, 100, 50, 10);
    expect(tinyCtx.drawImage).toHaveBeenCalledWith(expect.anything(), 10, 20, 100, 50, 0, 0, 10, 5);
    expect(targetCtx.drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 10, 5, 10, 20, 100, 50);
    expect(targetCtx.imageSmoothingEnabled).toBe(true);
  });

  it('stitchDisplayBundle fills dead zones with #0a0a0f and draws each display tile into virtual canvas bounds', async () => {
    const drawImage = vi.fn();
    const fillRect = vi.fn();
    const mockCtx = {
      fillStyle: '',
      fillRect,
      drawImage,
    };
    const toDataURL = vi.fn(() => 'data:image/png;base64,stitched');
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      mockCtx as unknown as CanvasRenderingContext2D
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(toDataURL);

    class MockImg {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_v: string) {
        queueMicrotask(() => this.onload?.());
      }
    }
    vi.stubGlobal('Image', MockImg);

    const out = await stitchDisplayBundle({
      virtualBounds: { x: 0, y: 0, width: 3840, height: 1080 },
      displays: [
        { id: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, scaleFactor: 1, dataUrl: 'data:image/png;base64,d1' },
        { id: 2, bounds: { x: 1920, y: 0, width: 1920, height: 1080 }, scaleFactor: 1, dataUrl: 'data:image/png;base64,d2' },
      ],
    });

    expect(out).toBe('data:image/png;base64,stitched');
    expect(mockCtx.fillStyle).toBe('#0a0a0f');
    expect(fillRect).toHaveBeenCalledWith(0, 0, 3840, 1080);
    expect(drawImage).toHaveBeenCalledTimes(2);
    expect(drawImage).toHaveBeenNthCalledWith(1, expect.anything(), 0, 0, 1920, 1080);
    expect(drawImage).toHaveBeenNthCalledWith(2, expect.anything(), 1920, 0, 1920, 1080);
  });
});
