import { OFFICE_BOUNDS, OFFICE_ZONES } from '../core/mapLayout.ts';
import {
  INK,
  drawHatchLines,
  drawHazardStripes,
  drawOvalShadow,
  inkCircle,
  inkRoundRect,
} from './inkPrimitives.ts';

/**
 * Generates a high-resolution offscreen canvas for the 20m × 14m cutaway 5-room office
 * in ONI × Goose Goose Duck hand-inked comic illustration style, plus world-space cable
 * spline data for live Token / HTTP-429 pulse animation in WorldRenderer.
 */

export interface CableRoute {
  id: string;
  color: string;
  isErrorLine: boolean;
  /** World coordinates [x0, z0, cx1, cz1, cx2, cz2, x1, z1] */
  pts: [number, number, number, number, number, number, number, number];
}

export interface OfficeBackdropCache {
  canvas: HTMLCanvasElement;
  pxPerM: number;
  padM: number;
  cableRoutes: CableRoute[];
}

export const CABLE_ROUTES: CableRoute[] = [
  {
    id: 'cable_pro_to_desk2',
    color: '#14b8a6',
    isErrorLine: false,
    pts: [5.6, -4.0, 3.0, -5.6, 0.2, -5.4, -2.5, -4.2],
  },
  {
    id: 'cable_pro_to_desk4',
    color: '#38bdf8',
    isErrorLine: false,
    pts: [5.6, -3.4, 2.8, -1.6, 0.4, -1.2, -2.5, -0.8],
  },
  {
    id: 'cable_server_alert',
    color: '#f59e0b',
    isErrorLine: true,
    pts: [8.4, -5.8, 7.2, -2.8, 5.2, -2.4, 6.2, -0.8],
  },
  {
    id: 'cable_desk1_to_pantry',
    color: '#a855f7',
    isErrorLine: false,
    pts: [-7.0, -0.5, -5.0, 1.4, -3.2, 2.8, -1.4, 4.6],
  },
];

const PX_PER_M = 72;
const PAD_M = 0.75;

function worldToLocalX(wx: number): number {
  return (wx - OFFICE_BOUNDS.minX + PAD_M) * PX_PER_M;
}

function worldToLocalY(wz: number): number {
  return (wz - OFFICE_BOUNDS.minZ + PAD_M) * PX_PER_M;
}

function fillCheckerFloor(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  tile: number,
  colorA: string,
  colorB: string,
  groutColor: string
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  const cols = Math.ceil(w / tile);
  const rows = Math.ceil(h / tile);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? colorA : colorB;
      ctx.fillRect(x + c * tile, y + r * tile, tile + 0.5, tile + 0.5);
    }
  }
  ctx.strokeStyle = groutColor;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let c = 0; c <= cols; c++) {
    ctx.moveTo(x + c * tile, y);
    ctx.lineTo(x + c * tile, y + h);
  }
  for (let r = 0; r <= rows; r++) {
    ctx.moveTo(x, y + r * tile);
    ctx.lineTo(x + w, y + r * tile);
  }
  ctx.stroke();
  ctx.restore();
}

function drawWallSegment(
  ctx: CanvasRenderingContext2D,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  thicknessPx = 15
): void {
  const sx1 = worldToLocalX(x1);
  const sy1 = worldToLocalY(z1);
  const sx2 = worldToLocalX(x2);
  const sy2 = worldToLocalY(z2);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = thicknessPx + 6;
  ctx.beginPath();
  ctx.moveTo(sx1, sy1);
  ctx.lineTo(sx2, sy2);
  ctx.stroke();

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = thicknessPx;
  ctx.beginPath();
  ctx.moveTo(sx1, sy1);
  ctx.lineTo(sx2, sy2);
  ctx.stroke();

  ctx.strokeStyle = '#475569';
  ctx.lineWidth = Math.max(3, thicknessPx * 0.3);
  ctx.beginPath();
  ctx.moveTo(sx1, sy1 - 2);
  ctx.lineTo(sx2, sy2 - 2);
  ctx.stroke();
  ctx.restore();
}

function drawWallPoster(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  bg: string,
  label: string
): void {
  inkRoundRect(ctx, cx - w / 2, cy - h / 2, w, h, 4, {
    fill: bg,
    stroke: INK,
    lineWidth: 2.2,
  });
  ctx.save();
  ctx.fillStyle = INK;
  ctx.font = 'bold 11px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, cx, cy);
  ctx.restore();
}

