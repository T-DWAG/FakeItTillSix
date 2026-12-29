import type { ActorState, BossState } from '../core/stateTypes.ts';
import { getRoleOrThrow } from '../data/registry.ts';
import { INK, drawOvalShadow, inkCircle, inkRoundRect } from './inkPrimitives.ts';
import {
  getBossSpriteKey,
  getLoadedArtImage,
  getRoleSpriteKey,
} from './spriteAtlas.ts';

/**
 * Illustrated 2D sprite compositor for workers and bosses.
 * Draws the hand-drawn ONI x GGD transparent PNG characters with lively motion,
 * directional flip, heat steam, smile mask, v18 frying pan, and boss vision cones.
 */

export type ScreenProjectFn = (wx: number, wy: number, wz: number) => { x: number; y: number };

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
  const scale = pxPerM / 42;

  // Workaholic red heatwave floor aura
  const auraM = getWorkaholicAuraRadius(actor);
  if (auraM > 0 && !actor.isCrazy) {
    const auraR = auraM * pxPerM * 0.85;
    const pulse = 0.88 + Math.sin(elapsedSec * 5.2) * 0.1;
    ctx.save();
    ctx.fillStyle = 'rgba(239, 68, 68, 0.08)';
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.5)';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y, auraR * pulse, auraR * 0.65 * pulse, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Subtle player floor highlight ring
  if (actor.isPlayer) {
    ctx.save();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y + 3 * scale, 22 * scale, 9 * scale, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  drawOvalShadow(ctx, pos.x, pos.y + 3 * scale, 20 * scale, 8 * scale, 0.34);

  const sprite = getLoadedArtImage(getRoleSpriteKey(actor.roleId));
  const isMoving =
    actor.anim === 'walk' || actor.anim === 'walk_panic' || actor.anim === 'crazy_run';
  const walkSpeed =
    actor.anim === 'crazy_run' ? 17 : actor.anim === 'walk_panic' ? 14 : 10;
  const hop = isMoving ? Math.abs(Math.sin(elapsedSec * walkSpeed + actor.position.x)) * 6 * scale : 0;
  const tilt = isMoving ? Math.sin(elapsedSec * walkSpeed + actor.position.x) * 0.07 : 0;
  const typingShake = actor.anim === 'typing' ? Math.sin(elapsedSec * 28) * 1.6 * scale : 0;

  const targetHeight = 82 * scale;
  const aspect = sprite ? sprite.naturalWidth / sprite.naturalHeight : 0.55;
  const drawW = targetHeight * aspect;
  const drawH = targetHeight;

  ctx.save();
  ctx.translate(pos.x + typingShake, pos.y - hop);

  if (actor.anim === 'slip_fall' || actor.controls.slipSec > 0) {
    ctx.translate(0, -14 * scale);
    ctx.rotate(1.18);
  } else {
    ctx.rotate(tilt);
  }

  // Flip sprite horizontally according to facing X
  const flipX = actor.facing.x < -0.15 ? -1 : 1;

  // Pot carried on back (if pot_v18 equipped or slow debuff)
  const hasPot =
    actor.inventory.includes('pot_v18') ||
    actor.slots.slot_back === 'pot_v18' ||
    actor.controls.slowSec > 0;
  if (hasPot) {
    const potImg = getLoadedArtImage('icon_pot_v18');
    if (potImg) {
      ctx.save();
      ctx.translate(-16 * flipX * scale, -38 * scale);
      ctx.rotate(-0.45 * flipX);
      const pw = 32 * scale;
      ctx.drawImage(potImg, -pw / 2, -pw / 2, pw, pw);
      ctx.restore();
    }
  }

  // Draw character sprite (or tinted red aura when overheating)
  ctx.save();
  ctx.scale(flipX, 1);
  if (sprite) {
    ctx.drawImage(sprite, -drawW / 2, -drawH, drawW, drawH);
    if (actor.heat >= 75) {
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = 'rgba(239, 68, 68, 0.25)';
      ctx.fillRect(-drawW / 2, -drawH, drawW, drawH);
    }
  } else {
    inkRoundRect(ctx, -16 * scale, -drawH, 32 * scale, drawH, 12, {
      fill: '#fde68a',
      stroke: INK,
      lineWidth: 2.8,
    });
  }
  ctx.restore();

  // Smile mask sticky note plastered onto upper face when masks > 0
  if (actor.masks > 0) {
    const maskImg = getLoadedArtImage('icon_smile_mask');
    if (maskImg) {
      const mw = 28 * scale;
      ctx.drawImage(maskImg, -mw / 2 + 2 * flipX * scale, -drawH * 0.78, mw, mw);
    }
  }

  // Anti-pot / reflect floating shield badge
  if (actor.reflectCharges > 0 || actor.slots.slot_back === 'anti_pot') {
    inkCircle(ctx, 18 * flipX * scale, -36 * scale, 9 * scale, {
      fill: '#60a5fa',
      stroke: INK,
      lineWidth: 2.2,
    });
  }

  // Pro golden halo above head
  if (actor.proUnlimitedTimerSec > 0) {
    ctx.save();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.ellipse(0, -drawH - 6 * scale, 14 * scale, 5 * scale, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Cartoon heat steam puffs from ears (like the red-faced guy in reference image!)
  if (actor.heat >= 68 && !actor.isCrazy) {
    const p = (elapsedSec * 2.4) % 1;
    ctx.save();
    ctx.globalAlpha = 1 - p;
    inkCircle(
      ctx,
      -20 * scale - p * 12 * scale,
      -drawH * 0.65 - p * 10 * scale,
      (4.5 + p * 3) * scale,
      { fill: '#ffffff', stroke: INK, lineWidth: 1.8 }
    );
    inkCircle(
      ctx,
      20 * scale + p * 12 * scale,
      -drawH * 0.65 - p * 10 * scale,
      (4.5 + p * 3) * scale,
      { fill: '#ffffff', stroke: INK, lineWidth: 1.8 }
    );
    ctx.restore();
  }

  // Stun / slip circling stars
  if (
    actor.anim === 'slip_fall' ||
    actor.controls.slipSec > 0 ||
    actor.controls.rootSec > 0 ||
    actor.controls.freezeSec > 0
  ) {
    for (let i = 0; i < 3; i++) {
      const ang = elapsedSec * 5 + (i * Math.PI * 2) / 3;
      const sx = Math.cos(ang) * 16 * scale;
      const sy = -drawH - 6 * scale + Math.sin(ang) * 4 * scale;
      inkCircle(ctx, sx, sy, 3.6 * scale, { fill: '#fde047', stroke: INK, lineWidth: 1.6 });
    }
  }

  ctx.restore();

  // Minimal clean name & heat strip above sprite
  const labelY = pos.y - hop - drawH - 16 * scale;
  const barW = 46 * scale;
  ctx.save();
  inkRoundRect(ctx, pos.x - barW / 2, labelY, barW, 7 * scale, 3.5, {
    fill: '#181c24',
    stroke: INK,
    lineWidth: 2,
  });
  const ratio = Math.max(0, Math.min(1, actor.heat / 100));
  ctx.fillStyle = ratio > 0.75 ? '#ef4444' : ratio > 0.45 ? '#f59e0b' : '#22c55e';
  ctx.fillRect(pos.x - barW / 2 + 1.5, labelY + 1.5, (barW - 3) * ratio, 7 * scale - 3);

  ctx.font = `900 ${Math.round(10 * scale)}px "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.strokeText(actor.name, pos.x, labelY - 4 * scale);
  ctx.fillStyle = actor.isPlayer ? '#fde047' : '#ffffff';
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
  const scale = pxPerM / 40;
  const enraged = boss.enragedTimerSec > 0 || boss.aggroTargetId !== null;
  const facingRad = Math.atan2(boss.facing.z, boss.facing.x);

  // Patrol / aggro floor vision wedge
  const coneRadius = (enraged ? 3.5 : 2.7) * pxPerM;
  const coneHalf = enraged ? 0.56 : 0.42;
  ctx.save();
  ctx.fillStyle = enraged ? 'rgba(239, 68, 68, 0.16)' : 'rgba(249, 115, 22, 0.11)';
  ctx.strokeStyle = enraged ? 'rgba(239, 68, 68, 0.48)' : 'rgba(249, 115, 22, 0.32)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pos.x, pos.y);
  ctx.arc(pos.x, pos.y, coneRadius, facingRad - coneHalf, facingRad + coneHalf);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  drawOvalShadow(ctx, pos.x, pos.y + 4 * scale, 24 * scale, 9 * scale, 0.36);

  const sprite = getLoadedArtImage(getBossSpriteKey(boss.kind));
  const hover = boss.kind === 'boss_ai' ? Math.sin(elapsedSec * 4.2) * 5 * scale : 0;
  const stride = boss.kind === 'boss_human' ? Math.abs(Math.sin(elapsedSec * 7.5)) * 4 * scale : 0;

  const targetHeight = (boss.kind === 'boss_ai' ? 88 : 96) * scale;
  const aspect = sprite ? sprite.naturalWidth / sprite.naturalHeight : 0.5;
  const drawW = targetHeight * aspect;
  const drawH = targetHeight;

  ctx.save();
  ctx.translate(pos.x, pos.y - hover - stride);

  if (boss.slipSec > 0) {
    ctx.translate(0, -14 * scale);
    ctx.rotate(0.95);
  }

  const flipX = boss.facing.x < -0.15 ? -1 : 1;
  ctx.save();
  ctx.scale(flipX, 1);
  if (sprite) {
    ctx.drawImage(sprite, -drawW / 2, -drawH, drawW, drawH);
  } else {
    inkRoundRect(ctx, -18 * scale, -drawH, 36 * scale, drawH, 10, {
      fill: '#334155',
      stroke: INK,
      lineWidth: 3,
    });
  }
  ctx.restore();

  if (enraged) {
    inkCircle(ctx, 20 * scale, -drawH + 8 * scale, 10 * scale, {
      fill: '#ef4444',
      stroke: INK,
      lineWidth: 2.4,
    });
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(13 * scale)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 20 * scale, -drawH + 8 * scale);
  }

  ctx.restore();

  const tag = boss.kind === 'boss_ai' ? 'AI 监工巡检' : '主管查岗';
  ctx.save();
  ctx.font = `900 ${Math.round(10.5 * scale)}px "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.strokeText(tag, pos.x, pos.y - drawH - 12 * scale);
  ctx.fillStyle = '#fca5a5';
  ctx.fillText(tag, pos.x, pos.y - drawH - 12 * scale);
  ctx.restore();
}
