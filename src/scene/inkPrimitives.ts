/**
 * Shared 2D Canvas hand-drawn comic ink primitives (ONI × Goose Goose Duck aesthetic).
 * Every shape uses thick charcoal-ink outlines (#181c24) with round caps/joins,
 * cel-shaded dual-tone fills, soft oval ground shadows, and subtle hatch accents.
 */

export const INK = '#181c24';
export const INK_SOFT = '#2a3140';
export const SHADOW_COLOR = 'rgba(18, 22, 30, 0.28)';

export interface InkStyleOptions {
  fill?: string;
  stroke?: string;
  lineWidth?: number;
  highlight?: string;
  shadowShade?: string;
}

export function traceRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function inkRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  opts: InkStyleOptions = {}
): void {
  const { fill, stroke = INK, lineWidth = 2.6, highlight, shadowShade } = opts;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  traceRoundRect(ctx, x, y, w, h, r);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (highlight || shadowShade) {
    ctx.save();
    ctx.clip();
    if (shadowShade) {
      ctx.fillStyle = shadowShade;
      ctx.fillRect(x, y + h * 0.72, w, h * 0.28);
    }
    if (highlight) {
      ctx.fillStyle = highlight;
      ctx.fillRect(x, y, w, Math.max(3, h * 0.16));
    }
    ctx.restore();
  }
  if (lineWidth > 0) {
    traceRoundRect(ctx, x, y, w, h, r);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
  ctx.restore();
}

export function inkCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  opts: InkStyleOptions = {}
): void {
  const { fill, stroke = INK, lineWidth = 2.6, highlight } = opts;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(0.5, radius), 0, Math.PI * 2);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (highlight) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = highlight;
    ctx.beginPath();
    ctx.arc(cx - radius * 0.22, cy - radius * 0.26, radius * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  if (lineWidth > 0) {
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(0.5, radius), 0, Math.PI * 2);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
  ctx.restore();
}

export function inkEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  opts: InkStyleOptions = {},
  rotation = 0
): void {
  const { fill, stroke = INK, lineWidth = 2.5 } = opts;
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, Math.max(0.5, rx), Math.max(0.5, ry), rotation, 0, Math.PI * 2);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (lineWidth > 0) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
  ctx.restore();
}

export function drawOvalShadow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  alpha = 0.28
): void {
  ctx.save();
  ctx.fillStyle = `rgba(18, 22, 30, ${alpha})`;
  ctx.beginPath();
  ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawHatchLines(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  spacing = 8,
  color = 'rgba(24, 28, 36, 0.14)',
  lineWidth = 1.2
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  for (let offset = -h; offset < w + h; offset += spacing) {
    ctx.moveTo(x + offset, y + h);
    ctx.lineTo(x + offset + h * 0.75, y);
  }
  ctx.stroke();
  ctx.restore();
}

export function drawRadialGlow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  innerRadius: number,
  outerRadius: number,
  innerColor: string,
  outerColor = 'rgba(255, 255, 255, 0)'
): void {
  ctx.save();
  const grad = ctx.createRadialGradient(cx, cy, innerRadius, cx, cy, outerRadius);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(1, outerColor);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, outerRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawHazardStripes(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  stripeWidth = 12,
  colorA = '#f59e0b',
  colorB = '#1e2430'
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = colorB;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = colorA;
  for (let sx = -h - stripeWidth; sx < w + h; sx += stripeWidth * 2) {
    ctx.beginPath();
    ctx.moveTo(x + sx, y + h);
    ctx.lineTo(x + sx + stripeWidth, y + h);
    ctx.lineTo(x + sx + stripeWidth + h, y);
    ctx.lineTo(x + sx + h, y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}
