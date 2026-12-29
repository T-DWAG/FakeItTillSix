import type { ActorState, BossState } from '../core/stateTypes.ts';
import { getRoleOrThrow } from '../data/registry.ts';
import {
  computeGroundedStride,
  getSplitCharacterRig,
  type SplitCharacterRig,
} from '../pixel/characterRig.ts';
import { PAL } from '../pixel/palette.ts';
import { getBossHdKey, getHdPixelImage, getRoleHdKey } from '../pixel/pixelAtlas.ts';
import {
  getAttachmentPixelSprite,
  getBossSprite,
  getWorkerSprite,
} from '../pixel/pixelSprites.ts';

export type ScreenProjectFn = (wx: number, wy: number, wz: number) => { x: number; y: number };

interface DustPuff {
  wx: number;
  wz: number;
  vx: number;
  vy: number;
  wy: number;
  life: number;
}

interface ActorVisualMotion {
  prevX: number;
  prevZ: number;
  walkPhase: number;
  speedNorm: number;
  lastSinSign: number;
  dustPuffs: DustPuff[];
}

const motionMap = new Map<string, ActorVisualMotion>();

export function resetCharacterMotionState(): void {
  motionMap.clear();
}

function updateMotion(
  id: string,
  wx: number,
  wz: number,
  dt: number,
  toScreen: ScreenProjectFn,
  ctx: CanvasRenderingContext2D
): ActorVisualMotion {
  let m = motionMap.get(id);
  if (!m) {
    m = {
      prevX: wx,
      prevZ: wz,
      walkPhase: 0,
      speedNorm: 0,
      lastSinSign: 1,
      dustPuffs: [],
    };
    motionMap.set(id, m);
  }

  const dx = wx - m.prevX;
  const dz = wz - m.prevZ;
  const ds = Math.hypot(dx, dz);
  m.prevX = wx;
  m.prevZ = wz;

  const validMove = ds < 3.0;
  const instSpeed = validMove && dt > 0.001 ? Math.min(1, ds / (dt * 4.0)) : 0;
  const smooth = Math.min(1, dt * 14);
  m.speedNorm += (instSpeed - m.speedNorm) * smooth;
  if (m.speedNorm < 0.025 && instSpeed === 0) m.speedNorm = 0;

  if (validMove && ds > 0.001) {
    m.walkPhase += ds * 4.6;
    const sign = Math.sin(m.walkPhase) >= 0 ? 1 : -1;
    if (sign !== m.lastSinSign && m.speedNorm > 0.25) {
      m.lastSinSign = sign;
      for (let i = 0; i < 2; i++) {
        m.dustPuffs.push({
          wx: wx + (Math.random() - 0.5) * 0.25,
          wz: wz + (Math.random() - 0.5) * 0.12,
          vx: -(dx / Math.max(0.01, ds)) * (0.4 + Math.random() * 0.4),
          vy: 0.4 + Math.random() * 0.35,
          wy: 0.02,
          life: 0.32,
        });
      }
    }
  }

  // Update & render grounded heel-strike dust puffs
  for (let i = m.dustPuffs.length - 1; i >= 0; i--) {
    const p = m.dustPuffs[i]!;
    p.life -= dt;
    if (p.life <= 0) {
      m.dustPuffs.splice(i, 1);
      continue;
    }
    p.wx += p.vx * dt;
    p.wy += p.vy * dt;
    const sp = toScreen(p.wx, p.wy, p.wz);
    ctx.fillStyle = `rgba(245, 232, 206, ${Math.min(1, p.life * 3).toFixed(2)})`;
    ctx.fillRect(Math.round(sp.x - 2), Math.round(sp.y - 3), 4, 4);
  }

  return m;
}

function drawGroundedShadow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  width: number,
  leftX: number,
  rightX: number
): void {
  const halfW = Math.round(width * 0.5);
  const offset = Math.round((leftX + rightX) * 0.5);
  ctx.fillStyle = 'rgba(18, 16, 29, 0.34)';
  ctx.fillRect(cx + offset - halfW, cy - 3, width, 6);
  ctx.fillStyle = 'rgba(18, 16, 29, 0.52)';
  ctx.fillRect(cx + offset - Math.round(halfW * 0.72), cy - 2, Math.round(width * 0.72), 4);
}

