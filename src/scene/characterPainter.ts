import type { ActorState, BossState } from '../core/stateTypes.ts';
import type { RoleId } from '../core/types.ts';
import { getRoleOrThrow } from '../data/registry.ts';
import { INK, drawOvalShadow, inkCircle, inkEllipse, inkRoundRect } from './inkPrimitives.ts';

/**
 * Hand-inked 2D chibi character and boss painters (ONI Klei head proportions + GGD cel outline).
 */

export type ScreenProjectFn = (wx: number, wy: number, wz: number) => { x: number; y: number };

const ROLE_PALETTE: Record<
  RoleId,
  { hoodie: string; shade: string; skin: string; hair: string }
> = {
  intern: { hoodie: '#22c55e', shade: '#15803d', skin: '#fde68a', hair: '#1e293b' },
  veteran: { hoodie: '#475569', shade: '#334155', skin: '#fed7aa', hair: '#64748b' },
  workaholic: { hoodie: '#ef4444', shade: '#b91c1c', skin: '#fecaca', hair: '#7f1d1d' },
  prompter: { hoodie: '#06b6d4', shade: '#0e7490', skin: '#fde68a', hair: '#0f172a' },
};

function getWorkaholicAuraRadius(actor: ActorState): number {
  if (actor.roleId !== 'workaholic') return 0;
  return getRoleOrThrow('workaholic').auraRadius || 2.8;
}

