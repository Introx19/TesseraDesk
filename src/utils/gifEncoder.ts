export interface GifFrameInput {
  rgba: Uint8ClampedArray;
  delayCs: number;
}

export function estimateGifDimensions(
  srcW: number,
  srcH: number,
  maxWidth: number
): { width: number; height: number } {
  const safeW = Math.max(2, Math.round(srcW) || 2);
  const safeH = Math.max(2, Math.round(srcH) || 2);

  let targetW = safeW;
  let targetH = safeH;

  if (maxWidth > 0 && safeW > maxWidth) {
    const scale = maxWidth / safeW;
    targetW = maxWidth;
    targetH = Math.round(safeH * scale);
  }

  const evenW = Math.max(2, Math.round(targetW / 2) * 2);
  const evenH = Math.max(2, Math.round(targetH / 2) * 2);
  return { width: evenW, height: evenH };
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

interface ColorBox {
  colors: number[];
  rMin: number;
  rMax: number;
  gMin: number;
  gMax: number;
  bMin: number;
  bMax: number;
  population: number;
}

function createBox(
  colors: number[],
  counts: Int32Array
): ColorBox {
  let rMin = 31;
  let rMax = 0;
  let gMin = 31;
  let gMax = 0;
  let bMin = 31;
  let bMax = 0;
  let population = 0;

  for (let i = 0; i < colors.length; i++) {
    const c = colors[i];
    const r = (c >> 10) & 31;
    const g = (c >> 5) & 31;
    const b = c & 31;
    if (r < rMin) rMin = r;
    if (r > rMax) rMax = r;
    if (g < gMin) gMin = g;
    if (g > gMax) gMax = g;
    if (b < bMin) bMin = b;
    if (b > bMax) bMax = b;
    population += counts[c];
  }

  return { colors, rMin, rMax, gMin, gMax, bMin, bMax, population };
}

/**
 * Quantizes an RGBA frame into an up-to-256-color palette using an RGB555
 * frequency histogram and Median Cut, returning a 768-byte RGB palette and
 * per-pixel palette indices.
 */
export function quantizeFrameRgb555(
  rgba: Uint8ClampedArray,
  maxColors = 256
): { palette: Uint8Array; indices: Uint8Array } {
  const pixelCount = Math.floor(rgba.length / 4);
  const counts = new Int32Array(32768);
  const sumR = new Float64Array(32768);
  const sumG = new Float64Array(32768);
  const sumB = new Float64Array(32768);
  const occupied: number[] = [];

  for (let i = 0, p = 0; i < pixelCount; i++, p += 4) {
    const r = rgba[p];
    const g = rgba[p + 1];
    const b = rgba[p + 2];
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    if (counts[key] === 0) {
      occupied.push(key);
    }
    counts[key] += 1;
    sumR[key] += r;
    sumG[key] += g;
    sumB[key] += b;
  }

  const limit = Math.max(2, Math.min(256, maxColors));
  const boxes: ColorBox[] = [];
  if (occupied.length > 0) {
    boxes.push(createBox(occupied, counts));
  }

  while (boxes.length < limit) {
    let bestIdx = -1;
    let bestScore = -1;

    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i];
      if (box.colors.length <= 1) continue;
      const rSpan = box.rMax - box.rMin;
      const gSpan = box.gMax - box.gMin;
      const bSpan = box.bMax - box.bMin;
      const maxSpan = Math.max(rSpan, gSpan, bSpan);
      const score = maxSpan * Math.log2(box.population + 2);
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }

    if (bestIdx === -1) break;

    const target = boxes[bestIdx];
    const rSpan = target.rMax - target.rMin;
    const gSpan = target.gMax - target.gMin;
    const bSpan = target.bMax - target.bMin;

    const shift = rSpan >= gSpan && rSpan >= bSpan ? 10 : gSpan >= bSpan ? 5 : 0;
    target.colors.sort((a, b) => ((a >> shift) & 31) - ((b >> shift) & 31));

    const halfPop = target.population / 2;
    let accPop = 0;
    let splitAt = 1;
    for (let i = 0; i < target.colors.length - 1; i++) {
      accPop += counts[target.colors[i]];
      if (accPop >= halfPop) {
        splitAt = i + 1;
        break;
      }
    }

    const leftColors = target.colors.slice(0, splitAt);
    const rightColors = target.colors.slice(splitAt);
    boxes.splice(bestIdx, 1, createBox(leftColors, counts), createBox(rightColors, counts));
  }

  const palette = new Uint8Array(256 * 3);
  const lut = new Uint8Array(32768);

  for (let idx = 0; idx < boxes.length; idx++) {
    const box = boxes[idx];
    let totalR = 0;
    let totalG = 0;
    let totalB = 0;
    let totalPop = 0;

    for (let i = 0; i < box.colors.length; i++) {
      const key = box.colors[i];
      lut[key] = idx;
      totalR += sumR[key];
      totalG += sumG[key];
      totalB += sumB[key];
      totalPop += counts[key];
    }

    if (totalPop > 0) {
      const base = idx * 3;
      palette[base] = Math.min(255, Math.round(totalR / totalPop));
      palette[base + 1] = Math.min(255, Math.round(totalG / totalPop));
      palette[base + 2] = Math.min(255, Math.round(totalB / totalPop));
    }
  }

  const indices = new Uint8Array(pixelCount);
  for (let i = 0, p = 0; i < pixelCount; i++, p += 4) {
    const key = ((rgba[p] >> 3) << 10) | ((rgba[p + 1] >> 3) << 5) | (rgba[p + 2] >> 3);
    indices[i] = lut[key];
  }

  return { palette, indices };
}