function drawPlayerCornerBrackets(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  ctx.fillStyle = PAL.B2;
  ctx.fillRect(cx - 24, cy - 4, 7, 2);
  ctx.fillRect(cx - 24, cy - 4, 2, 5);
  ctx.fillRect(cx + 17, cy - 4, 7, 2);
  ctx.fillRect(cx + 22, cy - 4, 2, 5);

  ctx.fillStyle = PAL.Y2;
  ctx.fillRect(cx - 24, cy + 3, 7, 2);
  ctx.fillRect(cx - 24, cy, 2, 5);
  ctx.fillRect(cx + 17, cy + 3, 7, 2);
  ctx.fillRect(cx + 22, cy, 2, 5);
}

function drawArticulatedRig(
  ctx: CanvasRenderingContext2D,
  rig: SplitCharacterRig,
  targetH: number,
  pose: ReturnType<typeof computeGroundedStride>,
  idleBreathY: number
): void {
  const s = targetH / rig.naturalHeight;
  const fullW = rig.naturalWidth * s;
  const hipScreenY = (-rig.naturalHeight + rig.hipY) * s;

  // 1. Left & right articulated legs (planted stance foot ALWAYS has liftY === 0 -> flush at y = 0!)
  ctx.drawImage(
    rig.leftLeg,
    Math.round(-fullW * 0.5 + pose.leftFootX),
    Math.round(hipScreenY + pose.leftFootLiftY),
    Math.round(rig.leftLeg.width * s),
    Math.round(rig.leftLeg.height * s)
  );
  ctx.drawImage(
    rig.rightLeg,
    Math.round(-fullW * 0.5 + rig.splitX * s + pose.rightFootX),
    Math.round(hipScreenY + pose.rightFootLiftY),
    Math.round(rig.rightLeg.width * s),
    Math.round(rig.rightLeg.height * s)
  );

  // 2. Upper torso & head with inverted-pendulum bob + subtle forward lean around hip pivot
  ctx.save();
  ctx.translate(0, Math.round(hipScreenY + pose.torsoBobY + idleBreathY));
  if (pose.torsoLeanRad !== 0) {
    ctx.rotate(pose.torsoLeanRad);
  }
  ctx.drawImage(
    rig.upper,
    Math.round(-fullW * 0.5),
    Math.round(-rig.hipY * s),
    Math.round(fullW),
    Math.round(rig.upper.height * s)
  );
  ctx.restore();
}

