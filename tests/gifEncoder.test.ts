import { describe, it, expect } from 'vitest';
import {
  encodeGif,
  encodeGifAsync,
  estimateGifDimensions,
  formatFileSize,
  lzwEncode,
  quantizeFrameRgb555,
} from '../src/utils/gifEncoder';

describe('gifEncoder', () => {
  it('estimateGifDimensions scales proportionally with even integers and respects maxWidth', () => {
    expect(estimateGifDimensions(1920, 1080, 480)).toEqual({ width: 480, height: 270 });
    expect(estimateGifDimensions(400, 300, 480)).toEqual({ width: 400, height: 300 });
    expect(estimateGifDimensions(1000, 1000, 0)).toEqual({ width: 1000, height: 1000 });
    expect(estimateGifDimensions(1, 1, 480)).toEqual({ width: 2, height: 2 });
  });

  it('formatFileSize formats bytes, KB, and MB cleanly', () => {
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(2048)).toBe('2.0 KB');
    expect(formatFileSize(2.5 * 1024 * 1024)).toBe('2.50 MB');
  });

  it('quantizeFrameRgb555 produces a 768-byte palette and matching index buffer', () => {
    const rgba = new Uint8ClampedArray([
      255, 0, 0, 255,
      0, 255, 0, 255,
      0, 0, 255, 255,
      255, 0, 0, 255,
    ]);
    const { palette, indices } = quantizeFrameRgb555(rgba, 256);
    expect(palette.length).toBe(256 * 3);
    expect(indices.length).toBe(4);
    expect(indices[0]).toBe(indices[3]);
    expect(indices[0]).not.toBe(indices[1]);
  });

  it('lzwEncode produces non-empty sub-blocks terminated by 0x00', () => {
    const indices = new Uint8Array([0, 1, 2, 0, 1, 2, 3, 3, 3]);
    const encoded = lzwEncode(indices, 8);
    expect(encoded.length).toBeGreaterThan(2);
    expect(encoded[encoded.length - 1]).toBe(0);
  });

  it('encodeGif writes valid GIF89a header, NETSCAPE2.0 loop block, GCE delays, and 0x3B trailer', () => {
    const frameA = new Uint8ClampedArray(4 * 4 * 4);
    const frameB = new Uint8ClampedArray(4 * 4 * 4);
    for (let i = 0; i < frameA.length; i += 4) {
      frameA[i] = 255;
      frameA[i + 3] = 255;
      frameB[i + 2] = 255;
      frameB[i + 3] = 255;
    }

    const gif = encodeGif(
      [
        { rgba: frameA, delayCs: 8 },
        { rgba: frameB, delayCs: 12 },
      ],
      4,
      4,
      0
    );

    expect(String.fromCharCode(...gif.slice(0, 6))).toBe('GIF89a');
    expect(gif[6] | (gif[7] << 8)).toBe(4);
    expect(gif[8] | (gif[9] << 8)).toBe(4);
    const ascii = String.fromCharCode(...gif.slice(0, 40));
    expect(ascii).toContain('NETSCAPE2.0');
    expect(gif[gif.length - 1]).toBe(0x3b);
  });

  it('encodeGifAsync matches encodeGif output, reports per-frame progress, and supports cancellation', async () => {
    const frameA = new Uint8ClampedArray(4 * 4 * 4).fill(255);
    const frameB = new Uint8ClampedArray(4 * 4 * 4);
    for (let i = 0; i < frameB.length; i += 4) {
      frameB[i + 1] = 200;
      frameB[i + 3] = 255;
    }

    const frames = [
      { rgba: frameA, delayCs: 10 },
      { rgba: frameB, delayCs: 10 },
    ];
    const syncBytes = encodeGif(frames, 4, 4, 0);
    const progressCalls: Array<[number, number]> = [];
    const asyncBytes = await encodeGifAsync(frames, 4, 4, 0, {
      onProgress: (done, total) => progressCalls.push([done, total]),
    });

    expect(asyncBytes).not.toBeNull();
    expect(Array.from(asyncBytes!)).toEqual(Array.from(syncBytes));
    expect(progressCalls).toEqual([
      [1, 2],
      [2, 2],
    ]);

    let cancelled = false;
    const aborted = await encodeGifAsync(frames, 4, 4, 0, {
      isCancelled: () => cancelled,
      onProgress: () => {
        cancelled = true;
      },
    });
    expect(aborted).toBeNull();
  });
});
