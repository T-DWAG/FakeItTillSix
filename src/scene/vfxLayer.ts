import { PAL } from '../pixel/palette.ts';

/**
 * Pixel-snapped 2D comic VFX overlay (A4 paper bursts, pixel electric arcs,
 * water ripples, golden synergy rings, sticky-note mask shatter, and pixel banners).
 */

export type ScreenProjectFn = (wx: number, wy: number, wz: number) => { x: number; y: number };

interface Particle {
  wx: number;
  wz: number;
  wy: number;
  vx: number;
  vz: number;
  vy: number;
  life: number;
  maxLife: number;
  kind: 'paper' | 'spark' | 'droplet' | 'shard' | 'star';
  color: string;
  size: number;
}

interface RingWave {
  wx: number;
  wz: number;
  radiusM: number;
  maxRadiusM: number;
  life: number;
  maxLife: number;
  color: string;
}

interface ComicPopup {
  wx: number;
  wz: number;
  wy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export class VfxLayer {
  private readonly particles: Particle[] = [];
  private readonly rings: RingWave[] = [];
  private readonly popups: ComicPopup[] = [];
  private screenFlashSec = 0;
  private screenFlashColor = 'rgba(110, 196, 232, 0.25)';

  clear(): void {
    this.particles.length = 0;
    this.rings.length = 0;
    this.popups.length = 0;
    this.screenFlashSec = 0;
  }

  spawnPaperBurst(wx: number, wz: number): void {
    for (let i = 0; i < 18; i++) {
      const ang = (Math.PI * 2 * i) / 18 + (Math.random() - 0.5) * 0.3;
      const spd = 2.0 + Math.random() * 3.4;
      this.particles.push({
        wx,
        wz,
        wy: 0.7 + Math.random() * 0.6,
        vx: Math.cos(ang) * spd,
        vz: Math.sin(ang) * spd * 0.85,
        vy: 1.8 + Math.random() * 2.2,
        life: 0.85 + Math.random() * 0.35,
        maxLife: 1.2,
        kind: 'paper',
        color: PAL.W,
        size: 9,
      });
    }
    this.spawnComicBurst(wx, wz, 'KPI +12! 卡纸爆飞!', PAL.B2);
  }

  spawnElectricSurge(wx: number, wz: number, isError429 = false): void {
    this.screenFlashSec = isError429 ? 0.35 : 0.45;
    this.screenFlashColor = isError429 ? 'rgba(239, 68, 68, 0.28)' : 'rgba(94, 234, 212, 0.26)';
    const col = isError429 ? PAL.R2 : PAL.T1;
    this.rings.push({
      wx,
      wz,
      radiusM: 0.3,
      maxRadiusM: 4.5,
      life: 0.65,
      maxLife: 0.65,
      color: col,
    });
    for (let i = 0; i < 14; i++) {
      const ang = (Math.PI * 2 * i) / 14;
      const spd = 2.5 + Math.random() * 2.8;
      this.particles.push({
        wx,
        wz,
        wy: 0.8,
        vx: Math.cos(ang) * spd,
        vz: Math.sin(ang) * spd,
        vy: 1.2 + Math.random() * 1.5,
        life: 0.55,
        maxLife: 0.55,
        kind: 'spark',
        color: i % 2 === 0 ? PAL.Y2 : col,
        size: 6,
      });
    }
    if (!isError429) {
      this.spawnComicBurst(wx, wz, '⚡ 跳闸停电 +350 Token!', PAL.T1);
    }
  }

  spawnWaterSplash(wx: number, wz: number): void {
    for (let k = 0; k < 2; k++) {
      this.rings.push({
        wx,
        wz,
        radiusM: 0.2 + k * 0.4,
        maxRadiusM: 3.6 + k * 0.8,
        life: 0.75,
        maxLife: 0.75,
        color: PAL.B2,
      });
    }
    for (let i = 0; i < 12; i++) {
      const ang = (Math.PI * 2 * i) / 12;
      const spd = 1.6 + Math.random() * 2.0;
      this.particles.push({
        wx,
        wz,
        wy: 0.8,
        vx: Math.cos(ang) * spd,
        vz: Math.sin(ang) * spd,
        vy: 2.2 + Math.random() * 1.2,
        life: 0.65,
        maxLife: 0.65,
        kind: 'droplet',
        color: PAL.B1,
        size: 6,
      });
    }
    this.spawnComicBurst(wx, wz, '💧 吃瓜降压 -18!', PAL.B1);
  }

  spawnGoldSynergyWave(wx: number, wz: number, text = '🥧 画大饼群体+10 KPI!'): void {
    this.rings.push({
      wx,
      wz,
      radiusM: 0.4,
      maxRadiusM: 5.5,
      life: 0.9,
      maxLife: 0.9,
      color: PAL.Y2,
    });
    for (let i = 0; i < 12; i++) {
      const ang = (Math.PI * 2 * i) / 12;
      this.particles.push({
        wx,
        wz,
        wy: 0.9,
        vx: Math.cos(ang) * 2.6,
        vz: Math.sin(ang) * 2.6,
        vy: 1.8,
        life: 0.75,
        maxLife: 0.75,
        kind: 'star',
        color: PAL.Y1,
        size: 6,
      });
    }
    this.spawnComicBurst(wx, wz, text, PAL.Y1);
  }

  spawnStinkCloud(wx: number, wz: number): void {
    this.rings.push({ wx, wz, radiusM: 0.4, maxRadiusM: 5.5, life: 1.0, maxLife: 1.0, color: PAL.P2 });
    for (let i = 0; i < 14; i++) {
      const ang = (Math.PI * 2 * i) / 14;
      this.particles.push({
        wx,
        wz,
        wy: 0.6,
        vx: Math.cos(ang) * 2.2,
        vz: Math.sin(ang) * 2.2,
        vy: 1.5 + Math.random(),
        life: 0.9,
        maxLife: 0.9,
        kind: 'droplet',
        color: i % 2 === 0 ? PAL.G2 : PAL.P1,
        size: 7,
      });
    }
    this.spawnComicBurst(wx, wz, '🍲 叮! 螺蛳粉生化武器!', PAL.P1);
  }

  spawnFoamBlast(wx: number, wz: number): void {
    this.rings.push({ wx, wz, radiusM: 0.4, maxRadiusM: 4.5, life: 0.8, maxLife: 0.8, color: PAL.W });
    for (let i = 0; i < 18; i++) {
      const ang = (Math.PI * 2 * i) / 18;
      const spd = 2.0 + Math.random() * 2.8;
      this.particles.push({
        wx,
        wz,
        wy: 0.7,
        vx: Math.cos(ang) * spd,
        vz: Math.sin(ang) * spd,
        vy: 1.4 + Math.random() * 1.4,
        life: 0.85,
        maxLife: 0.85,
        kind: 'paper',
        color: PAL.W,
        size: 8,
      });
    }
    this.spawnComicBurst(wx, wz, '🧯 干粉狂喷全员降温!', PAL.W);
  }

  spawnTrashConfetti(wx: number, wz: number): void {
    for (let i = 0; i < 10; i++) {
      const ang = (Math.PI * 2 * i) / 10;
      this.particles.push({
        wx,
        wz,
        wy: 0.6,
        vx: Math.cos(ang) * 2.0,
        vz: Math.sin(ang) * 2.0,
        vy: 2.0 + Math.random(),
        life: 0.7,
        maxLife: 0.7,
        kind: 'paper',
        color: i % 2 === 0 ? PAL.W : PAL.Y1,
        size: 6,
      });
    }
    this.spawnComicBurst(wx, wz, '🗑️ 废纸篓摸出道具!', PAL.Y1);
  }

  spawnBossHackBurst(wx: number, wz: number): void {
    this.rings.push({ wx, wz, radiusM: 0.3, maxRadiusM: 3.2, life: 0.85, maxLife: 0.85, color: PAL.Y2 });
    this.spawnComicBurst(wx, wz, '🤫 偷改老板后台 KPI +18%!', PAL.Y2);
  }

  spawnMaskShatter(wx: number, wz: number): void {
    for (let i = 0; i < 10; i++) {
      const ang = (Math.PI * 2 * i) / 10 + Math.random() * 0.4;
      const spd = 2.0 + Math.random() * 2.0;
      this.particles.push({
        wx,
        wz,
        wy: 1.1,
        vx: Math.cos(ang) * spd,
        vz: Math.sin(ang) * spd,
        vy: 2.0 + Math.random(),
        life: 0.7,
        maxLife: 0.7,
        kind: 'shard',
        color: PAL.Y1,
        size: 7,
      });
    }
  }

  spawnComicBurst(wx: number, wz: number, text: string, color: string): void {
    this.popups.push({
      wx,
      wz,
      wy: 1.8,
      text,
      color,
      life: 1.35,
      maxLife: 1.35,
    });
  }

  updateAndDraw(
    ctx: CanvasRenderingContext2D,
    dt: number,
    pxPerM: number,
    toScreen: ScreenProjectFn,
    viewW: number,
    viewH: number
  ): void {
    if (this.screenFlashSec > 0) {
      this.screenFlashSec = Math.max(0, this.screenFlashSec - dt);
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.screenFlashSec * 2.5);
      ctx.fillStyle = this.screenFlashColor;
      ctx.fillRect(0, 0, viewW, viewH);
      ctx.restore();
    }

    // Crisp pixelated rectangle rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]!;
      r.life -= dt;
      if (r.life <= 0) {
        this.rings.splice(i, 1);
        continue;
      }
      const prog = 1 - r.life / r.maxLife;
      const rad = Math.round((r.radiusM + (r.maxRadiusM - r.radiusM) * prog) * pxPerM);
      const p = toScreen(r.wx, 0, r.wz);
      ctx.save();
      ctx.globalAlpha = 1 - prog;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(
        Math.round(p.x - rad),
        Math.round(p.y - rad * 0.6),
        rad * 2,
        Math.round(rad * 1.2)
      );
      ctx.restore();
    }