export function drawWorker(
  ctx: CanvasRenderingContext2D,
  actor: ActorState,
  elapsedSec: number,
  dt: number,
  pxPerM: number,
  toScreen: ScreenProjectFn
): void {
  const pos = toScreen(actor.position.x, 0, actor.position.z);

  if (actor.roleId === 'workaholic' && !actor.isCrazy) {
    const auraR = (getRoleOrThrow('workaholic').auraRadius || 2.8) * pxPerM;
    const blink = Math.floor(elapsedSec * 4) % 2 === 0;
    ctx.save();
    ctx.strokeStyle = blink ? PAL.R2 : PAL.R1;
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 5]);
    ctx.strokeRect(
      Math.round(pos.x - auraR * 0.72),
      Math.round(pos.y - auraR * 0.45),
      Math.round(auraR * 1.44),
      Math.round(auraR * 0.9)
    );
    ctx.restore();
  }

  const motion = updateMotion(actor.id, actor.position.x, actor.position.z, dt, toScreen, ctx);
  const pose = computeGroundedStride(motion.walkPhase, motion.speedNorm);
  const idleBreathY =
    motion.speedNorm < 0.05 ? (Math.sin(elapsedSec * 2.4 + actor.position.x) > 0.35 ? -1 : 0) : 0;

  drawGroundedShadow(ctx, pos.x, pos.y, 40, pose.leftFootX, pose.rightFootX);
  if (actor.isPlayer) {
    drawPlayerCornerBrackets(ctx, pos.x, pos.y);
  }

  const hdKey = getRoleHdKey(actor.roleId);
  const hdImg = getHdPixelImage(hdKey);
  const rig = hdImg ? getSplitCharacterRig(hdKey, hdImg) : null;
  const targetH = 74;
  const flipX = actor.facing.x < -0.15 ? -1 : 1;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(pos.x, pos.y);

  const isSlipped = actor.anim === 'slip_fall' || actor.controls.slipSec > 0;
  if (isSlipped) {
    ctx.translate(0, -10);
    ctx.rotate(1.32);
  }

  // Pot carried on back (bob synced with torso)
  const hasPot =
    actor.inventory.includes('pot_v18') ||
    actor.slots.slot_back === 'pot_v18' ||
    actor.controls.slowSec > 0;
  if (hasPot) {
    const pot = getAttachmentPixelSprite('back_pot');
    if (pot) {
      const pw = pot.width * 3;
      const ph = pot.height * 3;
      ctx.drawImage(
        pot,
        Math.round(-16 * flipX - pw / 2),
        Math.round(-targetH * 0.64 + pose.torsoBobY + idleBreathY),
        pw,
        ph
      );
    }
  }

  ctx.save();
  ctx.scale(flipX, 1);
  if (rig) {
    drawArticulatedRig(ctx, rig, targetH, isSlipped ? computeGroundedStride(0, 0) : pose, isSlipped ? 0 : idleBreathY);
  } else if (hdImg) {
    const drawW = Math.round((hdImg.naturalWidth / hdImg.naturalHeight) * targetH);
    ctx.drawImage(hdImg, Math.round(-drawW / 2), -targetH, drawW, targetH);
  } else {
    const fb = getWorkerSprite(actor.roleId, motion.speedNorm > 0.2 ? Math.floor(elapsedSec * 6) & 1 : 0);
    if (fb) ctx.drawImage(fb, -27, -54, 54, 54);
  }
  ctx.restore();

  const headBob = Math.round(pose.torsoBobY + idleBreathY);

  // Overheat ear steam pixels
  if (actor.heat >= 70 && !actor.isCrazy) {
    const p = Math.floor(elapsedSec * 5) % 3;
    ctx.fillStyle = PAL.K;
    ctx.fillRect(Math.round(-24 - p * 4), Math.round(-targetH * 0.72 - p * 4 + headBob), 10, 10);
    ctx.fillStyle = PAL.W;
    ctx.fillRect(Math.round(-22 - p * 4), Math.round(-targetH * 0.72 - p * 4 + 2 + headBob), 6, 6);
    ctx.fillStyle = PAL.K;
    ctx.fillRect(Math.round(16 + p * 4), Math.round(-targetH * 0.72 - p * 4 + headBob), 10, 10);
    ctx.fillStyle = PAL.W;
    ctx.fillRect(Math.round(18 + p * 4), Math.round(-targetH * 0.72 - p * 4 + 2 + headBob), 6, 6);
  }

  // Forced-smile sticky note mask
  if (actor.masks > 0) {
    const mask = getAttachmentPixelSprite('smile_mask');
    if (mask) {
      const mw = mask.width * 3;
      const mh = mask.height * 3;
      ctx.drawImage(mask, Math.round(-mw / 2 + 2 * flipX), Math.round(-targetH * 0.8 + headBob), mw, mh);
    }
  }

  // Crazy keyboard overhead
  if (actor.anim === 'crazy_run' || actor.isCrazy) {
    const kb = getAttachmentPixelSprite('crazy_keyboard');
    if (kb) {
      const kw = kb.width * 3;
      const kh = kb.height * 3;
      ctx.drawImage(kb, Math.round(-kw / 2), Math.round(-targetH - kh - 2 + headBob), kw, kh);
    }
  }

  if (actor.reflectCharges > 0) {
    ctx.fillStyle = PAL.K;
    ctx.fillRect(Math.round(18 * flipX), Math.round(-targetH * 0.5 + headBob), 14, 16);
    ctx.fillStyle = PAL.B2;
    ctx.fillRect(Math.round(18 * flipX + 2), Math.round(-targetH * 0.5 + 2 + headBob), 10, 12);
  }

  ctx.restore();

  // Nameplate + heat strip
  const labelY = Math.round(pos.y - targetH - 12 + headBob);
  const barW = 46;
  ctx.save();
  ctx.fillStyle = PAL.K;
  ctx.fillRect(Math.round(pos.x - barW / 2), labelY, barW, 7);
  const ratio = Math.max(0, Math.min(1, actor.heat / 100));
  ctx.fillStyle = ratio > 0.75 ? PAL.R2 : ratio > 0.45 ? PAL.Y2 : PAL.G2;
  ctx.fillRect(Math.round(pos.x - barW / 2 + 2), labelY + 2, Math.round((barW - 4) * ratio), 3);

  ctx.font = 'bold 11px monospace, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = PAL.K;
  ctx.fillText(actor.name, Math.round(pos.x + 1), labelY - 3);
  ctx.fillStyle = actor.isPlayer ? PAL.Y1 : PAL.W;
  ctx.fillText(actor.name, Math.round(pos.x), labelY - 4);
  ctx.restore();
}

