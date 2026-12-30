import type { GameSimulation } from '../core/gameState.ts';
import { OFFICE_BOUNDS, SCENE_OBJECT_BLUEPRINTS } from '../core/mapLayout.ts';
import type { MatchState, SceneObjectState, WorldPickup, WorldZone } from '../core/stateTypes.ts';
import { TILE_COLS, TILE_ROWS, getTileAt, isSolidTile } from '../core/tileCollision.ts';
import { PAL } from '../pixel/palette.ts';
import {
  getKitPropImage,
  getKitTileImage,
  getPropHdKey,
  onKitTilesLoaded,
  preloadPixelAtlas,
  type KitPropKey,
  type KitTileKey,
} from '../pixel/pixelAtlas.ts';
import { getItemPixelSprite } from '../pixel/pixelSprites.ts';
import { getFurnitureSprite, getTileSprite } from '../pixel/pixelTiles.ts';
import { drawBoss, drawWorker, resetCharacterMotionState } from './characterPainter.ts';
import { VfxLayer } from './vfxLayer.ts';

interface DepthItem {
  sortZ: number;
  draw: () => void;
}

interface ScenicPropPlacement {
  key: KitPropKey;
  wx: number;
  wz: number;
  sortOffset?: number;
  noShadow?: boolean;
}