/**
 * Encodes palette indices into GIF LZW sub-blocks terminated by 0x00.
 */
export function lzwEncode(indices: Uint8Array, minCodeSize = 8): Uint8Array {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  const maxTableCode = 4095;
  const hashSize = 8192;
  const hashMask = hashSize - 1;

  const keys = new Int32Array(hashSize);
  const vals = new Int32Array(hashSize);
  keys.fill(-1);

  const outBytes: number[] = [];
  let currentSubBlock: number[] = [];

  const pushByte = (byte: number) => {
    currentSubBlock.push(byte & 0xff);
    if (currentSubBlock.length === 255) {
      outBytes.push(255);
      for (let i = 0; i < 255; i++) outBytes.push(currentSubBlock[i]);
      currentSubBlock = [];
    }
  };

  let bitAcc = 0;
  let bitCount = 0;
  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;

  const writeCode = (code: number) => {
    bitAcc |= code << bitCount;
    bitCount += codeSize;
    while (bitCount >= 8) {
      pushByte(bitAcc & 0xff);
      bitAcc >>>= 8;
      bitCount -= 8;
    }
  };

  writeCode(clearCode);

  if (indices.length > 0) {
    let prefix = indices[0];

    for (let i = 1; i < indices.length; i++) {
      const k = indices[i];
      const combined = (prefix << 12) | k;
      let slot = ((prefix << 4) ^ k) & hashMask;

      while (keys[slot] !== -1 && keys[slot] !== combined) {
        slot = (slot + 1) & hashMask;
      }

      if (keys[slot] === combined) {
        prefix = vals[slot];
      } else {
        writeCode(prefix);

        if (nextCode <= maxTableCode) {
          keys[slot] = combined;
          vals[slot] = nextCode++;
          if (nextCode > (1 << codeSize) && codeSize < 12) {
            codeSize += 1;
          }
        } else {
          writeCode(clearCode);
          keys.fill(-1);
          nextCode = eoiCode + 1;
          codeSize = minCodeSize + 1;
        }

        prefix = k;
      }
    }

    writeCode(prefix);
  }

  writeCode(eoiCode);

  if (bitCount > 0) {
    pushByte(bitAcc & 0xff);
  }

  if (currentSubBlock.length > 0) {
    outBytes.push(currentSubBlock.length);
    for (let i = 0; i < currentSubBlock.length; i++) {
      outBytes.push(currentSubBlock[i]);
    }
  }

  // Sub-block terminator
  outBytes.push(0);
  return new Uint8Array(outBytes);
}