    // Pixel particles (integer-snapped blocks)
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i]!;
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.wx += pt.vx * dt;
      pt.wz += pt.vz * dt;
      pt.wy = Math.max(0, pt.wy + pt.vy * dt);
      pt.vy -= 5.8 * dt;

      const sp = toScreen(pt.wx, pt.wy, pt.wz);
      const sx = Math.round(sp.x - pt.size / 2);
      const sy = Math.round(sp.y - pt.size / 2);
      ctx.fillStyle = PAL.K;
      ctx.fillRect(sx - 2, sy - 2, pt.size + 4, pt.size + 4);
      ctx.fillStyle = pt.color;
      ctx.fillRect(sx, sy, pt.size, pt.size);
    }

    // Pixel-framed floating impact banners
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i]!;
      pop.life -= dt;
      if (pop.life <= 0) {
        this.popups.splice(i, 1);
        continue;
      }
      pop.wy += dt * 0.9;
      const sp = toScreen(pop.wx, pop.wy, pop.wz);
      ctx.save();
      ctx.font = 'bold 12px monospace, "Segoe UI", sans-serif';
      const w = Math.max(84, Math.ceil(ctx.measureText(pop.text).width + 16));
      const bx = Math.round(sp.x - w / 2);
      const by = Math.round(sp.y - 12);
      ctx.fillStyle = PAL.K;
      ctx.fillRect(bx + 3, by + 3, w, 24);
      ctx.fillStyle = pop.color;
      ctx.fillRect(bx, by, w, 24);
      ctx.strokeStyle = PAL.K;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(bx, by, w, 24);
      ctx.fillStyle = PAL.K;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pop.text, Math.round(sp.x), Math.round(sp.y));
      ctx.restore();
    }
  }
}
