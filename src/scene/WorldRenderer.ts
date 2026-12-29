import type { GameSimulation } from '../core/gameState.ts';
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
import { VfxLayer } from './vfxLayer.ts';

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
  private readonly vfx = new VfxLayer();
  private cssWidth = 1280;
  private cssHeight = 720;
  private dpr = 1;
  private mapDrawRect = { x: 0, y: 0, w: 1869, h: 1051 };
  private mapVirtualW = 1869;
  private mapVirtualH = 1051;
  private pxPerM = 42;
  private shakeRemainingSec = 0;
  private shakeX = 0;
  private shakeY = 0;
  private elapsedSec = 0;
  private unsubBus: (() => void) | null = null;
  private readonly resizeObserver: ResizeObserver | null = null;
  private readonly onWindowResize = (): void => this.resize();

  constructor(canvas: HTMLCanvasElement, initialState: MatchState) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable');
    }
    this.ctx = ctx;
    preloadArtAssets();

    this.resize();
    this.snapCameraToPlayer(initialState);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(canvas);
    }
    window.addEventListener('resize', this.onWindowResize);
  }

  bindSimulation(sim: GameSimulation): void {
    if (this.unsubBus) this.unsubBus();
    this.vfx.clear();
    this.unsubBus = sim.bus.on((ev) => {
      const findActor = (id?: string) => sim.state.actors.find((a) => a.id === id);
      if (ev.type === 'SCENE_STATE_CHANGED') {
        const obj = sim.state.sceneObjects.find((o) => o.id === ev.objectId);
        if (!obj) return;
        if (obj.kind === 'printer' && ev.state === 'cooldown') {
          this.vfx.spawnPaperBurst(obj.position.x, obj.position.z);
        } else if (obj.kind === 'power_breaker' && ev.state === 'cooldown') {
          this.vfx.spawnElectricSurge(obj.position.x, obj.position.z, false);
        } else if ((obj.kind === 'water_cooler' || obj.kind === 'coffee_machine') && ev.state === 'cooldown') {
          this.vfx.spawnWaterSplash(obj.position.x, obj.position.z);
        } else if (obj.kind === 'meeting_board' && ev.state === 'cooldown') {
          this.vfx.spawnGoldSynergyWave(obj.position.x, obj.position.z);
        }
      } else if (ev.type === 'MASK_BROKEN') {
        const a = findActor(ev.actorId);
        if (a) {
          this.vfx.spawnMaskShatter(a.position.x, a.position.z);
          this.vfx.spawnComicBurst(a.position.x, a.position.z, '面具碎裂!', '#fde047');
        }
      } else if (ev.type === 'SABOTAGE_REFLECTED') {
        const d = findActor(ev.defenderId);
        if (d) {
          this.vfx.spawnComicBurst(d.position.x, d.position.z, '黑锅反弹!!', '#4ade80');
        }
      } else if (ev.type === 'ERROR_429') {
        const a = findActor(ev.actorId);
        if (a) {
          this.vfx.spawnElectricSurge(a.position.x, a.position.z, true);
        }
      } else if (ev.type === 'CRAZY_TRIGGERED') {
        const a = findActor(ev.actorId);
        if (a) {
          this.vfx.spawnComicBurst(a.position.x, a.position.z, '老子不干了!!', '#ef4444');
        }
      } else if (ev.type === 'ELEVATOR_OPEN') {
        const elev = sim.state.sceneObjects.find((o) => o.kind === 'elevator');
        if (elev) {
          this.vfx.spawnGoldSynergyWave(elev.position.x, elev.position.z, '🟢 18:00 电梯开门！');
        }
      }
    });
  }

  resetMatch(state: MatchState): void {
    this.shakeRemainingSec = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.vfx.clear();
    this.snapCameraToPlayer(state);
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

    // Zoom ~1.46x so rooms (especially 2-stall restroom & cubicles) feel spacious and readable while camera pans smoothly
    const targetAspect = 16 / 9;
    const baseH = Math.max(this.cssHeight, this.cssWidth / targetAspect);
    this.mapVirtualH = baseH * 1.46;
    this.mapVirtualW = this.mapVirtualH * targetAspect;
    this.mapDrawRect.w = this.mapVirtualW;
    this.mapDrawRect.h = this.mapVirtualH;
    this.pxPerM = (this.mapVirtualW * 0.72) / (OFFICE_BOUNDS.maxX - OFFICE_BOUNDS.minX);
  }

  private worldToUv(wx: number, wz: number): { u: number; v: number } {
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

    return { u, v };
  }

  private getTargetCameraOrigin(state: MatchState): { x: number; y: number } {
    const player = state.actors.find((a) => a.isPlayer) ?? state.actors[0];
    const focus = player ? player.position : { x: 0, z: 0 };
    const { u, v } = this.worldToUv(focus.x, focus.z);

    const targetX = this.cssWidth * 0.5 - u * this.mapVirtualW;
    const targetY = this.cssHeight * 0.5 - v * this.mapVirtualH;
    const minX = Math.min(0, this.cssWidth - this.mapVirtualW);
    const minY = Math.min(0, this.cssHeight - this.mapVirtualH);

    return {
      x: Math.max(minX, Math.min(0, targetX)),
      y: Math.max(minY, Math.min(0, targetY)),
    };
  }

  private snapCameraToPlayer(state: MatchState): void {
    const target = this.getTargetCameraOrigin(state);
    this.mapDrawRect.x = target.x;
    this.mapDrawRect.y = target.y;
  }

  private toScreen = (wx: number, wy: number, wz: number): { x: number; y: number } => {
    const { u, v } = this.worldToUv(wx, wz);
    return {
      x: this.mapDrawRect.x + u * this.mapDrawRect.w + this.shakeX,
      y: this.mapDrawRect.y + v * this.mapDrawRect.h - wy * this.pxPerM * 0.72 + this.shakeY,
    };
  };

  projectToScreen(x: number, y: number, z: number): { x: number; y: number; visible: boolean } {
    const p = this.toScreen(x, y, z);
    const visible =
      p.x >= -80 && p.x <= this.cssWidth + 80 && p.y >= -80 && p.y <= this.cssHeight + 80;
    return { x: p.x, y: p.y, visible };
  }

  sync(state: MatchState, dt: number): void {
    const clampedDt = Math.min(0.1, Math.max(0, dt));
    this.elapsedSec += clampedDt;

    // Smooth camera follow
    const camTarget = this.getTargetCameraOrigin(state);
    const follow = 1 - Math.exp(-clampedDt * 6.5);
    this.mapDrawRect.x += (camTarget.x - this.mapDrawRect.x) * follow;
    this.mapDrawRect.y += (camTarget.y - this.mapDrawRect.y) * follow;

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

    for (const zone of state.zones) {
      this.drawWorldZone(ctx, zone);
    }

    this.drawServerCableSparks(ctx, state);

    for (const obj of state.sceneObjects) {
      this.drawSceneObjectOverlay(ctx, obj);
    }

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

    // Comic VFX bursts, flying papers, electric flashes & water splashes
    this.vfx.updateAndDraw(ctx, clampedDt, this.pxPerM, this.toScreen, this.cssWidth, this.cssHeight);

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
    for (let i = 0; i < 4; i++) {
      const t = (this.elapsedSec * 0.55 + i * 0.25) % 1;
      const wx = 6.2 + t * 5.2;
      const wz = -7.6 + Math.sin(t * Math.PI * 2 + i) * 1.1;
      const p = this.toScreen(wx, 0, wz);
      inkCircle(ctx, p.x, p.y, 4, { fill: color, stroke: INK, lineWidth: 1.5 });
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
        const size = Math.max(26, this.pxPerM * 0.8);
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
        const size = Math.max(24, this.pxPerM * 0.72);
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
    const pos = this.toScreen(pickup.position.x, 0.2, pickup.position.z);
    const bob = Math.sin(this.elapsedSec * 3.5 + pickup.position.x) * 3;
    const item = getItemOrThrow(pickup.itemId);
    const iconKey = getItemArtIconKey(pickup.itemId);
    const sprite = iconKey ? getLoadedArtImage(iconKey) : null;

    if (sprite) {
      const size = Math.max(28, this.pxPerM * 0.85);
      drawOvalShadow(ctx, pos.x, pos.y + size * 0.36, size * 0.42, size * 0.16, 0.32);
      const aspect = sprite.naturalWidth / sprite.naturalHeight;
      const w = size * aspect;
      ctx.drawImage(sprite, pos.x - w / 2, pos.y - size / 2 + bob, w, size);
      return;
    }

    const radius = Math.max(14, this.pxPerM * 0.34);
    drawItemCanvas(ctx, pickup.itemId, pos.x, pos.y, radius, item.fallbackColor, this.elapsedSec);
  }

  private drawSceneObjectOverlay(ctx: CanvasRenderingContext2D, obj: SceneObjectState): void {
    const pos = this.toScreen(obj.position.x, 0, obj.position.z);

    if (obj.kind === 'toilet_stall') {
      if (obj.state === 'locked') {
        const lockImg = getLoadedArtImage('icon_toilet_lock');
        if (lockImg) {
          ctx.drawImage(lockImg, pos.x - 14, pos.y - 52, 28, 34);
        }
        this.drawOverlayPill(ctx, pos.x, pos.y - 66, 'LOCKED', '#fecaca');
      } else if (obj.state === 'fake_broken') {
        this.drawOverlayPill(ctx, pos.x, pos.y - 54, '⚠️ 故障牌', '#fef08a');
      } else if (obj.state === 'occupied') {
        this.drawOverlayPill(ctx, pos.x, pos.y - 54, '摸鱼中', '#fca5a5');
      }
      return;
    }

    if (obj.kind === 'water_cooler' || obj.kind === 'printer' || obj.kind === 'power_breaker' || obj.kind === 'meeting_board') {
      const ready = obj.state === 'ready';
      if (ready) {
        const glowCol =
          obj.kind === 'water_cooler'
            ? 'rgba(56, 189, 248, 0.28)'
            : obj.kind === 'printer'
              ? 'rgba(148, 163, 184, 0.28)'
              : obj.kind === 'power_breaker'
                ? 'rgba(34, 211, 238, 0.32)'
                : 'rgba(250, 204, 21, 0.32)';
        drawRadialGlow(ctx, pos.x, pos.y - 12, 4, this.pxPerM * 1.15, glowCol);
      } else {
        this.drawOverlayPill(
          ctx,
          pos.x,
          pos.y - 44,
          `⏳ ${Math.ceil(obj.stateTimerSec)}s`,
          '#e2e8f0'
        );
      }
      return;
    }

    if (obj.kind === 'pro_desk') {
      if (obj.state === 'cut_offline') {
        this.drawOverlayPill(ctx, pos.x, pos.y - 46, '✂️ 429 断网', '#fecaca');
      } else {
        drawRadialGlow(ctx, pos.x, pos.y - 16, 6, this.pxPerM * 1.5, 'rgba(74, 222, 128, 0.25)');
      }
      return;
    }

    if (obj.kind === 'elevator') {
      const cap = obj.capacity ?? 3;
      const boarded = obj.boardedIds?.length ?? 0;
      if (obj.state === 'countdown_open' || obj.state === 'fast_closing') {
        drawRadialGlow(ctx, pos.x, pos.y - 20, 8, this.pxPerM * 2.4, 'rgba(34, 197, 94, 0.34)');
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
    const w = Math.max(54, ctx.measureText(text).width + 14);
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
    this.unsubBus?.();
    this.resizeObserver?.disconnect();
    window.removeEventListener('resize', this.onWindowResize);
  }
}
