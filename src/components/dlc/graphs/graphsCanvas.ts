import {
  colorToRgba,
  type CompiledEquation,
  type HoverTangent
} from './graphsEngine';

export interface RenderGraphsCanvasParams {
  canvas: HTMLCanvasElement;
  wrapper: HTMLDivElement | null;
  compiledEquations: CompiledEquation[];
  scale: number;
  offsetX: number;
  offsetY: number;
  evalScope: Record<string, number>;
  showTangent: boolean;
  hoverTangent: HoverTangent | null;
}

function formatAxisNumber(num: number, isX: boolean, hasTrig: boolean): string {
  if (Math.abs(num) < 1e-10) return '0';

  if (isX && hasTrig) {
    const piMult = num / Math.PI;
    const roundDec = Math.round(piMult * 12) / 12;
    if (Math.abs(piMult - roundDec) < 0.01) {
      if (roundDec === 1) return 'π';
      if (roundDec === -1) return '-π';
      if (roundDec === 0.5) return 'π/2';
      if (roundDec === -0.5) return '-π/2';
      if (roundDec === 0.25) return 'π/4';
      if (roundDec === -0.25) return '-π/4';
      if (roundDec % 1 === 0) return `${roundDec}π`;
      const d = Math.round(1 / Math.abs(roundDec % 1));
      const n = Math.abs(Math.round(roundDec * d));
      if (n > 0) return `${roundDec < 0 ? '-' : ''}${n === 1 ? '' : n}π/${d}`;
    }
  }
  return parseFloat(num.toFixed(10)).toString();
}