function buildScenicProps(): ScenicPropPlacement[] {
  const list: ScenicPropPlacement[] = [
    // 3. Boss Private Office
    { key: 'wall_clock', wx: -17.7, wz: -8.5, sortOffset: -2.0, noShadow: true },
    { key: 'boss_bookcase', wx: -14.6, wz: -7.15, sortOffset: -0.35 },
    { key: 'plant_snake', wx: -11.3, wz: -7.25, sortOffset: -0.35 },
    { key: 'side_table', wx: -15.6, wz: -4.25, sortOffset: -0.35 },
    { key: 'plant_monstera', wx: -11.1, wz: -4.15, sortOffset: -0.35 },

    // 1. Meeting Room
    { key: 'wall_screen', wx: -4.4, wz: -7.98, sortOffset: -2.0, noShadow: true },
    { key: 'plant_monstera', wx: -8.1, wz: -7.2, sortOffset: -0.35 },

    // 6. Pantry
    { key: 'wall_corkboard', wx: 5.0, wz: -8.48, sortOffset: -2.0, noShadow: true },
    { key: 'wall_clock', wx: 9.2, wz: -8.48, sortOffset: -2.0, noShadow: true },
    { key: 'plant_monstera', wx: 10.8, wz: -7.15, sortOffset: -0.35 },
    { key: 'dining_table', wx: 9.2, wz: -4.9, sortOffset: -0.35 },

    // Restroom
    { key: 'sink_mirror', wx: 17.6, wz: -7.42, sortOffset: -0.4 },
    { key: 'wet_floor_sign', wx: 14.4, wz: -4.5, sortOffset: -0.2 },

    // Glass partition panels along top corridor wall (leaving doorways open!)
    { key: 'glass_wall', wx: -18.28, wz: -2.55, sortOffset: -0.2, noShadow: true },
    { key: 'glass_wall', wx: -16.84, wz: -2.55, sortOffset: -0.2, noShadow: true },
    { key: 'glass_wall', wx: -15.40, wz: -2.55, sortOffset: -0.2, noShadow: true },
    { key: 'glass_wall', wx: -13.95, wz: -2.55, sortOffset: -0.2, noShadow: true },
    { key: 'glass_wall', wx: -10.85, wz: -2.55, sortOffset: -0.2, noShadow: true },
    { key: 'glass_wall', wx: -9.30, wz: -2.55, sortOffset: -0.2, noShadow: true },
    { key: 'glass_wall', wx: -8.28, wz: -2.55, sortOffset: -0.2, noShadow: true },
    { key: 'glass_wall', wx: -6.84, wz: -2.55, sortOffset: -0.2, noShadow: true },
    { key: 'glass_wall', wx: -3.20, wz: -2.55, sortOffset: -0.2, noShadow: true },
    { key: 'glass_wall', wx: -1.76, wz: -2.55, sortOffset: -0.2, noShadow: true },
    { key: 'glass_wall', wx: -0.32, wz: -2.55, sortOffset: -0.2, noShadow: true },
    { key: 'glass_wall', wx: 2.72, wz: -2.55, sortOffset: -0.2, noShadow: true },
    { key: 'glass_wall', wx: 4.16, wz: -2.55, sortOffset: -0.2, noShadow: true },
    { key: 'glass_wall', wx: 7.72, wz: -2.55, sortOffset: -0.2, noShadow: true },
    { key: 'glass_wall', wx: 9.16, wz: -2.55, sortOffset: -0.2, noShadow: true },
    { key: 'glass_wall', wx: 10.60, wz: -2.55, sortOffset: -0.2, noShadow: true },

    // 4. Employee Cubicle Zone utility & micro clutter
    { key: 'filing_bookshelf', wx: -17.7, wz: 2.4, sortOffset: -0.35 },
    { key: 'archive_box', wx: -17.9, wz: 6.3, sortOffset: -0.2 },
    { key: 'plant_monstera', wx: -17.8, wz: 8.4, sortOffset: -0.35 },
    { key: 'plant_snake', wx: -1.6, wz: 3.4, sortOffset: -0.35 },
    { key: 'archive_box', wx: -2.8, wz: 7.5, sortOffset: -0.2 },
    { key: 'floor_papers', wx: -16.2, wz: 5.1, sortOffset: -2.5, noShadow: true },
    { key: 'clipboard', wx: -8.6, wz: 5.0, sortOffset: -2.5, noShadow: true },
    { key: 'floor_papers', wx: -6.2, wz: 5.1, sortOffset: -2.5, noShadow: true },

    // 2. Tech & Collaborative Office
    { key: 'server_rack', wx: 3.2, wz: 2.15, sortOffset: -0.4 },
    { key: 'server_rack', wx: 4.6, wz: 2.15, sortOffset: -0.4 },
    { key: 'server_rack', wx: 6.0, wz: 2.15, sortOffset: -0.4 },
    { key: 'dining_table', wx: 7.3, wz: 7.0, sortOffset: -0.35 },
    { key: 'plant_monstera', wx: 9.9, wz: 8.4, sortOffset: -0.35 },

    // 5. Corridor & Elevator Lobby
    { key: 'wall_corkboard', wx: 14.2, wz: -1.5, sortOffset: -2.0, noShadow: true },
    { key: 'plant_snake', wx: 12.2, wz: -1.0, sortOffset: -0.3 },
    { key: 'plant_snake', wx: 13.3, wz: 1.0, sortOffset: -0.35 },
    { key: 'plant_monstera', wx: 17.7, wz: 1.0, sortOffset: -0.35 },
    { key: 'side_table', wx: 13.4, wz: 7.7, sortOffset: -0.35 },
  ];

  // Add low cubicle divider panels cleanly behind every single employee desk
  for (const bp of SCENE_OBJECT_BLUEPRINTS) {
    if (bp.kind === 'workstation') {
      list.push({
        key: 'cubicle_divider',
        wx: bp.position.x,
        wz: bp.position.z - 0.88,
        sortOffset: -0.6,
        noShadow: true,
      });
    }
  }
  return list;
}

const SCENIC_PROPS: readonly ScenicPropPlacement[] = buildScenicProps();