function buildGifHeader(width: number, height: number, loop: number): Uint8Array {
  const pushU16LE = (arr: number[], val: number) => {
    arr.push(val & 0xff, (val >> 8) & 0xff);
  };

  // Header + Logical Screen Descriptor (no global color table; each frame uses local 256-color table)
  const header: number[] = [
    0x47, 0x49, 0x46, 0x38, 0x39, 0x61, // GIF89a
  ];
  pushU16LE(header, width);
  pushU16LE(header, height);
  header.push(0x70, 0x00, 0x00); // 8-bit color resolution, no GCT

  // Netscape 2.0 Application Extension for looping
  header.push(
    0x21, 0xff, 0x0b,
    0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30, // NETSCAPE2.0
    0x03, 0x01
  );
  pushU16LE(header, Math.max(0, loop));
  header.push(0x00);
  return new Uint8Array(header);
}

function encodeGifFrameChunks(frame: GifFrameInput, width: number, height: number): Uint8Array[] {
  const pushU16LE = (arr: number[], val: number) => {
    arr.push(val & 0xff, (val >> 8) & 0xff);
  };
  const delayCs = Math.max(2, Math.min(65535, Math.round(frame.delayCs)));
  const { palette, indices } = quantizeFrameRgb555(frame.rgba, 256);
  const lzwBlocks = lzwEncode(indices, 8);

  const frameHeader: number[] = [
    // Graphic Control Extension
    0x21, 0xf9, 0x04, 0x04,
  ];
  pushU16LE(frameHeader, delayCs);
  frameHeader.push(0x00, 0x00);

  // Image Descriptor
  frameHeader.push(0x2c);
  pushU16LE(frameHeader, 0);
  pushU16LE(frameHeader, 0);
  pushU16LE(frameHeader, width);
  pushU16LE(frameHeader, height);
  frameHeader.push(0x87); // Local Color Table flag + 256 colors (size = 7)

  return [
    new Uint8Array(frameHeader),
    palette,
    new Uint8Array([0x08]), // LZW minCodeSize = 8
    lzwBlocks,
  ];
}

function concatUint8Arrays(chunks: Uint8Array[]): Uint8Array {
  let totalLen = 0;
  for (const c of chunks) totalLen += c.length;
  const result = new Uint8Array(totalLen);
  let offset = 0;
  for (const c of chunks) {
    result.set(c, offset);
    offset += c.length;
  }
  return result;
}

/**
 * Encodes an array of RGBA frames into a looping GIF89a binary buffer.
 */
export function encodeGif(
  frames: GifFrameInput[],
  width: number,
  height: number,
  loop = 0
): Uint8Array {
  if (!frames.length || width <= 0 || height <= 0) {
    throw new Error('encodeGif requires at least one frame and positive dimensions');
  }

  const chunks: Uint8Array[] = [buildGifHeader(width, height, loop)];

  for (let i = 0; i < frames.length; i++) {
    chunks.push(...encodeGifFrameChunks(frames[i], width, height));
  }

  chunks.push(new Uint8Array([0x3b])); // GIF trailer
  return concatUint8Arrays(chunks);
}

/**
 * Non-blocking frame-by-frame GIF89a encoder that yields to the event loop
 * between frames so the UI stays responsive and cancellation is immediate.
 */
export async function encodeGifAsync(
  frames: GifFrameInput[],
  width: number,
  height: number,
  loop = 0,
  options?: {
    onProgress?: (done: number, total: number) => void;
    isCancelled?: () => boolean;
  }
): Promise<Uint8Array | null> {
  if (!frames.length || width <= 0 || height <= 0) {
    throw new Error('encodeGifAsync requires at least one frame and positive dimensions');
  }

  const chunks: Uint8Array[] = [buildGifHeader(width, height, loop)];

  for (let i = 0; i < frames.length; i++) {
    if (options?.isCancelled?.()) return null;
    chunks.push(...encodeGifFrameChunks(frames[i], width, height));
    options?.onProgress?.(i + 1, frames.length);
    await new Promise<void>(resolve => setTimeout(resolve, 0));
  }

  if (options?.isCancelled?.()) return null;
  chunks.push(new Uint8Array([0x3b])); // GIF trailer
  return concatUint8Arrays(chunks);
}
