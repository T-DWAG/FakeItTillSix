import { INK, inkCircle, inkRoundRect } from './inkPrimitives.ts';

/**
 * Hand-inked 2D comic VFX overlay (paper bursts, electric surges, water ripples,
 * golden pie-chart synergy rings, sticky-note mask shatter, and comic callout bursts).
 */

export type ScreenProjectFn = (wx: number, wy: number, wz: number) => { x: number; y: number };

interface Particle {
  wx: number;
  wz: number;
  wy: number;
  vx: number;
  vz: number;
  vy: number;
  rot: number;
  vRot: number;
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
  private screenFlashColor = 'rgba(56, 189, 248, 0.25)';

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
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 10,
        life: 0.85 + Math.random() * 0.35,
        maxLife: 1.2,
        kind: 'paper',
        color: '#fffbeb',
        size: 11,
      });
    }
    this.spawnComicBurst(wx, wz, 'KPI +12! 卡纸爆飞!', '#38bdf8');
  }

  spawnElectricSurge(wx: number, wz: number, isError429 = false): void {
    this.screenFlashSec = isError429 ? 0.35 : 0.45;
    this.screenFlashColor = isError429
      ? 'rgba(239, 68, 68, 0.28)'
      : 'rgba(34, 211, 238, 0.26)';
    const col = isError429 ? '#ef4444' : '#22d3ee';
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
        rot: ang,
        vRot: 8,
        life: 0.55,
        maxLife: 0.55,
        kind: 'spark',
        color: i % 2 === 0 ? '#fde047' : col,
        size: 8,
      });
    }
    if (!isError429) {
      this.spawnComicBurst(wx, wz, '⚡ 重启成功 +350 Token!', '#22d3ee');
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
        color: '#38bdf8',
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
        rot: 0,
        vRot: 0,
        life: 0.65,
        maxLife: 0.65,
        kind: 'droplet',
        color: '#7dd3fc',
        size: 6,
      });
    }
    this.spawnComicBurst(wx, wz, '💧 吃瓜降压 -18!', '#38bdf8');
  }

  spawnGoldSynergyWave(wx: number, wz: number, text = '🥧 画大饼群体+10 KPI!'): void {
    this.rings.push({
      wx,
      wz,
      radiusM: 0.4,
      maxRadiusM: 5.5,
      life: 0.9,
      maxLife: 0.9,
      color: '#facc15',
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
        rot: ang,
        vRot: 5,
        life: 0.75,
        maxLife: 0.75,
        kind: 'star',
        color: '#fde047',
        size: 7,
      });
    }
    this.spawnComicBurst(wx, wz, text, '#fde047');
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
        rot: Math.random() * Math.PI,
        vRot: (Math.random() - 0.5) * 14,
        life: 0.7,
        maxLife: 0.7,
        kind: 'shard',
        color: '#fef08a',
        size: 9,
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

    // Expanding ground rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]!;
      r.life -= dt;
      if (r.life <= 0) {
        this.rings.splice(i, 1);
        continue;
      }
      const prog = 1 - r.life / r.maxLife;
      const rad = (r.radiusM + (r.maxRadiusM - r.radiusM) * prog) * pxPerM;
      const p = toScreen(r.wx, 0, r.wz);
      ctx.save();
      ctx.globalAlpha = 1 - prog;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rad, rad * 0.58, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Particles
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
      pt.rot += pt.vRot * dt;

      const sp = toScreen(pt.wx, pt.wy, pt.wz);
      const alpha = Math.min(1, (pt.life / pt.maxLife) * 1.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(sp.x, sp.y);
      ctx.rotate(pt.rot);

      if (pt.kind === 'paper' || pt.kind === 'shard') {
        inkRoundRect(ctx, -pt.size * 0.55, -pt.size * 0.4, pt.size * 1.1, pt.size * 0.8, 2, {
          fill: pt.color,
          stroke: INK,
          lineWidth: 1.8,
        });
      } else if (pt.kind === 'spark') {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(-pt.size, 0);
        ctx.lineTo(0, -pt.size * 0.45);
        ctx.lineTo(pt.size, 0);
        ctx.stroke();
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = 1.8;
        ctx.stroke();
      } else {
        inkCircle(ctx, 0, 0, pt.size * 0.55, {
          fill: pt.color,
          stroke: INK,
          lineWidth: 1.6,
        });
      }
      ctx.restore();
    }

    // Comic impact popups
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
      ctx.globalAlpha = Math.min(1, pop.life * 2.2);
      ctx.font = '950 13px "Segoe UI", sans-serif';
      const w = Math.max(82, ctx.measureText(pop.text).width + 18);
      inkRoundRect(ctx, sp.x - w / 2, sp.y - 13, w, 26, 9, {
        fill: pop.color,
        stroke: INK,
        lineWidth: 2.6,
      });
      ctx.fillStyle = INK;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pop.text, sp.x, sp.y);
      ctx.restore();
    }
  }
}
