import { OFFICE_BOUNDS } from '../core/mapLayout.ts';
import type { MatchState, SceneObjectState, WorldPickup, WorldZone } from '../core/stateTypes.ts';
import { getItemOrThrow } from '../data/registry.ts';
import { drawBoss, drawWorker } from './characterPainter.ts';
import { drawItemCanvas } from './comicIcons.ts';
import {
  INK,
  drawOvalShadow,
  drawRadialGlow,
  inkCircle,
  inkRoundRect,
} from './inkPrimitives.ts';
import { getItemArtIconKey, getLoadedArtImage, preloadArtAssets } from './spriteAtlas.ts';

interface DepthItem {
  sortZ: number;
  draw: () => void;
}

// 4 normalized interior corners of the painted cutaway floor inside public/assets/art/office_map_bg.png
const MAP_CORNERS = {
  tl: { u: 0.195, v: 0.205 },
  tr: { u: 0.805, v: 0.205 },
  bl: { u: 0.08, v: 0.88 },
  br: { u: 0.92, v: 0.88 },
} as const;

export class WorldRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private cssWidth = 1280;
  private cssHeight = 720;
  private dpr = 1;
  private mapDrawRect = { x: 0, y: 0, w: 1280, h: 720 };
  private pxPerM = 56;
  private shakeRemainingSec = 0;
  private shakeX = 0;
  private shakeY = 0;
  private elapsedSec = 0;
  private readonly resizeObserver: ResizeObserver | null = null;
  private readonly onWindowResize = (): void => this.resize();

  constructor(canvas: HTMLCanvasElement, _initialState: MatchState) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable');
    }
    this.ctx = ctx;
    preloadArtAssets();

    this.resize();
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(canvas);
    }
    window.addEventListener('resize', this.onWindowResize);
  }

  resetMatch(_state: MatchState): void {
    this.shakeRemainingSec = 0;
    this.shakeX = 0;
    this.shakeY = 0;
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

    // Fit 16:9 cutaway office illustration cleanly inside viewport while filling width nicely
    const targetAspect = 16 / 9;
    const viewAspect = this.cssWidth / this.cssHeight;
    let drawW: number;
    let drawH: number;
    if (viewAspect >= targetAspect) {
      drawH = this.cssHeight;
      drawW = drawH * targetAspect;
    } else {
      drawW = this.cssWidth;
      drawH = drawW / targetAspect;
    }

    this.mapDrawRect = {
      x: (this.cssWidth - drawW) * 0.5,
      y: (this.cssHeight - drawH) * 0.5,
      w: drawW,
      h: drawH,
    };
    this.pxPerM = (drawW * 0.72) / (OFFICE_BOUNDS.maxX - OFFICE_BOUNDS.minX);
  }

  /** Bilinear perspective projection from 2D world coordinates onto the 2.5D angled painted map */
  private toScreen = (wx: number, wy: number, wz: number): { x: number; y: number } => {
    const nx = Math.max(
      -0.02,
      Math.min(1.02, (wx - OFFICE_BOUNDS.minX) / (OFFICE_BOUNDS.maxX - OFFICE_BOUNDS.minX))
    );
    const nz = Math.max(
      -0.02,
      Math.min(1.02, (wz - OFFICE_BOUNDS.minZ) / (OFFICE_BOUNDS.maxZ - OFFICE_BOUNDS.minZ))
    );

    const topU = MAP_CORNERS.tl.u + (MAP_CORNERS.tr.u - MAP_CORNERS.tl.u) * nx;
    const botU = MAP_CORNERS.bl.u + (MAP_CORNERS.br.u - MAP_CORNERS.bl.u) * nx;
    const u = topU + (botU - topU) * nz;

    const leftV = MAP_CORNERS.tl.v + (MAP_CORNERS.bl.v - MAP_CORNERS.tl.v) * nz;
    const rightV = MAP_CORNERS.tr.v + (MAP_CORNERS.br.v - MAP_CORNERS.tr.v) * nz;
    const v = leftV + (rightV - leftV) * nx;

    return {
      x: this.mapDrawRect.x + u * this.mapDrawRect.w + this.shakeX,
      y: this.mapDrawRect.y + v * this.mapDrawRect.h - wy * this.pxPerM * 0.72 + this.shakeY,
    };
  };

  projectToScreen(x: number, y: number, z: number): { x: number; y: number; visible: boolean } {
    const p = this.toScreen(x, y, z);
    const visible =
      p.x >= -60 && p.x <= this.cssWidth + 60 && p.y >= -60 && p.y <= this.cssHeight + 60;
    return { x: p.x, y: p.y, visible };
  }

  sync(state: MatchState, dt: number): void {
    const clampedDt = Math.min(0.1, Math.max(0, dt));
    this.elapsedSec += clampedDt;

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

    // Match the dark slate outer void of office_map_bg.png
    ctx.fillStyle = '#1b222a';
    ctx.fillRect(0, 0, this.cssWidth, this.cssHeight);

    const mapBg = getLoadedArtImage('office_map_bg');
    if (mapBg) {
      ctx.drawImage(
        mapBg,
        this.mapDrawRect.x + this.shakeX,
        this.mapDrawRect.y + this.shakeY,
        this.mapDrawRect.w,
        this.mapDrawRect.h
      );
    }

    // World traps & team zones
    for (const zone of state.zones) {
      this.drawWorldZone(ctx, zone);
    }

    // Subtle live ambient sparkles on server cables
    this.drawServerCableSparks(ctx, state);

    // Dynamic interactive state badges ONLY (furniture itself comes from office_map_bg.png)
    for (const obj of state.sceneObjects) {
      this.drawSceneObjectOverlay(ctx, obj);
    }

    // Depth-sorted ground pickups, workers, and boss
    const drawables: DepthItem[] = [];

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

    // Crimson overheat / boss aggro vignette
    const player = state.actors.find((a) => a.isPlayer);
    const bossEnraged = state.boss.enragedTimerSec > 0 || state.boss.aggroTargetId !== null;
    if ((player && player.heat >= 72) || bossEnraged) {
      const pulse = 0.16 + Math.abs(Math.sin(this.elapsedSec * 4.5)) * 0.14;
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

  private drawServerCableSparks(ctx: CanvasRenderingContext2D, state: MatchState): void {
    const proCutOffline = state.sceneObjects.some(
      (o) => o.kind === 'pro_desk' && o.state === 'cut_offline'
    );
    const color = proCutOffline ? '#ef4444' : '#4ade80';
    // Animate tiny token energy dots along the top-right server room floor area
    for (let i = 0; i < 3; i++) {
      const t = (this.elapsedSec * 0.55 + i * 0.33) % 1;
      const wx = 3.8 + t * 3.0;
      const wz = -4.8 + Math.sin(t * Math.PI * 2 + i) * 0.8;
      const p = this.toScreen(wx, 0, wz);
      inkCircle(ctx, p.x, p.y, 3.6, { fill: color, stroke: INK, lineWidth: 1.4 });
    }
  }

  private drawWorldZone(ctx: CanvasRenderingContext2D, zone: WorldZone): void {
    const pos = this.toScreen(zone.position.x, 0, zone.position.z);
    const r = zone.radius * this.pxPerM;

    if (zone.kind === 'wet_floor') {
      ctx.save();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y, r, r * 0.58, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      const signImg = getLoadedArtImage('icon_wet_floor_sign');
      if (signImg) {
        const size = Math.max(26, this.pxPerM * 0.65);
        ctx.drawImage(signImg, pos.x - size / 2, pos.y - size * 0.85, size, size);
      }
      return;
    }

    if (zone.kind === 'trap_coffee') {
      ctx.save();
      ctx.fillStyle = 'rgba(120, 53, 15, 0.22)';
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y, r, r * 0.58, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      const cupImg = getLoadedArtImage('icon_coffee_cup');
      if (cupImg) {
        const size = Math.max(24, this.pxPerM * 0.58);
        ctx.drawImage(cupImg, pos.x - size / 2, pos.y - size * 0.78, size, size);
      }
      return;
    }

    ctx.save();
    ctx.fillStyle = 'rgba(251, 113, 133, 0.16)';
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y, r, r * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    this.drawOverlayPill(ctx, pos.x, pos.y - r * 0.55, '🧋 拼好茶', '#fff1f2');
  }

  private drawPickup(ctx: CanvasRenderingContext2D, pickup: WorldPickup): void {
    const pos = this.toScreen(pickup.position.x, 0.18, pickup.position.z);
    const bob = Math.sin(this.elapsedSec * 3.5 + pickup.position.x) * 3;
    const item = getItemOrThrow(pickup.itemId);
    const iconKey = getItemArtIconKey(pickup.itemId);
    const sprite = iconKey ? getLoadedArtImage(iconKey) : null;

    if (sprite) {
      const size = Math.max(26, this.pxPerM * 0.62);
      drawOvalShadow(ctx, pos.x, pos.y + size * 0.36, size * 0.42, size * 0.16, 0.32);
      const aspect = sprite.naturalWidth / sprite.naturalHeight;
      const w = size * aspect;
      ctx.drawImage(sprite, pos.x - w / 2, pos.y - size / 2 + bob, w, size);
      return;
    }

    const radius = Math.max(13, this.pxPerM * 0.25);
    drawItemCanvas(ctx, pickup.itemId, pos.x, pos.y, radius, item.fallbackColor, this.elapsedSec);
  }

  private drawSceneObjectOverlay(ctx: CanvasRenderingContext2D, obj: SceneObjectState): void {
    const pos = this.toScreen(obj.position.x, 0, obj.position.z);

    if (obj.kind === 'toilet_stall') {
      if (obj.state === 'locked') {
        const lockImg = getLoadedArtImage('icon_toilet_lock');
        if (lockImg) {
          ctx.drawImage(lockImg, pos.x - 14, pos.y - 54, 28, 34);
        }
        this.drawOverlayPill(ctx, pos.x, pos.y - 68, 'LOCKED', '#fecaca');
      } else if (obj.state === 'fake_broken') {
        this.drawOverlayPill(ctx, pos.x, pos.y - 58, '⚠️ 故障牌', '#fef08a');
      } else if (obj.state === 'occupied') {
        this.drawOverlayPill(ctx, pos.x, pos.y - 58, '摸鱼占坑中', '#fca5a5');
      }
      return;
    }

    if (obj.kind === 'pro_desk') {
      if (obj.state === 'cut_offline') {
        this.drawOverlayPill(ctx, pos.x, pos.y - 46, '✂️ 429 断网', '#fecaca');
      } else {
        drawRadialGlow(ctx, pos.x, pos.y - 16, 6, this.pxPerM * 1.4, 'rgba(74, 222, 128, 0.25)');
      }
      return;
    }

    if (obj.kind === 'elevator') {
      const cap = obj.capacity ?? 3;
      const boarded = obj.boardedIds?.length ?? 0;
      if (obj.state === 'countdown_open' || obj.state === 'fast_closing') {
        drawRadialGlow(ctx, pos.x, pos.y - 20, 8, this.pxPerM * 2.2, 'rgba(34, 197, 94, 0.34)');
        this.drawOverlayPill(
          ctx,
          pos.x,
          pos.y - 76,
          obj.state === 'fast_closing' ? `🚨 急关门 [${boarded}/${cap}]` : `🟢 电梯开门 [${boarded}/${cap}]`,
          obj.state === 'fast_closing' ? '#fecaca' : '#bbf7d0'
        );
      } else if (obj.state === 'departed') {
        this.drawOverlayPill(ctx, pos.x, pos.y - 72, '🚪 18:00 已走', '#e2e8f0');
      }
    }
  }

  private drawOverlayPill(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    text: string,
    bgColor: string
  ): void {
    ctx.save();
    ctx.font = '900 11px "Segoe UI", sans-serif';
    const w = Math.max(58, ctx.measureText(text).width + 14);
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