function drawScatteredPaper(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  angleRad: number
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angleRad);
  inkRoundRect(ctx, -10, -7, 20, 14, 2, {
    fill: '#fffbeb',
    stroke: INK,
    lineWidth: 1.6,
  });
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-6, -2);
  ctx.lineTo(6, -2);
  ctx.moveTo(-6, 2);
  ctx.lineTo(4, 2);
  ctx.stroke();
  ctx.restore();
}

function drawPottedPlant(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale = 1): void {
  drawOvalShadow(ctx, cx, cy + 12 * scale, 18 * scale, 8 * scale, 0.28);
  inkCircle(ctx, cx, cy + 3 * scale, 12 * scale, {
    fill: '#b45309',
    stroke: INK,
    lineWidth: 2.4,
  });
  const leaves = [
    [-11, -7, '#16a34a'],
    [11, -6, '#15803d'],
    [0, -14, '#22c55e'],
    [-6, 4, '#4ade80'],
    [7, 4, '#22c55e'],
  ] as const;
  for (const [lx, ly, col] of leaves) {
    inkCircle(ctx, cx + lx * scale, cy + ly * scale, 8 * scale, {
      fill: col,
      stroke: INK,
      lineWidth: 2,
    });
  }
}

export function createBackdropCache(): OfficeBackdropCache {
  const worldW = OFFICE_BOUNDS.maxX - OFFICE_BOUNDS.minX;
  const worldH = OFFICE_BOUNDS.maxZ - OFFICE_BOUNDS.minZ;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round((worldW + PAD_M * 2) * PX_PER_M);
  canvas.height = Math.round((worldH + PAD_M * 2) * PX_PER_M);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not acquire 2D backdrop canvas context');
  }

  // Outer industrial charcoal frame (ONI cutaway look)
  const ox = worldToLocalX(OFFICE_BOUNDS.minX);
  const oy = worldToLocalY(OFFICE_BOUNDS.minZ);
  const ow = worldW * PX_PER_M;
  const oh = worldH * PX_PER_M;

  ctx.fillStyle = '#14171f';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle exterior blueprint hatch around cutout border
  drawHatchLines(ctx, 0, 0, canvas.width, canvas.height, 14, 'rgba(148, 163, 184, 0.06)', 1.5);

  // Cutaway floor base drop shadow
  inkRoundRect(ctx, ox - 12, oy - 12, ow + 24, oh + 24, 18, {
    fill: '#1e2430',
    stroke: '#090b10',
    lineWidth: 5,
  });

  // 1. Zone floor treatments
  for (const zone of OFFICE_ZONES) {
    const zx = worldToLocalX(zone.minX);
    const zy = worldToLocalY(zone.minZ);
    const zw = (zone.maxX - zone.minX) * PX_PER_M;
    const zh = (zone.maxZ - zone.minZ) * PX_PER_M;

    if (zone.id === 'zone_cubicles') {
      fillCheckerFloor(ctx, zx, zy, zw, zh, 48, '#f5ecd9', '#efe2c7', 'rgba(146, 118, 82, 0.16)');
      // Warm sunlit band near top wall
      drawHatchLines(ctx, zx, zy, zw, 34, 10, 'rgba(180, 140, 90, 0.12)', 1.4);
    } else if (zone.id === 'zone_toilet') {
      fillCheckerFloor(ctx, zx, zy, zw, zh, 32, '#dbeafe', '#bfdbfe', 'rgba(30, 64, 175, 0.16)');
      // Subtle floor puddle sheen near stall
      ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
      ctx.beginPath();
      ctx.ellipse(worldToLocalX(-6.0), worldToLocalY(4.9), 34, 18, 0.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (zone.id === 'zone_pantry') {
      fillCheckerFloor(ctx, zx, zy, zw, zh, 36, '#fef3c7', '#fde68a', 'rgba(180, 83, 9, 0.18)');
      // Cozy woven rug in middle of pantry
      inkRoundRect(
        ctx,
        worldToLocalX(-2.5),
        worldToLocalY(3.1),
        2.9 * PX_PER_M,
        1.7 * PX_PER_M,
        12,
        {
          fill: '#fca5a5',
          stroke: INK,
          lineWidth: 2.2,
          highlight: 'rgba(255,255,255,0.2)',
        }
      );
      inkRoundRect(
        ctx,
        worldToLocalX(-2.25),
        worldToLocalY(3.32),
        2.4 * PX_PER_M,
        1.25 * PX_PER_M,
        8,
        {
          fill: '#fed7aa',
          stroke: '#b91c1c',
          lineWidth: 1.8,
        }
      );
    } else if (zone.id === 'zone_server') {
      fillCheckerFloor(ctx, zx, zy, zw, zh, 36, '#132a33', '#16323c', 'rgba(45, 212, 191, 0.15)');
      // Raised metal conduit plate under Pro desk
      inkRoundRect(
        ctx,
        worldToLocalX(4.4),
        worldToLocalY(-5.6),
        4.2 * PX_PER_M,
        3.2 * PX_PER_M,
        10,
        {
          fill: '#1e293b',
          stroke: '#0f172a',
          lineWidth: 2.6,
        }
      );
    } else if (zone.id === 'zone_elevator') {
      fillCheckerFloor(ctx, zx, zy, zw, zh, 44, '#e2e8f0', '#cbd5e1', 'rgba(51, 65, 85, 0.18)');
      // Elevator warning threshold mat
      drawHazardStripes(
        ctx,
        worldToLocalX(5.2),
        worldToLocalY(2.3),
        4.3 * PX_PER_M,
        0.55 * PX_PER_M,
        14,
        '#facc15',
        '#1e293b'
      );
      inkRoundRect(
        ctx,
        worldToLocalX(5.2),
        worldToLocalY(2.3),
        4.3 * PX_PER_M,
        0.55 * PX_PER_M,
        2,
        { stroke: INK, lineWidth: 2.4 }
      );
    }
  }

  // 2. Decorative room props baked into the floor / walls
  // Cubicle props: noticeboards, clock, scattered papers, potted plant
  drawWallPoster(ctx, worldToLocalX(-8.2), worldToLocalY(-6.55), 54, 24, '#fef08a', 'KPI ↑↑');
  drawWallPoster(ctx, worldToLocalX(-4.6), worldToLocalY(-6.55), 64, 24, '#fecaca', 'NO SLACK');
  drawWallPoster(ctx, worldToLocalX(-0.8), worldToLocalY(-6.55), 58, 24, '#bbf7d0', 'OKR 2.0');

  // Scattered papers around cubicles
  drawScatteredPaper(ctx, worldToLocalX(-5.0), worldToLocalY(-3.1), 0.28);
  drawScatteredPaper(ctx, worldToLocalX(-4.7), worldToLocalY(-2.8), -0.42);
  drawScatteredPaper(ctx, worldToLocalX(-8.9), worldToLocalY(-1.9), 0.15);
  drawScatteredPaper(ctx, worldToLocalX(-1.1), worldToLocalY(-2.4), -0.2);

  // Toilet props: washbasin sink counter against left wall + wet footprints
  inkRoundRect(ctx, worldToLocalX(-9.6), worldToLocalY(2.5), 44, 90, 8, {
    fill: '#f8fafc',
    stroke: INK,
    lineWidth: 2.6,
  });
  inkCircle(ctx, worldToLocalX(-9.3), worldToLocalY(3.1), 13, {
    fill: '#bae6fd',
    stroke: INK,
    lineWidth: 2,
  });

  // Pantry props: refrigerator & counter
  inkRoundRect(ctx, worldToLocalX(-3.6), worldToLocalY(2.3), 56, 44, 6, {
    fill: '#e2e8f0',
    stroke: INK,
    lineWidth: 2.6,
    highlight: '#ffffff',
  });
  drawWallPoster(ctx, worldToLocalX(-0.8), worldToLocalY(2.32), 62, 20, '#fed7aa', 'FREE TEA');

  // Server room racks along top & right walls
  for (const rx of [3.0, 4.4, 8.6]) {
    inkRoundRect(ctx, worldToLocalX(rx), worldToLocalY(-6.6), 64, 46, 6, {
      fill: '#0f172a',
      stroke: INK,
      lineWidth: 2.8,
    });
    // Rack bay slats
    for (let row = 0; row < 3; row++) {
      ctx.fillStyle = row === 1 ? '#14b8a6' : '#334155';
      ctx.fillRect(worldToLocalX(rx) + 8, worldToLocalY(-6.6) + 8 + row * 11, 48, 6);
    }
  }

  // Elevator lobby plant & waiting bench
  drawPottedPlant(ctx, worldToLocalX(3.0), worldToLocalY(6.1), 1.15);
  drawPottedPlant(ctx, worldToLocalX(1.2), worldToLocalY(-5.9), 0.95);
  inkRoundRect(ctx, worldToLocalX(2.6), worldToLocalY(1.2), 110, 32, 7, {
    fill: '#d97706',
    stroke: INK,
    lineWidth: 2.6,
    highlight: 'rgba(255,255,255,0.22)',
  });

  // 3. Static base sheaths of floor cables (live pulses ride on top in WorldRenderer)
  for (const route of CABLE_ROUTES) {
    const [x0, z0, cx1, cz1, cx2, cz2, x1, z1] = route.pts;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 8.5;
    ctx.beginPath();
    ctx.moveTo(worldToLocalX(x0), worldToLocalY(z0));
    ctx.bezierCurveTo(
      worldToLocalX(cx1),
      worldToLocalY(cz1),
      worldToLocalX(cx2),
      worldToLocalY(cz2),
      worldToLocalX(x1),
      worldToLocalY(z1)
    );
    ctx.stroke();

    ctx.strokeStyle = route.color;
    ctx.lineWidth = 4.2;
    ctx.stroke();
    ctx.restore();
  }

  // 4. Cutaway Interior Walls with generous doorways
  // Cubicles <-> Toilet/Pantry at z = 2 (openings around x = -5.5 and x = -1.2)
  drawWallSegment(ctx, -10, 2, -7.2, 2);
  drawWallSegment(ctx, -4.6, 2, -3.4, 2);
  drawWallSegment(ctx, 0.2, 2, 2, 2);

  // Toilet <-> Pantry divider at x = -4 (opening near z = 3.2)
  drawWallSegment(ctx, -4, 4.4, -4, 7);

  // West Half <-> East Half divider at x = 2 (doorways into server & lobby)
  drawWallSegment(ctx, 2, -7, 2, -4.4);
  drawWallSegment(ctx, 2, -1.6, 2, 2.0);
  drawWallSegment(ctx, 2, 4.8, 2, 7);

  // Server <-> Elevator divider at z = 0 (open central passage)
  drawWallSegment(ctx, 2, 0, 5.2, 0);
  drawWallSegment(ctx, 8.2, 0, 10, 0);

  // Outer thick cutaway perimeter wall + corner rivets
  drawWallSegment(ctx, -10, -7, 10, -7, 18);
  drawWallSegment(ctx, -10, 7, 10, 7, 18);
  drawWallSegment(ctx, -10, -7, -10, 7, 18);
  drawWallSegment(ctx, 10, -7, 10, 7, 18);

  const cornerCoords: Array<[number, number]> = [
    [-10, -7],
    [10, -7],
    [-10, 7],
    [10, 7],
    [2, -7],
    [2, 7],
    [-10, 2],
    [10, 0],
  ];
  for (const [rx, rz] of cornerCoords) {
    inkCircle(ctx, worldToLocalX(rx), worldToLocalY(rz), 6, {
      fill: '#94a3b8',
      stroke: INK,
      lineWidth: 2,
    });
  }

  // Room title tags stamped subtly in corners like ONI room overlay labels
  const roomTags: Array<{ x: number; z: number; title: string; bg: string }> = [
    { x: -9.5, z: -6.45, title: 'CUBICLES 工位区', bg: '#fef3c7' },
    { x: -9.5, z: 6.45, title: 'WC 摸鱼厕所', bg: '#e0f2fe' },
    { x: -3.5, z: 6.45, title: 'PANTRY 茶水间', bg: '#fed7aa' },
    { x: 2.5, z: -6.45, title: 'SERVER 算力机房', bg: '#ccfbf1' },
    { x: 2.5, z: 6.45, title: 'LOBBY 18:00电梯', bg: '#f1f5f9' },
  ];
  for (const tag of roomTags) {
    const tx = worldToLocalX(tag.x);
    const ty = worldToLocalY(tag.z);
    inkRoundRect(ctx, tx, ty - 11, 128, 22, 6, {
      fill: tag.bg,
      stroke: INK,
      lineWidth: 2,
    });
    ctx.fillStyle = INK;
    ctx.font = 'bold 11px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tag.title, tx + 64, ty);
  }

  return {
    canvas,
    pxPerM: PX_PER_M,
    padM: PAD_M,
    cableRoutes: CABLE_ROUTES,
  };
}