export function drawBoss(
  ctx: CanvasRenderingContext2D,
  boss: BossState,
  elapsedSec: number,
  dt: number,
  pxPerM: number,
  toScreen: ScreenProjectFn
): void {
  const pos = toScreen(boss.position.x, 0, boss.position.z);
  const enraged = boss.enragedTimerSec > 0 || boss.aggroTargetId !== null;
  const facingRad = Math.atan2(boss.facing.z, boss.facing.x);

  const coneRadius = (enraged ? 3.5 : 2.7) * pxPerM;
  ctx.save();
  ctx.fillStyle = enraged ? 'rgba(239, 68, 68, 0.22)' : 'rgba(245, 166, 91, 0.16)';
  ctx.beginPath();
  ctx.moveTo(pos.x, pos.y);
  ctx.arc(pos.x, pos.y, coneRadius, facingRad - 0.45, facingRad + 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const motion = updateMotion('boss', boss.position.x, boss.position.z, dt, toScreen, ctx);
  const pose = computeGroundedStride(motion.walkPhase, motion.speedNorm);
  drawGroundedShadow(ctx, pos.x, pos.y, 46, pose.leftFootX, pose.rightFootX);

  const hdKey = getBossHdKey(boss.kind);
  const hdImg = getHdPixelImage(hdKey);
  const rig = hdImg ? getSplitCharacterRig(hdKey, hdImg) : null;
  const targetH = boss.kind === 'boss_ai' ? 76 : 84;
  const flipX = boss.facing.x < -0.15 ? -1 : 1;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(pos.x, pos.y);

  const isSlipped = boss.slipSec > 0;
  if (isSlipped) {
    ctx.translate(0, -12);
    ctx.rotate(1.25);
  }

  ctx.save();
  ctx.scale(flipX, 1);
  if (rig) {
    drawArticulatedRig(ctx, rig, targetH, isSlipped ? computeGroundedStride(0, 0) : pose, 0);
  } else if (hdImg) {
    const drawW = Math.round((hdImg.naturalWidth / hdImg.naturalHeight) * targetH);
    ctx.drawImage(hdImg, Math.round(-drawW / 2), -targetH, drawW, targetH);
  } else {
    const fb = getBossSprite(boss.kind, Math.floor(elapsedSec * 5) & 1);
    if (fb) ctx.drawImage(fb, -32, -64, 64, 64);
  }
  ctx.restore();

  if (enraged) {
    const by = Math.round(-targetH + pose.torsoBobY);
    ctx.fillStyle = PAL.K;
    ctx.fillRect(18, by - 4, 16, 18);
    ctx.fillStyle = PAL.R2;
    ctx.fillRect(20, by - 2, 12, 14);
    ctx.fillStyle = PAL.W;
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('!', 26, by + 9);
  }

  ctx.restore();

  const tag = boss.kind === 'boss_ai' ? 'AI 监工' : '主管查岗';
  ctx.save();
  ctx.font = 'bold 11px monospace, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = PAL.K;
  ctx.fillText(tag, Math.round(pos.x + 1), Math.round(pos.y - targetH - 6 + pose.torsoBobY));
  ctx.fillStyle = PAL.R1;
  ctx.fillText(tag, Math.round(pos.x), Math.round(pos.y - targetH - 7 + pose.torsoBobY));
  ctx.restore();
}