const TILE_SRC_PX = 32;
const PX_PER_M = 48; // 48 screen px per world tile (1.5x 32px kit resolution)
const KIT_SCALE = PX_PER_M / TILE_SRC_PX; // 1.5 exact ratio preservation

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
  private unsubTiles: (() => void) | null = null;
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

    this.backdropBuffer = document.createElement('canvas');
    this.backdropBuffer.width = TILE_COLS * TILE_SRC_PX;
    this.backdropBuffer.height = TILE_ROWS * TILE_SRC_PX;
    this.paintStaticTilemapBuffer();
    this.unsubTiles = onKitTilesLoaded(() => this.paintStaticTilemapBuffer());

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

  private paintStaticTilemapBuffer(): void {
    const buf = this.backdropBuffer;
    const bctx = buf.getContext('2d');
    if (!bctx) return;
    bctx.imageSmoothingEnabled = false;
    bctx.clearRect(0, 0, buf.width, buf.height);

    for (let tz = 0; tz < TILE_ROWS; tz++) {
      for (let tx = 0; tx < TILE_COLS; tx++) {
        const kind = getTileAt(tx, tz);
        const kitKey: KitTileKey = kind === 'doorway' ? 'marble_lobby' : kind;
        const kitImg = getKitTileImage(kitKey);
        if (kitImg) {
          bctx.drawImage(kitImg, tx * TILE_SRC_PX, tz * TILE_SRC_PX, TILE_SRC_PX, TILE_SRC_PX);
        } else {
          const fb = getTileSprite(kind);
          if (fb) {
            bctx.drawImage(fb, tx * TILE_SRC_PX, tz * TILE_SRC_PX, TILE_SRC_PX, TILE_SRC_PX);
          }
        }

        // Architectural 2.5D bevel rims on cutaway wall caps
        if (kind === 'wall_cap') {
          const px = tx * TILE_SRC_PX;
          const py = tz * TILE_SRC_PX;
          if (tz > 0 && !isSolidTile(tx, tz - 1)) {
            bctx.fillStyle = '#4c5678';
            bctx.fillRect(px, py, TILE_SRC_PX, 2);
          }
          if (tz + 1 < TILE_ROWS && !isSolidTile(tx, tz + 1)) {
            bctx.fillStyle = PAL.K;
            bctx.fillRect(px, py + TILE_SRC_PX - 2, TILE_SRC_PX, 2);
          }
          if (tx > 0 && !isSolidTile(tx - 1, tz)) {
            bctx.fillStyle = '#465072';
            bctx.fillRect(px, py, 2, TILE_SRC_PX);
          }
          if (tx + 1 < TILE_COLS && !isSolidTile(tx + 1, tz)) {
            bctx.fillStyle = PAL.K;
            bctx.fillRect(px + TILE_SRC_PX - 2, py, 2, TILE_SRC_PX);
          }
        }
      }
    }

    // Color Script atmospheric tints for clean zone contrast
    bctx.fillStyle = 'rgba(180, 110, 50, 0.08)'; // Boss Office warm walnut sheen
    bctx.fillRect(1 * TILE_SRC_PX, 2 * TILE_SRC_PX, 9 * TILE_SRC_PX, 5 * TILE_SRC_PX);
    bctx.fillStyle = 'rgba(254, 215, 102, 0.10)'; // Pantry warm sunset sunlight
    bctx.fillRect(22 * TILE_SRC_PX, 2 * TILE_SRC_PX, 10 * TILE_SRC_PX, 5 * TILE_SRC_PX);
    bctx.fillStyle = 'rgba(10, 26, 36, 0.22)'; // Server / AI zone dark contrast
    bctx.fillRect(22 * TILE_SRC_PX, 11 * TILE_SRC_PX, 9 * TILE_SRC_PX, 4 * TILE_SRC_PX);

    // Wall-base Ambient Occlusion Shadows
    bctx.fillStyle = 'rgba(18, 16, 29, 0.18)';
    for (let tz = 0; tz < TILE_ROWS; tz++) {
      for (let tx = 0; tx < TILE_COLS; tx++) {
        if (isSolidTile(tx, tz)) {
          if (tz + 1 < TILE_ROWS && !isSolidTile(tx, tz + 1)) {
            bctx.fillRect(tx * TILE_SRC_PX, (tz + 1) * TILE_SRC_PX, TILE_SRC_PX, 7);
          }
          if (tx + 1 < TILE_COLS && !isSolidTile(tx + 1, tz)) {
            bctx.fillRect((tx + 1) * TILE_SRC_PX, tz * TILE_SRC_PX, 5, TILE_SRC_PX);
          }
        }
      }
    }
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
          (obj.kind === 'water_cooler' || obj.kind === 'coffee_machine' || obj.kind === 'fridge') &&
          ev.state === 'cooldown'
        ) {
          this.vfx.spawnWaterSplash(obj.position.x, obj.position.z);
        } else if ((obj.kind === 'meeting_board' || obj.kind === 'conference_table') && ev.state === 'cooldown') {
          this.vfx.spawnGoldSynergyWave(
            obj.position.x,
            obj.position.z,
            obj.kind === 'conference_table' ? '📢 紧急拉会定身周围!' : '🥧 画大饼群体+10 KPI!'
          );
        } else if (obj.kind === 'microwave' && ev.state === 'cooldown') {
          this.vfx.spawnStinkCloud(obj.position.x, obj.position.z);
        } else if (obj.kind === 'fire_extinguisher' && ev.state === 'cooldown') {
          this.vfx.spawnFoamBlast(obj.position.x, obj.position.z);
        } else if (obj.kind === 'trash_bin' && ev.state === 'cooldown') {
          this.vfx.spawnTrashConfetti(obj.position.x, obj.position.z);
        } else if (obj.kind === 'boss_desk' && ev.state === 'cooldown') {
          this.vfx.spawnBossHackBurst(obj.position.x, obj.position.z);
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
        sortZ: prop.wz + (prop.sortOffset ?? -0.25),
        draw: () => this.drawScenicProp(ctx, prop),
      });
    }

    // Desks / tables / sofas ALWAYS sort behind front-seated characters (桌子在后 人在前)
    for (const obj of state.sceneObjects) {
      const isDeskLike =
        obj.kind === 'workstation' ||
        obj.kind === 'pro_desk' ||
        obj.kind === 'boss_desk' ||
        obj.kind === 'conference_table' ||
        obj.kind === 'sofa';
      drawables.push({
        sortZ: obj.position.z - (isDeskLike ? 0.42 : 0.15),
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
        sortZ: actor.position.z + 0.18,
        draw: () => drawWorker(ctx, actor, this.elapsedSec, clampedDt, PX_PER_M, this.toScreen),
      });
    }

    drawables.push({
      sortZ: state.boss.position.z + 0.2,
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
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, this.cssWidth - 10, this.cssHeight - 10);
    }

    ctx.restore();
  }

  private drawScenicProp(ctx: CanvasRenderingContext2D, prop: ScenicPropPlacement): void {
    const img = getKitPropImage(prop.key);
    if (!img) return;
    const pos = this.toScreen(prop.wx, 0, prop.wz);
    const h = Math.round(img.naturalHeight * KIT_SCALE);
    const w = Math.round(img.naturalWidth * KIT_SCALE);
    if (!prop.noShadow) {
      ctx.fillStyle = 'rgba(18, 16, 29, 0.22)';
      ctx.fillRect(Math.round(pos.x - w * 0.4), pos.y - 2, Math.round(w * 0.8), 6);
    }
    ctx.drawImage(img, Math.round(pos.x - w / 2), Math.round(pos.y - h + 6), w, h);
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
    const pStart = this.toScreen(3.4, 0, 2.2);
    const pEnd = this.toScreen(9.1, 0, 2.9);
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
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(pos.x - r, pos.y - Math.round(r * 0.6), r * 2, Math.round(r * 1.2));
    ctx.restore();
  }

  private drawPickup(ctx: CanvasRenderingContext2D, pickup: WorldPickup): void {
    const pos = this.toScreen(pickup.position.x, 0.15, pickup.position.z);
    const bob = (Math.floor(this.elapsedSec * 4) & 1) === 1 ? -3 : 0;
    const sprite = getItemPixelSprite(pickup.itemId);
    if (!sprite) return;
    const w = sprite.width * 3;
    const h = sprite.height * 3;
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
      const elevImg = getKitPropImage('elevator_doors');
      const w = elevImg ? Math.round(elevImg.naturalWidth * KIT_SCALE) : 112;
      const h = elevImg ? Math.round(elevImg.naturalHeight * KIT_SCALE) : 122;
      const bx = Math.round(pos.x - w / 2);
      const by = Math.round(pos.y - h + 8);
      const isOpen = obj.state === 'countdown_open' || obj.state === 'fast_closing';

      if (elevImg && !isOpen) {
        ctx.drawImage(elevImg, bx, by, w, h);
      } else {
        ctx.fillStyle = PAL.K;
        ctx.fillRect(bx - 3, by - 3, w + 6, h + 6);
        ctx.fillStyle = PAL.S3;
        ctx.fillRect(bx, by, w, h);
        const pad = 16;
        const topPad = 24;
        ctx.fillStyle = isOpen ? PAL.Y1 : PAL.V;
        ctx.fillRect(bx + pad, by + topPad, w - pad * 2, h - topPad - 2);
        const doorHalf = Math.round((w - pad * 2) / 2);
        const openPx = isOpen ? Math.round(doorHalf * 0.82) : 0;
        const leafW = Math.max(8, doorHalf - openPx);
        ctx.fillStyle = PAL.S2;
        ctx.fillRect(bx + pad, by + topPad, leafW, h - topPad - 2);
        ctx.fillRect(bx + w - pad - leafW, by + topPad, leafW, h - topPad - 2);
      }

      const cap = obj.capacity ?? 3;
      const boarded = obj.boardedIds?.length ?? 0;
      for (let i = 0; i < cap; i++) {
        ctx.fillStyle = PAL.K;
        ctx.fillRect(bx + w / 2 - 22 + i * 16, by - 16, 12, 12);
        ctx.fillStyle = i < boarded ? PAL.G2 : isOpen ? PAL.Y2 : PAL.S3;
        ctx.fillRect(bx + w / 2 - 20 + i * 16, by - 14, 8, 8);
      }
      if (isOpen) {
        this.drawPixelTag(
          ctx,
          pos.x,
          by - 28,
          obj.state === 'fast_closing' ? `急关门 [${boarded}/${cap}]` : `撤离 [${boarded}/${cap}]`,
          obj.state === 'fast_closing' ? PAL.R1 : PAL.G1
        );
      }
      return;
    }

    const kitKey = getPropHdKey(obj.kind, obj.variant);
    const kitImg = kitKey ? getKitPropImage(kitKey) : null;
    if (kitImg) {
      const targetH = Math.round(kitImg.naturalHeight * KIT_SCALE);
      const w = Math.round(kitImg.naturalWidth * KIT_SCALE);
      const { shakeX, shakeY } = this.computePropReactionOffset(obj);

      ctx.fillStyle = 'rgba(18, 16, 29, 0.22)';
      ctx.fillRect(Math.round(pos.x - w * 0.4), pos.y - 2, Math.round(w * 0.8), 6);
      ctx.drawImage(
        kitImg,
        Math.round(pos.x - w / 2 + shakeX),
        Math.round(pos.y - targetH + 6 + shakeY),
        w,
        targetH
      );
      this.drawPropReactionVfx(ctx, obj, pos, targetH);

      if (obj.state === 'cooldown' && obj.kind !== 'workstation' && obj.kind !== 'sofa') {
        this.drawPixelTag(ctx, pos.x, Math.round(pos.y - targetH - 4), `${Math.ceil(obj.stateTimerSec)}s`, PAL.S1);
      } else if (obj.kind === 'toilet_stall' && obj.state !== 'open') {
        const txt = obj.state === 'locked' ? '🔒 反锁' : obj.state === 'fake_broken' ? '⚠️ 故障' : '摸鱼中';
        this.drawPixelTag(ctx, pos.x, Math.round(pos.y - targetH - 4), txt, PAL.R1);
      } else if (obj.kind === 'pro_desk' && obj.state === 'cut_offline') {
        this.drawPixelTag(ctx, pos.x, Math.round(pos.y - targetH - 4), '✂️ 429 断网', PAL.R1);
      }
      return;
    }

    const spr = getFurnitureSprite(obj.kind, obj.state, frameIdx);
    if (spr) {
      const w = spr.width * 3;
      const h = spr.height * 3;
      ctx.drawImage(spr, Math.round(pos.x - w / 2), Math.round(pos.y - h + 6), w, h);
    }
  }

  private computePropReactionOffset(obj: SceneObjectState): { shakeX: number; shakeY: number } {
    if ((obj.kind === 'workstation' || obj.kind === 'pro_desk') && obj.occupantId) {
      return { shakeX: Math.round(Math.sin(this.elapsedSec * 28)), shakeY: 0 };
    }
    if (obj.kind === 'toilet_stall' && obj.state === 'occupied') {
      return { shakeX: Math.round(Math.sin(this.elapsedSec * 12) * 1.6), shakeY: 0 };
    }
    if (
      (obj.kind === 'meeting_board' || obj.kind === 'conference_table') &&
      obj.state === 'cooldown' &&
      obj.stateTimerSec > 13.5
    ) {
      return { shakeX: Math.round(Math.sin(this.elapsedSec * 18) * 2), shakeY: 0 };
    }
    if ((obj.kind === 'printer' || obj.kind === 'microwave') && obj.state === 'cooldown' && obj.stateTimerSec > 12.0) {
      return { shakeX: 0, shakeY: (Math.floor(this.elapsedSec * 14) & 1) === 0 ? -2 : 0 };
    }
    return { shakeX: 0, shakeY: 0 };
  }

  private drawPropReactionVfx(
    ctx: CanvasRenderingContext2D,
    obj: SceneObjectState,
    pos: { x: number; y: number },
    targetH: number
  ): void {
    if ((obj.kind === 'workstation' || obj.kind === 'pro_desk') && obj.occupantId) {
      const isPro = obj.kind === 'pro_desk';
      const pulse = 0.16 + 0.12 * Math.sin(this.elapsedSec * 10);
      ctx.fillStyle = isPro
        ? `rgba(94, 234, 212, ${pulse.toFixed(2)})`
        : `rgba(110, 196, 232, ${pulse.toFixed(2)})`;
      ctx.fillRect(pos.x - 18, Math.round(pos.y - targetH * 0.72), 36, 18);

      const lift = Math.round(((this.elapsedSec * 1.8) % 1) * 14);
      ctx.fillStyle = isPro ? PAL.T1 : PAL.G1;
      ctx.fillRect(pos.x - 10, Math.round(pos.y - targetH * 0.85 - lift), 5, 5);
      ctx.fillRect(pos.x + 6, Math.round(pos.y - targetH * 0.85 - ((lift + 7) % 14)), 5, 5);
      return;
    }

    if (obj.kind === 'toilet_stall' && obj.state === 'occupied') {
      ctx.fillStyle = PAL.K;
      ctx.fillRect(pos.x - 4, Math.round(pos.y - targetH * 0.56), 8, 8);
      ctx.fillStyle = (Math.floor(this.elapsedSec * 4) & 1) === 0 ? PAL.R2 : PAL.Y2;
      ctx.fillRect(pos.x - 2, Math.round(pos.y - targetH * 0.56 + 2), 4, 4);

      const lift = Math.round(((this.elapsedSec * 1.5) % 1) * 14);
      ctx.fillStyle = PAL.G1;
      ctx.fillRect(pos.x - 12, Math.round(pos.y - targetH - 4 - lift), 5, 5);
      ctx.fillRect(pos.x + 8, Math.round(pos.y - targetH - 4 - ((lift + 7) % 14)), 5, 5);
      return;
    }

    if (
      (obj.kind === 'meeting_board' || obj.kind === 'conference_table') &&
      obj.state === 'cooldown' &&
      obj.stateTimerSec > 13.5
    ) {
      const glow = 0.25 + 0.18 * Math.sin(this.elapsedSec * 14);
      ctx.strokeStyle = `rgba(250, 204, 21, ${glow.toFixed(2)})`;
      ctx.lineWidth = 3;
      ctx.strokeRect(pos.x - 32, Math.round(pos.y - targetH + 8), 64, targetH - 14);
      return;
    }

    if (
      (obj.kind === 'coffee_machine' || obj.kind === 'water_cooler' || obj.kind === 'fridge') &&
      obj.state === 'cooldown' &&
      obj.stateTimerSec > 8.0
    ) {
      const lift = Math.round(((this.elapsedSec * 2.4) % 1) * 12);
      ctx.fillStyle = obj.kind === 'coffee_machine' ? PAL.W : PAL.B1;
      ctx.fillRect(pos.x - 6, Math.round(pos.y - targetH + 2 - lift), 4, 4);
      ctx.fillRect(pos.x + 4, Math.round(pos.y - targetH + 2 - ((lift + 6) % 12)), 4, 4);
      return;
    }

    if (obj.kind === 'power_breaker' && obj.state === 'cooldown' && obj.stateTimerSec > 17.5) {
      ctx.fillStyle = (Math.floor(this.elapsedSec * 12) & 1) === 0 ? PAL.R2 : PAL.Y2;
      ctx.fillRect(pos.x - 4, Math.round(pos.y - targetH * 0.55), 8, 8);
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
    this.unsubTiles?.();
    this.resizeObserver?.disconnect();
    window.removeEventListener('resize', this.onWindowResize);
  }
}
