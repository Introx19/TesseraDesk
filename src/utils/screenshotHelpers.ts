import type { ScreenshotDisplayBundle } from '../types/global';

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const toHex = (v: number) => clamp(v).toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function loadTileImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load display capture tile'));
    img.src = src;
  });
}

export async function stitchDisplayBundle(bundle: ScreenshotDisplayBundle): Promise<string> {
  const { virtualBounds, displays } = bundle;
  if (!displays || displays.length === 0) {
    return '';
  }
  if (displays.length === 1) {
    return displays[0].dataUrl;
  }

  const maxScale = Math.max(1, ...displays.map((d) => (d.scaleFactor > 0 ? d.scaleFactor : 1)));
  const maxDim = Math.max(virtualBounds.width, virtualBounds.height, 1);
  const scale = maxDim * maxScale > 8192 ? 8192 / maxDim : maxScale;

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(virtualBounds.width * scale));
  canvas.height = Math.max(1, Math.round(virtualBounds.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return displays[0].dataUrl;
  }

  ctx.fillStyle = '#0a0a0f';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const images = await Promise.all(displays.map((d) => loadTileImage(d.dataUrl)));
  displays.forEach((d, idx) => {
    const dx = Math.round((d.bounds.x - virtualBounds.x) * scale);
    const dy = Math.round((d.bounds.y - virtualBounds.y) * scale);
    const dw = Math.max(1, Math.round(d.bounds.width * scale));
    const dh = Math.max(1, Math.round(d.bounds.height * scale));
    ctx.drawImage(images[idx], dx, dy, dw, dh);
  });

  return canvas.toDataURL('image/png');
}

export function drawArrow(
  ctx: CanvasRenderingContext2D,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  lineWidth: number,
  color: string
): void {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const len = Math.hypot(dx, dy);
  if (len < 2) return;

  const angle = Math.atan2(dy, dx);
  const headLen = Math.min(len * 0.6, Math.max(12, lineWidth * 3.8));
  const shaftEndX = toX - Math.cos(angle) * (headLen * 0.65);
  const shaftEndY = toY - Math.sin(angle) * (headLen * 0.65);

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.beginPath();
  ctx.moveTo(fromX, fromY);
  ctx.lineTo(shaftEndX, shaftEndY);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(toX, toY);
  ctx.lineTo(
    toX - headLen * Math.cos(angle - Math.PI / 6),
    toY - headLen * Math.sin(angle - Math.PI / 6)
  );
  ctx.lineTo(
    toX - headLen * Math.cos(angle + Math.PI / 6),
    toY - headLen * Math.sin(angle + Math.PI / 6)
  );
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function applyMosaicBlur(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  x: number,
  y: number,
  w: number,
  h: number,
  blockSize: number
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  if (rw < 2 || rh < 2) return;

  const safeBlock = Math.max(4, Math.round(blockSize));
  const tinyW = Math.max(1, Math.round(rw / safeBlock));
  const tinyH = Math.max(1, Math.round(rh / safeBlock));

  const tinyCanvas = document.createElement('canvas');
  tinyCanvas.width = tinyW;
  tinyCanvas.height = tinyH;
  const tinyCtx = tinyCanvas.getContext('2d');
  if (!tinyCtx) return;

  tinyCtx.imageSmoothingEnabled = true;
  tinyCtx.drawImage(source, rx, ry, rw, rh, 0, 0, tinyW, tinyH);

  const prevSmoothing = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(tinyCanvas, 0, 0, tinyW, tinyH, rx, ry, rw, rh);
  ctx.imageSmoothingEnabled = prevSmoothing;
}
