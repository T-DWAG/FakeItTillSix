import { OFFICE_BOUNDS } from '../core/mapLayout.ts';
import type { MatchState, SceneObjectState, WorldPickup, WorldZone } from '../core/stateTypes.ts';
import { getItemOrThrow } from '../data/registry.ts';
import { drawBoss, drawWorker } from './characterPainter.ts';
import { drawItemCanvas } from './comicIcons.ts';
import {
  INK,
  drawHazardStripes,
  drawOvalShadow,
  drawRadialGlow,
  inkCircle,
  inkEllipse,
  inkRoundRect,
} from './inkPrimitives.ts';
import {
  CABLE_ROUTES,
  createBackdropCache,
  type OfficeBackdropCache,
} from './officeBackdrop.ts';

interface DepthItem {
  sortZ: number;
  draw: () => void;
}

function cubicBezierPoint(
  p0: number,
  p1: number,
  p2: number,
  p3: number,
  t: number
): number {
  const mt = 1 - t;
  return mt * mt * mt * p0 + 3 * mt * mt * t * p1 + 3 * mt * t * t * p2 + t * t * t * p3;
}

export class WorldRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly backdrop: OfficeBackdropCache;
  private cssWidth = 1280;
  private cssHeight = 720;
  private dpr = 1;
  private pxPerM = 58;
  private camX = 0;
  private camZ = 0;
  private shakeRemainingSec = 0;
  private shakeX = 0;
  private shakeY = 0;
  private elapsedSec = 0;
  private readonly resizeObserver: ResizeObserver | null = null;
  private readonly onWindowResize = (): void => this.resize();

  constructor(canvas: HTMLCanvasElement, initialState: MatchState) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable');
    }
    this.ctx = ctx;
    this.backdrop = createBackdropCache();

    const player = initialState.actors.find((a) => a.isPlayer) ?? initialState.actors[0];
    if (player) {
      this.camX = player.position.x * 0.5;
      this.camZ = player.position.z * 0.5;
    }

    this.resize();
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(canvas);
    }
    window.addEventListener('resize', this.onWindowResize);
  }

  resetMatch(state: MatchState): void {
    this.shakeRemainingSec = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    const player = state.actors.find((a) => a.isPlayer) ?? state.actors[0];
    if (player) {
      this.camX = player.position.x * 0.45;
      this.camZ = player.position.z * 0.45;
    } else {
      this.camX = 0;
      this.camZ = 0;
    }
  }

  triggerShake(durationSec = 0.28): void {
    this.shakeRemainingSec = Math.max(this.shakeRemainingSec, durationSec);
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    this.cssWidth = Math.max(320, rect.width || window.innerWidth || 1280);
    this.cssHeight = Math.max(240, rect.height || window.innerHeight || 720);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.round(this.cssWidth * this.dpr);
    this.canvas.height = Math.round(this.cssHeight * this.dpr);

    const fitW = this.cssWidth / 19.8;
    const fitH = this.cssHeight / 12.0;
    this.pxPerM = Math.max(38, Math.min(78, Math.max(fitW, fitH)));
  }

  projectToScreen(x: number, y: number, z: number): { x: number; y: number; visible: boolean } {
    const sx = this.cssWidth * 0.5 + (x - this.camX) * this.pxPerM + this.shakeX;
    const sy =
      this.cssHeight * 0.5 +
      (z - this.camZ) * this.pxPerM -
      y * this.pxPerM * 0.72 +
      this.shakeY;
    const visible =
      sx >= -80 && sx <= this.cssWidth + 80 && sy >= -80 && sy <= this.cssHeight + 80;
    return { x: sx, y: sy, visible };
  }

  private toScreen = (wx: number, wy: number, wz: number): { x: number; y: number } => {
    return {
      x: this.cssWidth * 0.5 + (wx - this.camX) * this.pxPerM + this.shakeX,
      y:
        this.cssHeight * 0.5 +
        (wz - this.camZ) * this.pxPerM -
        wy * this.pxPerM * 0.72 +
        this.shakeY,
    };
  };

  sync(state: MatchState, dt: number): void {
    const clampedDt = Math.min(0.1, Math.max(0, dt));
    this.elapsedSec += clampedDt;

    const player = state.actors.find((a) => a.isPlayer) ?? state.actors[0];
    if (player) {
      const halfViewW = (this.cssWidth * 0.5) / this.pxPerM;
      const halfViewH = (this.cssHeight * 0.5) / this.pxPerM;
      const maxOffX = Math.max(
        0,
        (OFFICE_BOUNDS.maxX - OFFICE_BOUNDS.minX) * 0.5 + 1.0 - halfViewW
      );
      const maxOffZ = Math.max(
        0,
        (OFFICE_BOUNDS.maxZ - OFFICE_BOUNDS.minZ) * 0.5 + 1.0 - halfViewH
      );
      const targetX = Math.max(-maxOffX, Math.min(maxOffX, player.position.x * 0.78));
      const targetZ = Math.max(-maxOffZ, Math.min(maxOffZ, player.position.z * 0.78));
      const follow = 1 - Math.exp(-clampedDt * 6.5);
      this.camX += (targetX - this.camX) * follow;
      this.camZ += (targetZ - this.camZ) * follow;
    }

    if (this.shakeRemainingSec > 0) {
      this.shakeRemainingSec = Math.max(0, this.shakeRemainingSec - clampedDt);
      const amp = 7 * Math.min(1, this.shakeRemainingSec * 3.5);
      this.shakeX = (Math.random() - 0.5) * 2 * amp;
      this.shakeY = (Math.random() - 0.5) * 2 * amp;
    } else {
      this.shakeX = 0;
      this.shakeY = 0;
    }

    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // 1. Dark ONI cutaway void
    ctx.fillStyle = '#0e1117';
    ctx.fillRect(0, 0, this.cssWidth, this.cssHeight);

    // 2. Cached 2D office floor/walls/clutter backdrop
    const origin = this.toScreen(
      OFFICE_BOUNDS.minX - this.backdrop.padM,
      0,
      OFFICE_BOUNDS.minZ - this.backdrop.padM
    );
    const drawW = (this.backdrop.canvas.width / this.backdrop.pxPerM) * this.pxPerM;
    const drawH = (this.backdrop.canvas.height / this.backdrop.pxPerM) * this.pxPerM;
    ctx.drawImage(this.backdrop.canvas, origin.x, origin.y, drawW, drawH);

    // 3. Live animated cable packets & ground trap/group-buy zones
    const proCutOffline = state.sceneObjects.some(
      (o) => o.kind === 'pro_desk' && o.state === 'cut_offline'
    );
    this.drawAnimatedCablePulses(ctx, proCutOffline);
    for (const zone of state.zones) {
      this.drawWorldZone(ctx, zone);
    }

    // 4. Depth-sorted scene objects, ground pickups, workers, and boss
    const drawables: DepthItem[] = [];

    for (const obj of state.sceneObjects) {
      drawables.push({
        sortZ: obj.position.z,
        draw: () => this.drawSceneObject(ctx, obj),
      });
    }

    for (const pickup of state.pickups) {
      drawables.push({
        sortZ: pickup.position.z + 0.05,
        draw: () => this.drawPickup(ctx, pickup),
      });
    }

    for (const actor of state.actors) {
      if (actor.escaped) continue;
      drawables.push({
        sortZ: actor.position.z + 0.12,
        draw: () => drawWorker(ctx, actor, this.elapsedSec, this.pxPerM, this.toScreen),
      });
    }

    drawables.push({
      sortZ: state.boss.position.z + 0.15,
      draw: () => drawBoss(ctx, state.boss, this.elapsedSec, this.pxPerM, this.toScreen),
    });

    drawables.sort((a, b) => a.sortZ - b.sortZ);
    for (const item of drawables) {
      item.draw();
    }

    // 5. Atmospheric ONI lighting glows & stress/alert heatwave edge
    const proPos = this.toScreen(6.4, 0, -4.0);
    if (!proCutOffline) {
      drawRadialGlow(
        ctx,
        proPos.x,
        proPos.y - 18,
        8,
        this.pxPerM * 2.5,
        'rgba(250, 204, 21, 0.22)'
      );
    }

    const elevObj = state.sceneObjects.find((o) => o.kind === 'elevator');
    if (elevObj && (elevObj.state === 'countdown_open' || elevObj.state === 'fast_closing')) {
      const ep = this.toScreen(elevObj.position.x, 0, elevObj.position.z);
      drawRadialGlow(ctx, ep.x, ep.y, 10, this.pxPerM * 2.6, 'rgba(34, 197, 94, 0.24)');
    }

    const bossEnraged = state.boss.enragedTimerSec > 0 || state.boss.aggroTargetId !== null;
    if ((player && player.heat >= 72) || bossEnraged) {
      const pulse = 0.18 + Math.abs(Math.sin(this.elapsedSec * 4.5)) * 0.14;
      const vig = ctx.createRadialGradient(
        this.cssWidth * 0.5,
        this.cssHeight * 0.5,
        Math.min(this.cssWidth, this.cssHeight) * 0.34,
        this.cssWidth * 0.5,
        this.cssHeight * 0.5,
        Math.max(this.cssWidth, this.cssHeight) * 0.72
      );
      vig.addColorStop(0, 'rgba(239, 68, 68, 0)');
      vig.addColorStop(1, `rgba(220, 38, 38, ${pulse.toFixed(2)})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, this.cssWidth, this.cssHeight);
    }

    ctx.restore();
  }

  private drawWorldZone(ctx: CanvasRenderingContext2D, zone: WorldZone): void {
    const pos = this.toScreen(zone.position.x, 0, zone.position.z);
    const r = zone.radius * this.pxPerM;
    const styleMap: Record<WorldZone['kind'], { fill: string; stroke: string; tag: string }> = {
      group_buy: { fill: 'rgba(251, 113, 133, 0.16)', stroke: '#f43f5e', tag: '🧋 拼好茶' },
      trap_coffee: { fill: 'rgba(120, 53, 15, 0.18)', stroke: '#78350f', tag: '☕ 喷射冰美式' },
      wet_floor: { fill: 'rgba(56, 189, 248, 0.22)', stroke: '#0284c7', tag: '💧 小心地滑' },
    };
    const st = styleMap[zone.kind];
    ctx.save();
    ctx.fillStyle = st.fill;
    ctx.strokeStyle = st.stroke;
    ctx.lineWidth = 2.4;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y, r, r * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    this.drawObjectTag(ctx, pos.x, pos.y - r * 0.65, st.tag, '#fffbeb');
  }

  private drawAnimatedCablePulses(ctx: CanvasRenderingContext2D, cutOffline: boolean): void {
    for (let idx = 0; idx < CABLE_ROUTES.length; idx++) {
      const route = CABLE_ROUTES[idx];
      if (!route) continue;
      const [x0, z0, cx1, cz1, cx2, cz2, x1, z1] = route.pts;
      const p0 = this.toScreen(x0, 0, z0);
      const c1 = this.toScreen(cx1, 0, cz1);
      const c2 = this.toScreen(cx2, 0, cz2);
      const p1 = this.toScreen(x1, 0, z1);

      const packetColor = cutOffline ? '#ef4444' : route.isErrorLine ? '#f97316' : '#5eead4';
      const speed = cutOffline ? 0.3 : 0.65;
      for (let k = 0; k < 2; k++) {
        const t = (this.elapsedSec * speed + idx * 0.23 + k * 0.5) % 1;
        const px = cubicBezierPoint(p0.x, c1.x, c2.x, p1.x, t);
        const py = cubicBezierPoint(p0.y, c1.y, c2.y, p1.y, t);
        inkCircle(ctx, px, py, 4.5, {
          fill: packetColor,
          stroke: INK,
          lineWidth: 1.6,
        });
      }
    }
  }

  private drawPickup(ctx: CanvasRenderingContext2D, pickup: WorldPickup): void {
    const pos = this.toScreen(pickup.position.x, 0.22, pickup.position.z);
    const item = getItemOrThrow(pickup.itemId);
    const radius = Math.max(13, this.pxPerM * 0.26);
    drawItemCanvas(ctx, pickup.itemId, pos.x, pos.y, radius, item.fallbackColor, this.elapsedSec);
  }

  private drawSceneObject(ctx: CanvasRenderingContext2D, obj: SceneObjectState): void {
    const pos = this.toScreen(obj.position.x, 0, obj.position.z);
    const s = this.pxPerM / 48;

    switch (obj.kind) {
      case 'workstation': {
        drawOvalShadow(ctx, pos.x, pos.y + 8 * s, 40 * s, 14 * s, 0.24);
        inkCircle(ctx, pos.x, pos.y + 14 * s, 12 * s, {
          fill: '#475569',
          stroke: INK,
          lineWidth: 2.4,
        });
        inkRoundRect(ctx, pos.x - 11 * s, pos.y + 16 * s, 22 * s, 9 * s, 4, {
          fill: '#334155',
          stroke: INK,
          lineWidth: 2.2,
        });
        inkRoundRect(ctx, pos.x - 36 * s, pos.y - 16 * s, 72 * s, 30 * s, 6 * s, {
          fill: '#e2c290',
          stroke: INK,
          lineWidth: 2.8,
          shadowShade: '#c69e63',
        });
        inkRoundRect(ctx, pos.x - 19 * s, pos.y - 34 * s, 38 * s, 23 * s, 4 * s, {
          fill: '#1e293b',
          stroke: INK,
          lineWidth: 2.6,
        });
        inkRoundRect(ctx, pos.x - 15 * s, pos.y - 30 * s, 30 * s, 15 * s, 2 * s, {
          fill: '#0f172a',
          stroke: INK,
          lineWidth: 1.5,
        });
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(pos.x - 12 * s, pos.y - 26 * s, 18 * s, 2.5 * s);
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(pos.x - 12 * s, pos.y - 21 * s, 22 * s, 2.5 * s);
        inkRoundRect(ctx, pos.x - 13 * s, pos.y - 6 * s, 26 * s, 7 * s, 2, {
          fill: '#f1f5f9',
          stroke: INK,
          lineWidth: 1.8,
        });
        inkCircle(ctx, pos.x + 24 * s, pos.y - 4 * s, 4.5 * s, {
          fill: '#f97316',
          stroke: INK,
          lineWidth: 1.8,
        });
        break;
      }

      case 'toilet_stall': {
        const shakeX = obj.state === 'occupied' ? Math.sin(this.elapsedSec * 22) * 2.2 : 0;
        drawOvalShadow(ctx, pos.x, pos.y + 10 * s, 38 * s, 16 * s, 0.28);
        inkRoundRect(ctx, pos.x - 32 * s + shakeX, pos.y - 52 * s, 64 * s, 60 * s, 8 * s, {
          fill: '#f8fafc',
          stroke: INK,
          lineWidth: 3,
          shadowShade: '#cbd5e1',
        });
        inkEllipse(ctx, pos.x + shakeX, pos.y - 22 * s, 14 * s, 11 * s, {
          fill: '#ffffff',
          stroke: INK,
          lineWidth: 2.4,
        });
        inkEllipse(ctx, pos.x + shakeX, pos.y - 22 * s, 8 * s, 6 * s, {
          fill: '#7dd3fc',
          stroke: INK,
          lineWidth: 1.8,
        });
        const doorColor =
          obj.state === 'locked'
            ? '#fda4af'
            : obj.state === 'fake_broken'
              ? '#fef08a'
              : obj.state === 'occupied'
                ? '#fca5a5'
                : '#93c5fd';
        inkRoundRect(ctx, pos.x - 24 * s + shakeX, pos.y - 8 * s, 48 * s, 16 * s, 4 * s, {
          fill: doorColor,
          stroke: INK,
          lineWidth: 2.6,
        });

        const badgeText =
          obj.state === 'locked'
            ? '🔒 已上锁'
            : obj.state === 'fake_broken'
              ? '⚠️ 故障牌'
              : obj.state === 'occupied'
                ? '占坑摸鱼中'
                : '🚽 空闲 [E]';
        this.drawObjectTag(ctx, pos.x, pos.y - 62 * s, badgeText, doorColor);
        break;
      }

      case 'coffee_machine': {
        drawOvalShadow(ctx, pos.x, pos.y + 8 * s, 28 * s, 11 * s, 0.28);
        inkRoundRect(ctx, pos.x - 22 * s, pos.y - 44 * s, 44 * s, 50 * s, 7 * s, {
          fill: '#78350f',
          stroke: INK,
          lineWidth: 2.8,
          shadowShade: '#451a03',
        });
        inkRoundRect(ctx, pos.x - 16 * s, pos.y - 37 * s, 32 * s, 18 * s, 4 * s, {
          fill: '#fef3c7',
          stroke: INK,
          lineWidth: 2.2,
        });
        inkCircle(ctx, pos.x + 12 * s, pos.y - 40 * s, 4 * s, {
          fill: obj.state === 'ready' ? '#22c55e' : '#f59e0b',
          stroke: INK,
          lineWidth: 1.8,
        });
        if (obj.state === 'ready') {
          const p = (this.elapsedSec * 1.4) % 1;
          ctx.save();
          ctx.globalAlpha = 1 - p;
          ctx.strokeStyle = '#fffbeb';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(pos.x, pos.y - 48 * s - p * 14 * s);
          ctx.quadraticCurveTo(
            pos.x + 5 * s,
            pos.y - 54 * s - p * 14 * s,
            pos.x - 2 * s,
            pos.y - 61 * s - p * 14 * s
          );
          ctx.stroke();
          ctx.restore();
        }
        this.drawObjectTag(
          ctx,
          pos.x,
          pos.y - 56 * s,
          obj.state === 'ready' ? '☕ 冰美式 [E]' : '⏳ 冲泡冷却',
          obj.state === 'ready' ? '#fde68a' : '#e2e8f0'
        );
        break;
      }

      case 'pro_desk': {
        drawOvalShadow(ctx, pos.x, pos.y + 10 * s, 48 * s, 17 * s, 0.32);
        const offline = obj.state === 'cut_offline';
        inkRoundRect(ctx, pos.x - 42 * s, pos.y - 18 * s, 84 * s, 32 * s, 7 * s, {
          fill: offline ? '#334155' : '#0f766e',
          stroke: INK,
          lineWidth: 3,
        });
        inkRoundRect(ctx, pos.x - 30 * s, pos.y - 46 * s, 60 * s, 30 * s, 6 * s, {
          fill: offline ? '#1e293b' : '#134e4a',
          stroke: offline ? '#ef4444' : '#facc15',
          lineWidth: 3,
        });
        ctx.fillStyle = offline ? '#ef4444' : '#fde047';
        ctx.font = `900 ${Math.round(12 * s)}px "Segoe UI", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(offline ? 'ERR 429' : 'PRO AI', pos.x, pos.y - 31 * s);
        this.drawObjectTag(
          ctx,
          pos.x,
          pos.y - 58 * s,
          offline ? '✂️ 算力断网' : '⚡ PRO 共享机 [E]',
          offline ? '#fecaca' : '#fef08a'
        );
        break;
      }

      case 'elevator': {
        drawOvalShadow(ctx, pos.x, pos.y + 10 * s, 56 * s, 18 * s, 0.28);
        const isOpen = obj.state === 'countdown_open' || obj.state === 'fast_closing';
        const openGap = isOpen ? 18 * s : 1.5 * s;

        drawHazardStripes(
          ctx,
          pos.x - 52 * s,
          pos.y - 68 * s,
          104 * s,
          74 * s,
          10,
          '#facc15',
          '#1e293b'
        );
        inkRoundRect(ctx, pos.x - 52 * s, pos.y - 68 * s, 104 * s, 74 * s, 8 * s, {
          stroke: INK,
          lineWidth: 3.4,
        });

        inkRoundRect(ctx, pos.x - 42 * s, pos.y - 58 * s, 84 * s, 60 * s, 4 * s, {
          fill: isOpen ? '#14532d' : '#0f172a',
          stroke: INK,
          lineWidth: 2.6,
        });

        const leafW = Math.max(8 * s, 40 * s - openGap);
        inkRoundRect(ctx, pos.x - 41 * s, pos.y - 57 * s, leafW, 58 * s, 2, {
          fill: '#94a3b8',
          stroke: INK,
          lineWidth: 2.4,
          highlight: '#cbd5e1',
        });
        inkRoundRect(ctx, pos.x + 41 * s - leafW, pos.y - 57 * s, leafW, 58 * s, 2, {
          fill: '#94a3b8',
          stroke: INK,
          lineWidth: 2.4,
          highlight: '#cbd5e1',
        });

        const cap = obj.capacity ?? 3;
        const boardedCount = obj.boardedIds?.length ?? 0;
        for (let i = 0; i < cap; i++) {
          inkCircle(ctx, pos.x + (i - 1) * 14 * s, pos.y - 76 * s, 5 * s, {
            fill: i < boardedCount ? '#22c55e' : isOpen ? '#fde047' : '#475569',
            stroke: INK,
            lineWidth: 2,
          });
        }

        const label =
          obj.state === 'closed'
            ? '⏳ 18:00 锁定'
            : obj.state === 'fast_closing'
              ? '🚨 急关门！[E]'
              : obj.state === 'departed'
                ? '🚪 已关门'
                : `🟢 撤离 [${boardedCount}/${cap}]`;
        this.drawObjectTag(ctx, pos.x, pos.y - 92 * s, label, isOpen ? '#bbf7d0' : '#e2e8f0');
        break;
      }
    }
  }

  private drawObjectTag(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    text: string,
    bgColor: string
  ): void {
    ctx.save();
    ctx.font = 'bold 11px "Segoe UI", sans-serif';
    const w = Math.max(66, ctx.measureText(text).width + 16);
    inkRoundRect(ctx, cx - w / 2, cy - 10, w, 20, 7, {
      fill: bgColor,
      stroke: INK,
      lineWidth: 2.2,
    });
    ctx.fillStyle = INK;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cx, cy);
    ctx.restore();
  }

  dispose(): void {
    this.resizeObserver?.disconnect();
    window.removeEventListener('resize', this.onWindowResize);
  }
}