export function renderGraphsCanvas({
  canvas,
  wrapper,
  compiledEquations,
  scale,
  offsetX,
  offsetY,
  evalScope,
  showTangent,
  hoverTangent
}: RenderGraphsCanvasParams): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let w = canvas.width;
  let h = canvas.height;

  // Handle high DPI displays
  const dpr = window.devicePixelRatio || 1;
  if (wrapper) {
    const rect = wrapper.getBoundingClientRect();
    w = rect.width;
    h = rect.height;
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  const centerX = w / 2 + offsetX;
  const centerY = h / 2 + offsetY;

  // Clear background
  ctx.fillStyle = '#111';
  ctx.fillRect(0, 0, w, h);

  // Dynamic grid step calculation
  const targetPixels = 80;
  const rawStep = targetPixels / scale;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const normalized = rawStep / magnitude;
  let niceStep: number;
  if (normalized < 1.5) niceStep = 1;
  else if (normalized < 3.5) niceStep = 2;
  else if (normalized < 7.5) niceStep = 5;
  else niceStep = 10;
  const gridStep = niceStep * magnitude;

  const hasTrig = compiledEquations.some(
    eq => eq.expr && (eq.expr.includes('sin') || eq.expr.includes('cos') || eq.expr.includes('tan') || eq.expr.includes('pi'))
  );
  let gridStepX = gridStep;
  if (hasTrig) {
    const piMults = [Math.PI / 12, Math.PI / 6, Math.PI / 4, Math.PI / 2, Math.PI, Math.PI * 2, Math.PI * 4];
    let bestDiff = Infinity;
    piMults.forEach(pm => {
      const diff = Math.abs(pm - rawStep);
      if (diff < bestDiff) {
        bestDiff = diff;
        gridStepX = pm;
      }
    });
  }

  // Draw Grid
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 1;
  ctx.beginPath();

  // Vertical grid lines
  const startX = Math.floor(-centerX / (scale * gridStepX)) * gridStepX;
  const endX = Math.ceil((w - centerX) / (scale * gridStepX)) * gridStepX;
  for (let i = startX; i <= endX + 1e-9; i += gridStepX) {
    const x = centerX + i * scale;
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }

  // Horizontal grid lines
  const startY = Math.floor(-centerY / (scale * gridStep)) * gridStep;
  const endY = Math.ceil((h - centerY) / (scale * gridStep)) * gridStep;
  for (let i = startY; i <= endY + 1e-9; i += gridStep) {
    const y = centerY + i * scale;
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();

  // Draw Axes
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();

  // X Axis
  if (centerY >= 0 && centerY <= h) {
    ctx.moveTo(0, centerY);
    ctx.lineTo(w, centerY);
  }
  // Y Axis
  if (centerX >= 0 && centerX <= w) {
    ctx.moveTo(centerX, 0);
    ctx.lineTo(centerX, h);
  }
  ctx.stroke();

  // Draw labels
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.font = '10px monospace';
  for (let i = startX; i <= endX + 1e-9; i += gridStepX) {
    if (Math.abs(i) < 1e-10) continue;
    const x = centerX + i * scale;
    const drawY = Math.max(15, Math.min(centerY + 15, h - 5));
    ctx.fillText(formatAxisNumber(i, true, hasTrig), x + 3, drawY);
  }
  for (let i = startY; i <= endY + 1e-9; i += gridStep) {
    if (Math.abs(i) < 1e-10) continue;
    const y = centerY + i * scale;
    const drawX = Math.max(5, Math.min(centerX + 5, w - 20));
    ctx.fillText(formatAxisNumber(-i, false, hasTrig), drawX, y - 3);
  }

  // Draw Equations (Curves, Shading, and Definite Integrals)
  compiledEquations.forEach(eq => {
    if (!eq.compiled) return;
    const ineq = eq.inequality;
    const isIneq = ineq && ineq.isInequality;

    const step = 2;
    const points: { px: number; py: number; mathX: number; mathY: number }[] = [];

    for (let px = 0; px <= w; px += step) {
      const mathX = (px - centerX) / scale;
      try {
        const mathY = eq.compiled.evaluate({ ...evalScope, x: mathX });
        if (typeof mathY === 'number' && !isNaN(mathY) && isFinite(mathY)) {
          const py = centerY - (mathY * scale);
          points.push({ px, py, mathX, mathY });
        }
      } catch {
        // Point evaluation skipped for non-real domain values
      }
    }

    // 1. Inequality Shading
    if (isIneq && points.length > 0) {
      ctx.save?.();
      ctx.fillStyle = colorToRgba(eq.color, 0.16);

      const segments: (typeof points)[] = [];
      let currentSeg: typeof points = [];
      for (let i = 0; i < points.length; i++) {
        if (currentSeg.length === 0 || points[i].px - currentSeg[currentSeg.length - 1].px <= step * 2) {
          currentSeg.push(points[i]);
        } else {
          if (currentSeg.length > 0) segments.push(currentSeg);
          currentSeg = [points[i]];
        }
      }
      if (currentSeg.length > 0) segments.push(currentSeg);

      const isAbove = ineq.relation === '>' || ineq.relation === '>=';
      const boundY = isAbove ? 0 : h;

      for (const seg of segments) {
        if (seg.length === 0) continue;
        ctx.beginPath();
        ctx.moveTo(seg[0].px, boundY);
        for (const pt of seg) {
          ctx.lineTo(pt.px, pt.py);
        }
        ctx.lineTo(seg[seg.length - 1].px, boundY);
        ctx.closePath?.();
        ctx.fill?.();
      }
      ctx.restore?.();
    }

    // 2. Shaded Definite Integral (Area under curve to y = 0)
    if (eq.showIntegral && eq.integralFrom !== undefined && eq.integralTo !== undefined) {
      const a = parseFloat(eq.integralFrom);
      const b = parseFloat(eq.integralTo);
      if (!isNaN(a) && !isNaN(b) && a !== b) {
        const startXBound = Math.min(a, b);
        const endXBound = Math.max(a, b);
        const pxStart = centerX + startXBound * scale;
        const pxEnd = centerX + endXBound * scale;

        ctx.save?.();
        ctx.beginPath();
        ctx.moveTo(pxStart, centerY);

        const intStep = 2;
        for (let px = pxStart; px <= pxEnd; px += intStep) {
          const mx = (px - centerX) / scale;
          try {
            const my = eq.compiled.evaluate({ ...evalScope, x: mx });
            if (typeof my === 'number' && isFinite(my)) {
              const py = centerY - (my * scale);
              ctx.lineTo(px, py);
            }
          } catch {
            // Ignore domain errors in integral shading
          }
        }
        ctx.lineTo(pxEnd, centerY);
        ctx.closePath?.();
        ctx.fillStyle = colorToRgba(eq.color, 0.28);
        ctx.fill?.();
        ctx.strokeStyle = eq.color;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore?.();
      }
    }

    // 3. Curve Line (Dashed for strict inequalities)
    ctx.save?.();
    ctx.beginPath();
    ctx.strokeStyle = eq.color;
    ctx.lineWidth = 2.5;

    if (isIneq && ineq.isStrict) {
      ctx.setLineDash?.([6, 6]);
    } else {
      ctx.setLineDash?.([]);
    }

    let first = true;
    for (let i = 0; i < points.length; i++) {
      const pt = points[i];
      if (first || (i > 0 && pt.px - points[i - 1].px > step * 2)) {
        ctx.moveTo(pt.px, pt.py);
        first = false;
      } else {
        ctx.lineTo(pt.px, pt.py);
      }
    }
    ctx.stroke();
    ctx.restore?.();
  });

  // 4. Tangent Line Overlay (when enabled)
  if (showTangent && hoverTangent) {
    const { x: tx, y: ty, slope: ts, color: tColor } = hoverTangent;
    const x0 = (0 - centerX) / scale;
    const y0 = ty + ts * (x0 - tx);
    const py0 = centerY - (y0 * scale);

    const x1 = (w - centerX) / scale;
    const y1 = ty + ts * (x1 - tx);
    const py1 = centerY - (y1 * scale);

    ctx.save?.();
    ctx.beginPath();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.setLineDash?.([5, 4]);
    ctx.moveTo(0, py0);
    ctx.lineTo(w, py1);
    ctx.stroke();

    // Tangent point on curve
    ctx.beginPath();
    ctx.setLineDash?.([]);
    ctx.arc?.(centerX + tx * scale, centerY - ty * scale, 4, 0, Math.PI * 2);
    ctx.fillStyle = tColor;
    ctx.fill?.();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore?.();
  }
}
