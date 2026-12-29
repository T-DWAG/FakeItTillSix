import type { GameSimulation } from '../core/gameState.ts';
import { OFFICE_BOUNDS } from '../core/mapLayout.ts';
import type { MatchState, SceneObjectState, WorldPickup, WorldZone } from '../core/stateTypes.ts';
import { TILE_COLS, TILE_ROWS, getTileAt, isSolidTile } from '../core/tileCollision.ts';
import { PAL } from '../pixel/palette.ts';
import { getHdPixelImage, getPropHdKey, preloadPixelAtlas, type HdPixelKey } from '../pixel/pixelAtlas.ts';
import { getItemPixelSprite } from '../pixel/pixelSprites.ts';
import { getDecorSprite, getFurnitureSprite, getTileSprite } from '../pixel/pixelTiles.ts';
import { drawBoss, drawWorker, resetCharacterMotionState } from './characterPainter.ts';
import { VfxLayer } from './vfxLayer.ts';

interface DepthItem {
  sortZ: number;
  draw: () => void;
}

interface ScenicPropPlacement {
  key: HdPixelKey;
  wx: number;
  wz: number;
  heightPx: number;
}

const SCENIC_PROPS: readonly ScenicPropPlacement[] = [
  { key: 'prop_sink', wx: -14.2, wz: -6.2, heightPx: 68 },
  { key: 'prop_fridge', wx: 1.8, wz: -8.0, heightPx: 74 },
  { key: 'prop_server_rack', wx: 5.2, wz: -8.2, heightPx: 80 },
  { key: 'prop_server_rack', wx: 7.4, wz: -8.2, heightPx: 80 },
  { key: 'prop_server_rack', wx: 9.6, wz: -8.2, heightPx: 80 },
  { key: 'prop_sofa', wx: 12.6, wz: 7.6, heightPx: 66 },
  { key: 'prop_sofa', wx: 0.4, wz: 8.8, heightPx: 64 },
];

const LOGICAL_TILE = 16;
const PIXEL_SCALE = 3; // 16px tile -> crisp 48x48 screen px
const PX_PER_M = LOGICAL_TILE * PIXEL_SCALE; // 48 px per meter

