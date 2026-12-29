/**
 * Locked 32-color warm retro office palette (Endesga-32 inspired) + crisp integer-scaled
 * pixel matrix compiler. Zero anti-aliasing, zero external assets, Node-safe.
 */

export const PAL = {
  // Outlines & Neutrals
  K: '#181425', // Deep purplish charcoal ink outline
  V: '#12101d', // Void & deep drop shadow
  W: '#fffcf5', // Warm paper white

  // Cubicle Cream & Drywall
  C1: '#f5e8ce',
  C2: '#e7d3ad',
  C3: '#c7ac82',

  // Restroom Ceramic & Water
  B1: '#bfe6f7',
  B2: '#6ec4e8',
  B3: '#2b7eb3',

  // Pantry Sun Yellow & Gold
  Y1: '#fef08a',
  Y2: '#facc15',
  Y3: '#ca8a04',

  // Desk Wood & Cozy Rug
  O1: '#f5a65b',
  O2: '#c46328',
  O3: '#7a361a',

  // Server Teal & Matrix Green
  T1: '#5eead4',
  T2: '#14b8a6',
  T3: '#115e59',
  T4: '#152c36',

  // Token Green & Plants
  G1: '#86efac',
  G2: '#22c55e',
  G3: '#15803d',

  // Heat Crimson & Hazard
  R1: '#fda4af',
  R2: '#ef4444',
  R3: '#991b1b',

  // Slate Walls, Steel & Suits
  S1: '#dce3ee',
  S2: '#94a3b8',
  S3: '#475569',
  S4: '#262b44',

  // Accent Pink / Purple & Skin/Hair
  P1: '#f9a8d4',
  P2: '#a855f7',
  F1: '#fde68a',
  F2: '#f2b885',
  H1: '#6b3e26',
} as const;

export type PaletteKey = keyof typeof PAL;

export type PixelLegend = Readonly<Record<string, string>>;

export const DEFAULT_LEGEND: PixelLegend = PAL;

const canvasCache = new Map<string, HTMLCanvasElement>();
const dataUrlCache = new Map<string, string>();

/**
 * Compiles an ASCII pixel matrix into an offscreen HTMLCanvasElement using crisp 1x1 pixels
 * scaled by `pixelSize`. Returns null cleanly in Node.js test environments.
 */
export function compilePixelMatrix(
  rows: readonly string[],
  legend: PixelLegend = DEFAULT_LEGEND,
  pixelSize = 1,
  cacheKey?: string
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const fullKey = cacheKey ? `${cacheKey}@${pixelSize}` : undefined;
  if (fullKey) {
    const hit = canvasCache.get(fullKey);
    if (hit) return hit;
  }

  if (!rows || rows.length === 0) return null;
  const h = rows.length;
  const w = rows[0]?.length ?? 0;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, w * pixelSize);
  canvas.height = Math.max(1, h * pixelSize);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = false;

  for (let y = 0; y < h; y++) {
    const row = rows[y]!;
    for (let x = 0; x < row.length; x++) {
      const ch = row[x]!;
      if (ch === '.' || ch === ' ') continue;
      const color = legend[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x * pixelSize, y * pixelSize, pixelSize, pixelSize);
    }
  }

  if (fullKey) {
    canvasCache.set(fullKey, canvas);
  }
  return canvas;
}

/**
 * Renders a crisp pixel matrix into a cached PNG data URI for UI <img> elements.
 */
export function renderPixelMatrixToDataUrl(
  rows: readonly string[],
  legend: PixelLegend = DEFAULT_LEGEND,
  pixelSize = 3,
  cacheKey?: string
): string {
  const fullKey = cacheKey ? `${cacheKey}@${pixelSize}` : undefined;
  if (fullKey) {
    const hit = dataUrlCache.get(fullKey);
    if (hit) return hit;
  }
  const c = compilePixelMatrix(rows, legend, pixelSize, cacheKey);
  if (!c) return '';
  const url = c.toDataURL('image/png');
  if (fullKey) dataUrlCache.set(fullKey, url);
  return url;
}