export function drawWorker(
  ctx: CanvasRenderingContext2D,
  actor: ActorState,
  elapsedSec: number,
  pxPerM: number,
  toScreen: ScreenProjectFn
): void {
  const pos = toScreen(actor.position.x, 0, actor.position.z);
  const scale = pxPerM / 46;

  // Workaholic red heatwave aura on the floor
  const auraM = getWorkaholicAuraRadius(actor);
  if (auraM > 0 && !actor.isCrazy) {
    const auraR = auraM * pxPerM;
    const pulse = 0.85 + Math.sin(elapsedSec * 5.2) * 0.12;
    ctx.save();
    ctx.fillStyle = 'rgba(239, 68, 68, 0.08)';
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.45)';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, auraR * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Player selection ground indicator ring
  if (actor.isPlayer) {
    ctx.save();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y + 4 * scale, 22 * scale, 10 * scale, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Soft oval shadow
  drawOvalShadow(ctx, pos.x, pos.y + 4 * scale, 18 * scale, 8 * scale, 0.3);

  const pal = ROLE_PALETTE[actor.roleId];
  const isMoving =
    actor.anim === 'walk' || actor.anim === 'walk_panic' || actor.anim === 'crazy_run';
  const walkSpeed =
    actor.anim === 'crazy_run' ? 17 : actor.anim === 'walk_panic' ? 14 : 9.5;
  const bob = isMoving ? Math.abs(Math.sin(elapsedSec * walkSpeed + actor.position.x)) * 5 * scale : 0;
  const swing = isMoving ? Math.sin(elapsedSec * walkSpeed + actor.position.x) * 6 * scale : 0;
  const typingJitter = actor.anim === 'typing' ? Math.sin(elapsedSec * 28) * 1.6 * scale : 0;

  ctx.save();
  ctx.translate(pos.x + typingJitter, pos.y - bob);

  if (actor.anim === 'slip_fall' || actor.controls.slipSec > 0) {
    ctx.translate(0, -10 * scale);
    ctx.rotate(1.15);
  }

  // Pot carried on back (inventory pot_v18, slot_back, or slow debuff)
  const hasPotOnBack =
    actor.inventory.includes('pot_v18') ||
    actor.slots.slot_back === 'pot_v18' ||
    actor.controls.slowSec > 0;
  if (hasPotOnBack) {
    inkEllipse(
      ctx,
      -12 * scale,
      -21 * scale,
      10 * scale,
      12 * scale,
      { fill: '#1e293b', stroke: INK, lineWidth: 2.4 },
      -0.3
    );
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-17 * scale, -24 * scale, 10 * scale, 5 * scale);
  }

  // Anti-pot shield attached on arm/back
  if (actor.reflectCharges > 0 || actor.slots.slot_back === 'anti_pot') {
    inkCircle(ctx, 13 * scale, -18 * scale, 8 * scale, {
      fill: '#60a5fa',
      stroke: INK,
      lineWidth: 2.2,
    });
  }

  // Alt-account clone badge at waist
  if (actor.altAccounts > 0 || actor.slots.slot_waist === 'alt_account') {
    inkRoundRect(ctx, 9 * scale, -10 * scale, 9 * scale, 11 * scale, 2, {
      fill: '#e0e7ff',
      stroke: INK,
      lineWidth: 1.8,
    });
  }

  // Little feet
  inkEllipse(ctx, -7 * scale + swing * 0.6, 0, 6.5 * scale, 4 * scale, {
    fill: '#1e293b',
    stroke: INK,
    lineWidth: 2.4,
  });
  inkEllipse(ctx, 7 * scale - swing * 0.6, 0, 6.5 * scale, 4 * scale, {
    fill: '#1e293b',
    stroke: INK,
    lineWidth: 2.4,
  });

  // Plump chibi torso
  inkRoundRect(ctx, -13 * scale, -26 * scale, 26 * scale, 24 * scale, 11 * scale, {
    fill: pal.hoodie,
    stroke: INK,
    lineWidth: 2.8,
    shadowShade: pal.shade,
  });

  // Tie / Lanyard detail
  if (actor.roleId === 'intern') {
    inkRoundRect(ctx, -4 * scale, -21 * scale, 8 * scale, 9 * scale, 2, {
      fill: '#ffffff',
      stroke: INK,
      lineWidth: 1.8,
    });
  } else if (actor.roleId === 'veteran') {
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-2.5 * scale, -23 * scale);
    ctx.lineTo(2.5 * scale, -23 * scale);
    ctx.lineTo(0, -11 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Stubby hands (raised overhead when crazy_run!)
  const handRaise = actor.anim === 'crazy_run' ? -18 * scale : 0;
  inkCircle(ctx, -15 * scale, -14 * scale + swing * 0.5 + handRaise, 4.8 * scale, {
    fill: pal.skin,
    stroke: INK,
    lineWidth: 2.4,
  });
  inkCircle(ctx, 15 * scale, -14 * scale - swing * 0.5 + handRaise, 4.8 * scale, {
    fill: pal.skin,
    stroke: INK,
    lineWidth: 2.4,
  });

  // Crazy keyboard held overhead!
  if (actor.anim === 'crazy_run' || actor.isCrazy) {
    inkRoundRect(ctx, -18 * scale, -56 * scale, 36 * scale, 11 * scale, 3, {
      fill: '#334155',
      stroke: INK,
      lineWidth: 2.4,
    });
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(-14 * scale, -53 * scale, 28 * scale, 5 * scale);
  }

  // Big Klei-style chibi head
  const headY = -36 * scale;
  const headR = 16.5 * scale;
  const headTint = actor.heat >= 75 ? '#fda4af' : pal.skin;
  inkCircle(ctx, 0, headY, headR, {
    fill: headTint,
    stroke: INK,
    lineWidth: 3,
    highlight: 'rgba(255,255,255,0.22)',
  });

  // Hair silhouette per role
  ctx.save();
  ctx.fillStyle = pal.hair;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  if (actor.roleId === 'workaholic') {
    ctx.moveTo(-15 * scale, headY - 4 * scale);
    ctx.lineTo(-10 * scale, headY - 22 * scale);
    ctx.lineTo(-3 * scale, headY - 14 * scale);
    ctx.lineTo(4 * scale, headY - 24 * scale);
    ctx.lineTo(10 * scale, headY - 14 * scale);
    ctx.lineTo(16 * scale, headY - 19 * scale);
    ctx.lineTo(14 * scale, headY - 2 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (actor.roleId === 'veteran') {
    ctx.arc(-14 * scale, headY - 4 * scale, 5 * scale, 0, Math.PI * 2);
    ctx.arc(14 * scale, headY - 4 * scale, 5 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.arc(0, headY - 5 * scale, headR * 0.96, Math.PI * 1.02, Math.PI * 1.98);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // Forced-smile mask or expressive chibi face
  if (actor.masks > 0) {
    inkRoundRect(ctx, -13 * scale, headY - 8 * scale, 26 * scale, 20 * scale, 8 * scale, {
      fill: '#fef08a',
      stroke: INK,
      lineWidth: 2.5,
    });
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-8 * scale, headY - 1 * scale);
    ctx.quadraticCurveTo(-5 * scale, headY - 5 * scale, -2 * scale, headY - 1 * scale);
    ctx.moveTo(2 * scale, headY - 1 * scale);
    ctx.quadraticCurveTo(5 * scale, headY - 5 * scale, 8 * scale, headY - 1 * scale);
    ctx.moveTo(-7 * scale, headY + 4 * scale);
    ctx.quadraticCurveTo(0, headY + 11 * scale, 7 * scale, headY + 4 * scale);
    ctx.stroke();
    if (actor.masks === 1) {
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(6 * scale, headY - 6 * scale);
      ctx.lineTo(3 * scale, headY + 1 * scale);
      ctx.lineTo(7 * scale, headY + 5 * scale);
      ctx.stroke();
    }
  } else {
    if (actor.isCrazy) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-7 * scale, headY - 3 * scale);
      ctx.lineTo(-3 * scale, headY + 1 * scale);
      ctx.moveTo(-3 * scale, headY - 3 * scale);
      ctx.lineTo(-7 * scale, headY + 1 * scale);
      ctx.moveTo(3 * scale, headY - 3 * scale);
      ctx.lineTo(7 * scale, headY + 1 * scale);
      ctx.moveTo(7 * scale, headY - 3 * scale);
      ctx.lineTo(3 * scale, headY + 1 * scale);
      ctx.stroke();
    } else {
      inkCircle(ctx, -5.5 * scale, headY - 1 * scale, 2.5 * scale, { fill: INK, lineWidth: 0 });
      inkCircle(ctx, 5.5 * scale, headY - 1 * scale, 2.5 * scale, { fill: INK, lineWidth: 0 });
      if (actor.roleId === 'veteran' || actor.roleId === 'prompter') {
        ctx.strokeStyle = actor.roleId === 'prompter' ? '#06b6d4' : INK;
        ctx.lineWidth = 1.8;
        ctx.strokeRect(-10 * scale, headY - 5 * scale, 8 * scale, 7 * scale);
        ctx.strokeRect(2 * scale, headY - 5 * scale, 8 * scale, 7 * scale);
      }
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (actor.heat >= 70) {
      ctx.moveTo(-5 * scale, headY + 7 * scale);
      ctx.quadraticCurveTo(0, headY + 4 * scale, 5 * scale, headY + 7 * scale);
    } else {
      ctx.moveTo(-4 * scale, headY + 6 * scale);
      ctx.lineTo(4 * scale, headY + 6 * scale);
    }
    ctx.stroke();
  }

  // ANC Headset earmuffs
  if (actor.ancTimerSec > 0) {
    inkRoundRect(ctx, -19 * scale, headY - 7 * scale, 6 * scale, 13 * scale, 3, {
      fill: '#9333ea',
      stroke: INK,
      lineWidth: 2.2,
    });
    inkRoundRect(ctx, 13 * scale, headY - 7 * scale, 6 * scale, 13 * scale, 3, {
      fill: '#9333ea',
      stroke: INK,
      lineWidth: 2.2,
    });
  }

  // Steam / Sweat particles on high heat
  if (actor.heat >= 55 && !actor.isCrazy) {
    const steamPhase = (elapsedSec * 2.2) % 1;
    ctx.save();
    ctx.globalAlpha = 1 - steamPhase;
    inkCircle(
      ctx,
      15 * scale + steamPhase * 6 * scale,
      headY - 10 * scale - steamPhase * 12 * scale,
      (actor.heat >= 75 ? 4.2 : 2.8) * scale,
      { fill: actor.heat >= 75 ? '#fee2e2' : '#bae6fd', stroke: INK, lineWidth: 1.5 }
    );
    ctx.restore();
  }

  // Pro Unlimited golden halo
  if (actor.proUnlimitedTimerSec > 0) {
    ctx.save();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, headY - 19 * scale, 11 * scale, 4 * scale, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Comic stars if slipped / rooted / frozen
  if (
    actor.anim === 'slip_fall' ||
    actor.controls.slipSec > 0 ||
    actor.controls.rootSec > 0 ||
    actor.controls.freezeSec > 0
  ) {
    for (let i = 0; i < 3; i++) {
      const ang = elapsedSec * 5 + (i * Math.PI * 2) / 3;
      const sx = Math.cos(ang) * 14 * scale;
      const sy = headY - 22 * scale + Math.sin(ang) * 4 * scale;
      inkCircle(ctx, sx, sy, 3.2 * scale, { fill: '#fde047', stroke: INK, lineWidth: 1.6 });
    }
  }

  // Meeting lasso tether badge
  if (actor.controls.rootSec > 0) {
    ctx.save();
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, -14 * scale, 16 * scale, 6 * scale, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();

  // Crisp comic mini nameplate + heat strip above head
  const labelY = pos.y - bob - 63 * scale;
  const barW = 46 * scale;
  ctx.save();
  inkRoundRect(ctx, pos.x - barW / 2, labelY, barW, 8 * scale, 4, {
    fill: '#0f172a',
    stroke: INK,
    lineWidth: 2,
  });
  const ratio = Math.max(0, Math.min(1, actor.heat / 100));
  ctx.fillStyle = ratio > 0.75 ? '#ef4444' : ratio > 0.45 ? '#f59e0b' : '#22c55e';
  ctx.fillRect(pos.x - barW / 2 + 2, labelY + 2, (barW - 4) * ratio, 8 * scale - 4);

  ctx.font = `bold ${Math.round(10 * scale)}px "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  ctx.fillText(actor.name, pos.x + 1, labelY - 3 * scale);
  ctx.fillStyle = actor.isPlayer ? '#fde047' : '#f8fafc';
  ctx.fillText(actor.name, pos.x, labelY - 4 * scale);
  ctx.restore();
}

export function drawBoss(
  ctx: CanvasRenderingContext2D,
  boss: BossState,
  elapsedSec: number,
  pxPerM: number,
  toScreen: ScreenProjectFn
): void {
  const pos = toScreen(boss.position.x, 0, boss.position.z);
  const scale = pxPerM / 44;
  const enraged = boss.enragedTimerSec > 0 || boss.aggroTargetId !== null;
  const facingRad = Math.atan2(boss.facing.z, boss.facing.x);

  // Inspection / patrol cone on floor
  const coneRadius = (enraged ? 3.6 : 2.8) * pxPerM;
  const coneHalf = enraged ? 0.58 : 0.42;
  ctx.save();
  ctx.fillStyle = enraged ? 'rgba(239, 68, 68, 0.16)' : 'rgba(249, 115, 22, 0.12)';
  ctx.strokeStyle = enraged ? 'rgba(239, 68, 68, 0.5)' : 'rgba(249, 115, 22, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pos.x, pos.y);
  ctx.arc(pos.x, pos.y, coneRadius, facingRad - coneHalf, facingRad + coneHalf);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  drawOvalShadow(ctx, pos.x, pos.y + 6 * scale, 24 * scale, 10 * scale, 0.34);

  const hover = boss.kind === 'boss_ai' ? Math.sin(elapsedSec * 4.2) * 5 * scale : 0;
  const stride = boss.kind === 'boss_human' ? Math.abs(Math.sin(elapsedSec * 7)) * 3 * scale : 0;

  ctx.save();
  ctx.translate(pos.x, pos.y - hover - stride);

  if (boss.slipSec > 0) {
    ctx.rotate(0.75);
  }

  if (boss.kind === 'boss_ai') {
    for (const lx of [-13, 13]) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4 * scale;
      ctx.beginPath();
      ctx.moveTo(lx * scale * 0.6, -10 * scale);
      ctx.lineTo(lx * scale * 1.1, 2 * scale);
      ctx.stroke();
    }
    inkRoundRect(ctx, -20 * scale, -48 * scale, 40 * scale, 34 * scale, 7 * scale, {
      fill: '#0f172a',
      stroke: INK,
      lineWidth: 3.2,
    });
    inkRoundRect(ctx, -15 * scale, -43 * scale, 30 * scale, 22 * scale, 4 * scale, {
      fill: enraged ? '#7f1d1d' : '#134e4a',
      stroke: INK,
      lineWidth: 2,
    });
    ctx.fillStyle = enraged ? '#f87171' : '#5eead4';
    ctx.fillRect(-10 * scale, -36 * scale, 7 * scale, 4 * scale);
    ctx.fillRect(3 * scale, -36 * scale, 7 * scale, 4 * scale);
    ctx.fillRect(-6 * scale, -28 * scale, 12 * scale, 3 * scale);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, -48 * scale);
    ctx.lineTo(0, -58 * scale);
    ctx.stroke();
    inkCircle(ctx, 0, -59 * scale, 4.5 * scale, {
      fill: enraged ? '#ef4444' : '#2dd4bf',
      stroke: INK,
      lineWidth: 2.2,
    });
  } else {
    inkRoundRect(ctx, -17 * scale, -31 * scale, 34 * scale, 29 * scale, 10 * scale, {
      fill: '#1e293b',
      stroke: INK,
      lineWidth: 3,
      shadowShade: '#0f172a',
    });
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(-3 * scale, -28 * scale);
    ctx.lineTo(3 * scale, -28 * scale);
    ctx.lineTo(0, -10 * scale);
    ctx.closePath();
    ctx.fill();
    inkCircle(ctx, 0, -44 * scale, 18 * scale, {
      fill: '#fdba74',
      stroke: INK,
      lineWidth: 3.2,
    });
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.2 * scale;
    ctx.beginPath();
    ctx.moveTo(-10 * scale, -49 * scale);
    ctx.lineTo(0, -46 * scale);
    ctx.lineTo(10 * scale, -49 * scale);
    ctx.stroke();
    inkCircle(ctx, -6 * scale, -43 * scale, 2.5 * scale, { fill: INK, lineWidth: 0 });
    inkCircle(ctx, 6 * scale, -43 * scale, 2.5 * scale, { fill: INK, lineWidth: 0 });
    ctx.beginPath();
    ctx.moveTo(-6 * scale, -35 * scale);
    ctx.quadraticCurveTo(0, -39 * scale, 6 * scale, -35 * scale);
    ctx.stroke();
  }

  if (enraged) {
    inkCircle(ctx, 18 * scale, -56 * scale, 9 * scale, {
      fill: '#ef4444',
      stroke: INK,
      lineWidth: 2.4,
    });
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.round(12 * scale)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 18 * scale, -56 * scale);
  }

  ctx.restore();

  ctx.save();
  ctx.font = `bold ${Math.round(10.5 * scale)}px "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ef4444';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  const tag = boss.kind === 'boss_ai' ? 'AI 监工巡检' : '主管查岗';
  ctx.strokeText(tag, pos.x, pos.y - 68 * scale);
  ctx.fillText(tag, pos.x, pos.y - 68 * scale);
  ctx.restore();
}