export class WorldRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly vfx = new VfxLayer();
  private readonly backdropBuffer: HTMLCanvasElement;
  private readonly lightmapCanvas: HTMLCanvasElement;
  private readonly lightmapCtx: CanvasRenderingContext2D | null;

  private cssWidth = 1280;
  private cssHeight = 720;
  private dpr = 1;
  private camX = 0;
  private camY = 0;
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
    preloadPixelAtlas();

    this.backdropBuffer = this.buildStaticTilemapBuffer();
    this.lightmapCanvas = document.createElement('canvas');
    this.lightmapCanvas.width = 320;
    this.lightmapCanvas.height = 180;
    this.lightmapCtx = this.lightmapCanvas.getContext('2d');

    this.resize();
    this.snapCameraToPlayer(initialState);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(canvas);
    }
    window.addEventListener('resize', this.onWindowResize);
  }

  private buildStaticTilemapBuffer(): HTMLCanvasElement {
    const buf = document.createElement('canvas');
    buf.width = TILE_COLS * LOGICAL_TILE; // 512
    buf.height = TILE_ROWS * LOGICAL_TILE; // 352
    const bctx = buf.getContext('2d');
    if (!bctx) return buf;
    bctx.imageSmoothingEnabled = false;

    for (let tz = 0; tz < TILE_ROWS; tz++) {
      for (let tx = 0; tx < TILE_COLS; tx++) {
        const tile = getTileSprite(getTileAt(tx, tz));
        if (tile) {
          bctx.drawImage(tile, tx * LOGICAL_TILE, tz * LOGICAL_TILE);
        }
      }
    }

    // Wall-base Ambient Occlusion Shadows for crisp 2.5D architectural depth
    bctx.fillStyle = 'rgba(18, 16, 29, 0.24)';
    for (let tz = 0; tz < TILE_ROWS; tz++) {
      for (let tx = 0; tx < TILE_COLS; tx++) {
        if (isSolidTile(tx, tz)) {
          if (tz + 1 < TILE_ROWS && !isSolidTile(tx, tz + 1)) {
            bctx.fillRect(tx * LOGICAL_TILE, (tz + 1) * LOGICAL_TILE, LOGICAL_TILE, 4);
          }
          if (tx + 1 < TILE_COLS && !isSolidTile(tx + 1, tz)) {
            bctx.fillRect((tx + 1) * LOGICAL_TILE, tz * LOGICAL_TILE, 3, LOGICAL_TILE);
          }
        }
      }
    }

    // Scattered white A4 paper clutter in cubicles + floor cables in server room
    const papers: Array<[number, number]> = [
      [82, 224],
      [92, 232],
      [158, 250],
      [212, 208],
      [224, 212],
    ];
    for (const [px, py] of papers) {
      bctx.fillStyle = PAL.K;
      bctx.fillRect(px, py, 6, 5);
      bctx.fillStyle = PAL.W;
      bctx.fillRect(px + 1, py + 1, 4, 3);
    }

    // Wall & small floor pixel decor
    const stamp = (key: Parameters<typeof getDecorSprite>[0], tx: number, tz: number) => {
      const spr = getDecorSprite(key);
      if (spr) bctx.drawImage(spr, tx * LOGICAL_TILE, tz * LOGICAL_TILE);
    };
    stamp('clock', 6, 1);
    stamp('extinguisher', 3, 1);
    stamp('clock', 14, 1);
    stamp('plant', 20, 12);
    stamp('plant', 29, 18);
    stamp('plant', 2, 19);

    return buf;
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
        } else if (
          (obj.kind === 'water_cooler' || obj.kind === 'coffee_machine') &&
          ev.state === 'cooldown'
        ) {
          this.vfx.spawnWaterSplash(obj.position.x, obj.position.z);
        } else if (obj.kind === 'meeting_board' && ev.state === 'cooldown') {
          this.vfx.spawnGoldSynergyWave(obj.position.x, obj.position.z);
        }
      } else if (ev.type === 'MASK_BROKEN') {
        const a = findActor(ev.actorId);
        if (a) {
          this.vfx.spawnMaskShatter(a.position.x, a.position.z);
          this.vfx.spawnComicBurst(a.position.x, a.position.z, '面具碎裂!', PAL.Y2);
        }
      } else if (ev.type === 'SABOTAGE_REFLECTED') {
        const d = findActor(ev.defenderId);
        if (d) {
          this.vfx.spawnComicBurst(d.position.x, d.position.z, '黑锅反弹!!', PAL.G1);
        }
      } else if (ev.type === 'ERROR_429') {
        const a = findActor(ev.actorId);
        if (a) {
          this.vfx.spawnElectricSurge(a.position.x, a.position.z, true);
        }
      } else if (ev.type === 'CRAZY_TRIGGERED') {
        const a = findActor(ev.actorId);
        if (a) {
          this.vfx.spawnComicBurst(a.position.x, a.position.z, '老子不干了!!', PAL.R2);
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
    resetCharacterMotionState();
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

    this.lightmapCanvas.width = Math.max(160, Math.floor(this.cssWidth / 4));
    this.lightmapCanvas.height = Math.max(90, Math.floor(this.cssHeight / 4));
  }

  private getTargetCameraOrigin(state: MatchState): { x: number; y: number } {
    const mapW = TILE_COLS * PX_PER_M;
    const mapH = TILE_ROWS * PX_PER_M;
    const player = state.actors.find((a) => a.isPlayer) ?? state.actors[0];
    const focus = player ? player.position : { x: 0, z: 0 };

    const pxInMap = (focus.x - OFFICE_BOUNDS.minX) * PX_PER_M;
    const pyInMap = (focus.z - OFFICE_BOUNDS.minZ) * PX_PER_M;

    const rawX = this.cssWidth * 0.5 - pxInMap;
    const rawY = this.cssHeight * 0.5 - pyInMap;

    const minX = Math.min(0, this.cssWidth - mapW);
    const minY = Math.min(0, this.cssHeight - mapH);
    const maxX = this.cssWidth > mapW ? (this.cssWidth - mapW) * 0.5 : 0;
    const maxY = this.cssHeight > mapH ? (this.cssHeight - mapH) * 0.5 : 0;

    return {
      x: Math.round(Math.max(minX, Math.min(maxX, rawX))),
      y: Math.round(Math.max(minY, Math.min(maxY, rawY))),
    };
  }

  private snapCameraToPlayer(state: MatchState): void {
    const target = this.getTargetCameraOrigin(state);
    this.camX = target.x;
    this.camY = target.y;
  }

  private toScreen = (wx: number, wy: number, wz: number): { x: number; y: number } => {
    return {
      x: Math.round(this.camX + (wx - OFFICE_BOUNDS.minX) * PX_PER_M + this.shakeX),
      y: Math.round(
        this.camY + (wz - OFFICE_BOUNDS.minZ) * PX_PER_M - wy * PX_PER_M * 0.65 + this.shakeY
      ),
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

    const camTarget = this.getTargetCameraOrigin(state);
    const follow = 1 - Math.exp(-clampedDt * 7.5);
    this.camX += (camTarget.x - this.camX) * follow;
    this.camY += (camTarget.y - this.camY) * follow;

    if (this.shakeRemainingSec > 0) {
      this.shakeRemainingSec = Math.max(0, this.shakeRemainingSec - clampedDt);
      const amp = 6 * Math.min(1, this.shakeRemainingSec * 3.5);
      this.shakeX = Math.round((Math.random() - 0.5) * 2 * amp);
      this.shakeY = Math.round((Math.random() - 0.5) * 2 * amp);
    } else {
      this.shakeX = 0;
      this.shakeY = 0;
    }

    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;

    ctx.fillStyle = PAL.V;
    ctx.fillRect(0, 0, this.cssWidth, this.cssHeight);

    const mapW = TILE_COLS * PX_PER_M;
    const mapH = TILE_ROWS * PX_PER_M;
    ctx.drawImage(
      this.backdropBuffer,
      Math.round(this.camX + this.shakeX),
      Math.round(this.camY + this.shakeY),
      mapW,
      mapH
    );

    this.drawServerCablePulses(ctx, state);
    for (const zone of state.zones) {
      this.drawWorldZone(ctx, zone);
    }

    const frameIdx = Math.floor(this.elapsedSec * 2.5) & 1;
    const drawables: DepthItem[] = [];

    for (const prop of SCENIC_PROPS) {
      drawables.push({
        sortZ: prop.wz - 0.2,
        draw: () => this.drawScenicProp(ctx, prop),
      });
    }

    for (const obj of state.sceneObjects) {
      drawables.push({
        sortZ: obj.position.z - 0.1,
        draw: () => this.drawSceneObject(ctx, obj, frameIdx),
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
        draw: () => drawWorker(ctx, actor, this.elapsedSec, clampedDt, PX_PER_M, this.toScreen),
      });
    }

    drawables.push({
      sortZ: state.boss.position.z + 0.15,
      draw: () => drawBoss(ctx, state.boss, this.elapsedSec, clampedDt, PX_PER_M, this.toScreen),
    });

    drawables.sort((a, b) => a.sortZ - b.sortZ);
    for (const item of drawables) {
      item.draw();
    }

    this.vfx.updateAndDraw(ctx, clampedDt, PX_PER_M, this.toScreen, this.cssWidth, this.cssHeight);

    if (state.blackoutTimerSec > 0) {
      this.drawBlackoutOverlay(ctx, state);
    }

    const player = state.actors.find((a) => a.isPlayer);
    const bossEnraged = state.boss.enragedTimerSec > 0 || state.boss.aggroTargetId !== null;
    if ((player && player.heat >= 75) || bossEnraged) {
      const blink = Math.floor(this.elapsedSec * 6) % 2 === 0 ? 0.25 : 0.12;
      ctx.strokeStyle = `rgba(239, 68, 68, ${blink})`;
      ctx.lineWidth = 12;
      ctx.strokeRect(6, 6, this.cssWidth - 12, this.cssHeight - 12);
    }

    ctx.restore();
  }

  private drawScenicProp(ctx: CanvasRenderingContext2D, prop: ScenicPropPlacement): void {
    const img = getHdPixelImage(prop.key);
    if (!img) return;
    const pos = this.toScreen(prop.wx, 0, prop.wz);
    const h = prop.heightPx;
    const w = Math.round((img.naturalWidth / img.naturalHeight) * h);
    ctx.fillStyle = 'rgba(18, 16, 29, 0.24)';
    ctx.fillRect(Math.round(pos.x - w * 0.42), pos.y, Math.round(w * 0.84), 6);
    ctx.drawImage(img, Math.round(pos.x - w / 2), Math.round(pos.y - h + 8), w, h);
  }

  private drawBlackoutOverlay(ctx: CanvasRenderingContext2D, state: MatchState): void {
    const lctx = this.lightmapCtx;
    if (!lctx) return;
    const lw = this.lightmapCanvas.width;
    const lh = this.lightmapCanvas.height;
    const sx = lw / this.cssWidth;
    const sy = lh / this.cssHeight;

    lctx.clearRect(0, 0, lw, lh);
    lctx.globalCompositeOperation = 'source-over';
    lctx.fillStyle = 'rgba(10, 12, 24, 0.84)';
    lctx.fillRect(0, 0, lw, lh);

    lctx.globalCompositeOperation = 'destination-out';
    const punch = (wx: number, wz: number, radiusM: number) => {
      const p = this.toScreen(wx, 0, wz);
      const r = Math.round(radiusM * PX_PER_M * sx);
      const cx = Math.round(p.x * sx);
      const cy = Math.round(p.y * sy);
      lctx.fillStyle = 'rgba(0,0,0,0.5)';
      lctx.beginPath();
      lctx.arc(cx, cy, r, 0, Math.PI * 2);
      lctx.fill();
      lctx.fillStyle = 'rgba(0,0,0,1)';
      lctx.beginPath();
      lctx.arc(cx, cy, Math.round(r * 0.65), 0, Math.PI * 2);
      lctx.fill();
    };

    const player = state.actors.find((a) => a.isPlayer);
    if (player) punch(player.position.x, player.position.z, 3.8);

    for (const obj of state.sceneObjects) {
      if (obj.kind === 'pro_desk' && obj.state !== 'cut_offline') {
        punch(obj.position.x, obj.position.z, 2.4);
      } else if (
        obj.kind === 'elevator' &&
        (obj.state === 'countdown_open' || obj.state === 'fast_closing')
      ) {
        punch(obj.position.x, obj.position.z, 3.2);
      } else if (obj.kind === 'workstation' && obj.occupantId) {
        punch(obj.position.x, obj.position.z, 1.8);
      }
    }

    ctx.drawImage(this.lightmapCanvas, 0, 0, this.cssWidth, this.cssHeight);
  }

  private drawServerCablePulses(ctx: CanvasRenderingContext2D, state: MatchState): void {
    const proCutOffline = state.sceneObjects.some(
      (o) => o.kind === 'pro_desk' && o.state === 'cut_offline'
    );
    const pStart = this.toScreen(6.5, 0, -7.2);
    const pEnd = this.toScreen(11.2, 0, -5.0);
    ctx.fillStyle = PAL.K;
    ctx.fillRect(pStart.x, pStart.y, pEnd.x - pStart.x, 5);
    ctx.fillStyle = proCutOffline ? PAL.R2 : PAL.T3;
    ctx.fillRect(pStart.x, pStart.y + 1, pEnd.x - pStart.x, 3);

    const t = (this.elapsedSec * 0.7) % 1;
    const px = Math.round(pStart.x + (pEnd.x - pStart.x) * t);
    ctx.fillStyle = proCutOffline ? PAL.R1 : PAL.G1;
    ctx.fillRect(px - 2, pStart.y - 1, 6, 6);
  }

  private drawWorldZone(ctx: CanvasRenderingContext2D, zone: WorldZone): void {
    const pos = this.toScreen(zone.position.x, 0, zone.position.z);
    const r = Math.round(zone.radius * PX_PER_M);
    const col =
      zone.kind === 'wet_floor' ? PAL.B2 : zone.kind === 'trap_coffee' ? PAL.O3 : PAL.P1;
    ctx.save();
    ctx.strokeStyle = col;
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(pos.x - r, pos.y - Math.round(r * 0.6), r * 2, Math.round(r * 1.2));
    ctx.restore();
  }

  private drawPickup(ctx: CanvasRenderingContext2D, pickup: WorldPickup): void {
    const pos = this.toScreen(pickup.position.x, 0.15, pickup.position.z);
    const bob = (Math.floor(this.elapsedSec * 4) & 1) === 1 ? -3 : 0;
    const sprite = getItemPixelSprite(pickup.itemId);
    if (!sprite) return;
    const w = sprite.width * PIXEL_SCALE;
    const h = sprite.height * PIXEL_SCALE;
    ctx.fillStyle = 'rgba(18, 16, 29, 0.32)';
    ctx.fillRect(pos.x - Math.round(w * 0.35), pos.y + 4, Math.round(w * 0.7), 6);
    ctx.drawImage(sprite, Math.round(pos.x - w / 2), Math.round(pos.y - h / 2 + bob), w, h);
  }

  private drawSceneObject(
    ctx: CanvasRenderingContext2D,
    obj: SceneObjectState,
    frameIdx: number
  ): void {
    const pos = this.toScreen(obj.position.x, 0, obj.position.z);

    if (obj.kind === 'elevator') {
      const w = 48 * PIXEL_SCALE;
      const h = 30 * PIXEL_SCALE;
      const bx = Math.round(pos.x - w / 2);
      const by = Math.round(pos.y - h + 16);
      const isOpen = obj.state === 'countdown_open' || obj.state === 'fast_closing';

      ctx.fillStyle = PAL.K;
      ctx.fillRect(bx - 3, by - 3, w + 6, h + 6);
      ctx.fillStyle = PAL.S2;
      ctx.fillRect(bx, by, w, h);

      const pad = 9;
      ctx.fillStyle = isOpen ? PAL.G3 : PAL.V;
      ctx.fillRect(bx + pad, by + pad, w - pad * 2, h - pad);

      const doorHalf = Math.round((w - pad * 2) / 2);
      const openPx = isOpen ? Math.round(doorHalf * 0.78) : 0;
      const leafW = Math.max(6, doorHalf - openPx);
      ctx.fillStyle = PAL.S1;
      ctx.fillRect(bx + pad, by + pad, leafW, h - pad);
      ctx.fillRect(bx + w - pad - leafW, by + pad, leafW, h - pad);
      ctx.strokeStyle = PAL.K;
      ctx.lineWidth = 3;
      ctx.strokeRect(bx + pad, by + pad, leafW, h - pad);
      ctx.strokeRect(bx + w - pad - leafW, by + pad, leafW, h - pad);

      const cap = obj.capacity ?? 3;
      const boarded = obj.boardedIds?.length ?? 0;
      for (let i = 0; i < cap; i++) {
        ctx.fillStyle = PAL.K;
        ctx.fillRect(bx + w / 2 - 22 + i * 16, by - 14, 12, 12);
        ctx.fillStyle = i < boarded ? PAL.G2 : isOpen ? PAL.Y2 : PAL.S3;
        ctx.fillRect(bx + w / 2 - 20 + i * 16, by - 12, 8, 8);
      }

      if (isOpen) {
        this.drawPixelTag(
          ctx,
          pos.x,
          by - 24,
          obj.state === 'fast_closing' ? `急关门 [${boarded}/${cap}]` : `撤离 [${boarded}/${cap}]`,
          obj.state === 'fast_closing' ? PAL.R1 : PAL.G1
        );
      }
      return;
    }

    const hdKey = getPropHdKey(obj.kind);
    const hdImg = hdKey ? getHdPixelImage(hdKey) : null;
    if (hdImg) {
      const targetH =
        obj.kind === 'workstation' || obj.kind === 'pro_desk' || obj.kind === 'toilet_stall'
          ? 76
          : 66;
      const w = Math.round((hdImg.naturalWidth / hdImg.naturalHeight) * targetH);
      ctx.fillStyle = 'rgba(18, 16, 29, 0.25)';
      ctx.fillRect(Math.round(pos.x - w * 0.4), pos.y + 2, Math.round(w * 0.8), 6);
      ctx.drawImage(hdImg, Math.round(pos.x - w / 2), Math.round(pos.y - targetH + 10), w, targetH);

      if (
        (obj.kind === 'water_cooler' ||
          obj.kind === 'printer' ||
          obj.kind === 'power_breaker' ||
          obj.kind === 'meeting_board' ||
          obj.kind === 'coffee_machine') &&
        obj.state === 'cooldown'
      ) {
        this.drawPixelTag(ctx, pos.x, Math.round(pos.y - targetH - 2), `${Math.ceil(obj.stateTimerSec)}s`, PAL.S1);
      } else if (obj.kind === 'toilet_stall' && obj.state !== 'open') {
        const txt = obj.state === 'locked' ? '🔒 反锁' : obj.state === 'fake_broken' ? '⚠️ 故障' : '摸鱼中';
        this.drawPixelTag(ctx, pos.x, Math.round(pos.y - targetH - 2), txt, PAL.R1);
      } else if (obj.kind === 'pro_desk' && obj.state === 'cut_offline') {
        this.drawPixelTag(ctx, pos.x, Math.round(pos.y - targetH - 2), '✂️ 429 断网', PAL.R1);
      }
      return;
    }

    // Procedural fallback while loading
    const spr = getFurnitureSprite(obj.kind, obj.state, frameIdx);
    if (spr) {
      const w = spr.width * PIXEL_SCALE;
      const h = spr.height * PIXEL_SCALE;
      ctx.drawImage(spr, Math.round(pos.x - w / 2), Math.round(pos.y - h + 10), w, h);
    }
  }

  private drawPixelTag(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    text: string,
    bgColor: string
  ): void {
    ctx.save();
    ctx.font = 'bold 11px monospace, "Segoe UI", sans-serif';
    const w = Math.max(48, Math.ceil(ctx.measureText(text).width + 12));
    const bx = Math.round(cx - w / 2);
    const by = Math.round(cy - 9);
    ctx.fillStyle = PAL.K;
    ctx.fillRect(bx + 2, by + 2, w, 18);
    ctx.fillStyle = bgColor;
    ctx.fillRect(bx, by, w, 18);
    ctx.strokeStyle = PAL.K;
    ctx.lineWidth = 2;
    ctx.strokeRect(bx, by, w, 18);
    ctx.fillStyle = PAL.K;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, Math.round(cx), Math.round(cy));
    ctx.restore();
  }

  dispose(): void {
    this.unsubBus?.();
    this.resizeObserver?.disconnect();
    window.removeEventListener('resize', this.onWindowResize);
  }
}
