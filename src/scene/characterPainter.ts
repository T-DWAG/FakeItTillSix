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
  lastFlipX: 1 | -1;
  dustPuffs: DustPuff[];
}

const motionMap = new Map<string, ActorVisualMotion>();

export function resetCharacterMotionState(): void {
  motionMap.clear();
}

function resolveStableFlipX(motion: ActorVisualMotion, facingX: number): 1 | -1 {
  if (facingX < -0.28) {
    motion.lastFlipX = -1;
  } else if (facingX > 0.28) {
    motion.lastFlipX = 1;
  }
  return motion.lastFlipX;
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
      lastFlipX: 1,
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

interface ActionKinematics {
  offsetX: number;
  offsetY: number;
  scaleX: number;
  scaleY: number;
  rotateRad: number;
  freezeStride: boolean;
  actionTag: string | null;
  actionTagBg: string;
}

function computeActionKinematics(
  actor: ActorState,
  elapsedSec: number,
  flipX: number
): ActionKinematics {
  const base: ActionKinematics = {
    offsetX: 0,
    offsetY: 0,
    scaleX: 1,
    scaleY: 1,
    rotateRad: 0,
    freezeStride: false,
    actionTag: null,
    actionTagBg: PAL.Y1,
  };

  if (actor.anim === 'slip_fall' || actor.controls.slipSec > 0) {
    return { ...base, offsetY: -10, rotateRad: 1.32, freezeStride: true };
  }

  switch (actor.anim) {
    case 'typing': {
      const jitterX = Math.sin(elapsedSec * 30) * 1.4;
      const jitterY = Math.abs(Math.cos(elapsedSec * 24)) * 1.4;
      const isPro = actor.activeChannel?.kind === 'pro';
      return {
        ...base,
        offsetX: Math.round(jitterX),
        offsetY: Math.round(jitterY),
        scaleX: 1.03,
        scaleY: 0.89,
        rotateRad: 0.06 * flipX + Math.sin(elapsedSec * 28) * 0.025,
        freezeStride: true,
        actionTag: isPro ? '⚡ Pro狂飙!' : '⌨️ 狂敲KPI...',
        actionTagBg: isPro ? PAL.T1 : PAL.B1,
      };
    }
    case 'toilet_squat': {
      return {
        ...base,
        offsetY: 3,
        scaleX: 1.1,
        scaleY: 0.72,
        rotateRad: Math.sin(elapsedSec * 3.5) * 0.05,
        freezeStride: true,
        actionTag: '🧻 蹲坑刷手机…',
        actionTagBg: PAL.G1,
      };
    }
    case 'draw_pie': {
      const bounce = Math.abs(Math.sin(elapsedSec * 12));
      return {
        ...base,
        offsetY: Math.round(-bounce * 4),
        scaleX: 1 - bounce * 0.04,
        scaleY: 1 + bounce * 0.08,
        rotateRad: Math.sin(elapsedSec * 14) * 0.14,
        freezeStride: true,
        actionTag: '🥧 明年一定上市!!',
        actionTagBg: PAL.Y1,
      };
    }
    case 'drink_sip': {
      const gulp = Math.sin(elapsedSec * 16);
      return {
        ...base,
        offsetY: Math.round(gulp * 1.5),
        scaleX: 0.98,
        scaleY: 1.03,
        rotateRad: -0.14 * flipX + gulp * 0.05,
        freezeStride: true,
        actionTag: '☕ 续命-红温!',
        actionTagBg: PAL.B1,
      };
    }
    case 'kick_printer': {
      const lunge = Math.sin(elapsedSec * 22);
      return {
        ...base,
        offsetX: Math.round(lunge * 5 * flipX),
        rotateRad: 0.16 * flipX,
        freezeStride: true,
        actionTag: '💥 咚! 卡纸修复!',
        actionTagBg: PAL.O1,
      };
    }
    case 'pull_lever': {
      const heave = 0.5 + 0.5 * Math.sin(elapsedSec * 18);
      return {
        ...base,
        offsetY: Math.round(heave * 2),
        scaleX: 1.06,
        scaleY: 0.86 + heave * 0.04,
        rotateRad: -0.08 * flipX,
        freezeStride: true,
        actionTag: '⚡ 拉闸断电!',
        actionTagBg: PAL.T1,
      };
    }
    case 'sofa_nap': {
      const sway = Math.sin(elapsedSec * 2.5) * 0.04;
      return {
        ...base,
        offsetY: 4,
        scaleX: 1.06,
        scaleY: 0.82,
        rotateRad: 0.24 * flipX + sway,
        freezeStride: true,
        actionTag: '🛋️ 沙发躺平摸鱼…',
        actionTagBg: PAL.P1,
      };
    }
    case 'rummage': {
      const dig = Math.sin(elapsedSec * 22);
      return {
        ...base,
        offsetX: Math.round(dig * 2),
        offsetY: 3,
        scaleX: 1.06,
        scaleY: 0.82,
        rotateRad: 0.14 * flipX + dig * 0.08,
        freezeStride: true,
        actionTag: '🗑️ 废纸篓翻宝!',
        actionTagBg: PAL.Y1,
      };
    }
    case 'spray_foam': {
      const recoil = Math.sin(elapsedSec * 26);
      return {
        ...base,
        offsetX: Math.round(-recoil * 3 * flipX),
        scaleX: 1.05,
        scaleY: 0.94,
        rotateRad: -0.1 * flipX,
        freezeStride: true,
        actionTag: '🧯 干粉物理降温!!',
        actionTagBg: PAL.W,
      };
    }
    case 'throw_slap':
      return {
        ...base,
        offsetX: 6 * flipX,
        offsetY: -2,
        rotateRad: 0.22 * flipX,
        freezeStride: true,
      };
    case 'interact':
      return {
        ...base,
        scaleY: 0.95,
        rotateRad: 0.08 * flipX,
        freezeStride: true,
      };
    default:
      return base;
  }
}

function drawActionPropOverlay(
  ctx: CanvasRenderingContext2D,
  actor: ActorState,
  elapsedSec: number,
  flipX: number,
  targetH: number,
  headBob: number
): void {
  if (actor.anim === 'typing') {
    // Rapid pixel keyboard flashes + rising code sparks
    for (let i = 0; i < 3; i++) {
      const phase = (elapsedSec * 6 + i * 0.35) % 1;
      const sx = Math.round((i - 1) * 10 + Math.sin(elapsedSec * 20 + i) * 3);
      const sy = Math.round(-targetH * 0.36 - phase * 18);
      ctx.fillStyle = PAL.K;
      ctx.fillRect(sx - 2, sy - 2, 7, 7);
      ctx.fillStyle = actor.activeChannel?.kind === 'pro' ? PAL.T1 : i % 2 === 0 ? PAL.G1 : PAL.B1;
      ctx.fillRect(sx - 1, sy - 1, 5, 5);
    }
    return;
  }

  if (actor.anim === 'toilet_squat') {
    // Glowing smartphone in hands + upward cyan screen light cone + relief bubbles
    const px = Math.round(11 * flipX);
    const py = Math.round(-targetH * 0.32 + headBob);
    ctx.fillStyle = 'rgba(94, 234, 212, 0.28)';
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px - 10 * flipX, py - 18);
    ctx.lineTo(px + 6 * flipX, py - 18);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = PAL.K;
    ctx.fillRect(px - 4, py - 6, 8, 11);
    ctx.fillStyle = (Math.floor(elapsedSec * 6) & 1) === 0 ? PAL.B1 : PAL.T1;
    ctx.fillRect(px - 2, py - 4, 4, 7);

    const bub = Math.round(((elapsedSec * 2.2) % 1) * 12);
    ctx.fillStyle = PAL.G1;
    ctx.fillRect(-14, Math.round(-targetH * 0.65 - bub), 5, 5);
    ctx.fillRect(12, Math.round(-targetH * 0.72 - ((bub + 6) % 12)), 4, 4);
    return;
  }

  if (actor.anim === 'draw_pie') {
    // Sweeping presenter pointer wand + spinning golden pie chart + orbiting stars
    const sweep = Math.sin(elapsedSec * 14);
    const cx = Math.round(22 * flipX);
    const cy = Math.round(-targetH * 0.56 + sweep * 4);
    // Pointer stick
    ctx.strokeStyle = PAL.K;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(Math.round(8 * flipX), Math.round(-targetH * 0.42));
    ctx.lineTo(cx, cy);
    ctx.stroke();
    ctx.strokeStyle = PAL.O1;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(Math.round(8 * flipX), Math.round(-targetH * 0.42));
    ctx.lineTo(cx, cy);
    ctx.stroke();

    // Spinning golden pie chart
    const pieX = Math.round(28 * flipX);
    const pieY = Math.round(-targetH * 0.68 + headBob);
    ctx.fillStyle = PAL.K;
    ctx.beginPath();
    ctx.arc(pieX, pieY, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PAL.Y2;
    ctx.beginPath();
    ctx.arc(pieX, pieY, 9, 0, Math.PI * 2);
    ctx.fill();
    const rot = elapsedSec * 5;
    ctx.fillStyle = PAL.R1;
    ctx.beginPath();
    ctx.moveTo(pieX, pieY);
    ctx.arc(pieX, pieY, 9, rot, rot + 1.6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PAL.B2;
    ctx.beginPath();
    ctx.moveTo(pieX, pieY);
    ctx.arc(pieX, pieY, 9, rot + 2.2, rot + 3.4);
    ctx.closePath();
    ctx.fill();
    return;
  }

  if (actor.anim === 'drink_sip') {
    const mx = Math.round(11 * flipX);
    const my = Math.round(-targetH * 0.48 + Math.sin(elapsedSec * 16) * 2);
    ctx.fillStyle = PAL.K;
    ctx.fillRect(mx - 5, my - 6, 10, 11);
    ctx.fillStyle = PAL.W;
    ctx.fillRect(mx - 3, my - 4, 6, 7);
    ctx.fillStyle = PAL.B2;
    ctx.fillRect(mx - 3, my - 4, 6, 3);
    const steam = Math.round(((elapsedSec * 3) % 1) * 10);
    ctx.fillStyle = PAL.B1;
    ctx.fillRect(mx - 2, my - 10 - steam, 4, 4);
    return;
  }

  if (actor.anim === 'kick_printer') {
    const fx = Math.round(24 * flipX);
    const fy = Math.round(-targetH * 0.36);
    const sz = (Math.floor(elapsedSec * 16) & 1) === 0 ? 12 : 9;
    ctx.fillStyle = PAL.K;
    ctx.fillRect(fx - sz / 2 - 2, fy - sz / 2 - 2, sz + 4, sz + 4);
    ctx.fillStyle = PAL.Y2;
    ctx.fillRect(fx - sz / 2, fy - sz / 2, sz, sz);
    ctx.fillStyle = PAL.W;
    ctx.fillRect(fx - 2, fy - 2, 4, 4);
    return;
  }

  if (actor.anim === 'pull_lever') {
    for (let i = 0; i < 4; i++) {
      const a = elapsedSec * 14 + (i * Math.PI) / 2;
      const sx = Math.round(Math.cos(a) * 18);
      const sy = Math.round(-targetH * 0.52 + Math.sin(a) * 14);
      ctx.fillStyle = i % 2 === 0 ? PAL.Y2 : PAL.T1;
      ctx.fillRect(sx - 2, sy - 2, 5, 5);
    }
    return;
  }

  if (actor.anim === 'sofa_nap') {
    const lift = Math.round(((elapsedSec * 1.4) % 1) * 14);
    ctx.save();
    ctx.font = 'bold 11px monospace';
    ctx.fillStyle = PAL.K;
    ctx.fillText('Zzz', 15 * flipX + 1, Math.round(-targetH * 0.72 - lift + 1));
    ctx.fillStyle = PAL.P1;
    ctx.fillText('Zzz', 15 * flipX, Math.round(-targetH * 0.72 - lift));
    ctx.restore();
    return;
  }

  if (actor.anim === 'rummage') {
    for (let i = 0; i < 3; i++) {
      const arc = ((elapsedSec * 3.2 + i * 0.33) % 1) * 16;
      const px = Math.round((12 + i * 4) * flipX);
      const py = Math.round(-targetH * 0.45 - Math.sin((arc / 16) * Math.PI) * 16);
      ctx.fillStyle = PAL.K;
      ctx.fillRect(px - 2, py - 2, 6, 6);
      ctx.fillStyle = PAL.W;
      ctx.fillRect(px - 1, py - 1, 4, 4);
    }
    return;
  }

  if (actor.anim === 'spray_foam') {
    for (let i = 0; i < 6; i++) {
      const dist = 10 + ((elapsedSec * 36 + i * 7) % 34);
      const spreadY = Math.sin(i * 2.1 + elapsedSec * 12) * 8;
      const px = Math.round(dist * flipX);
      const py = Math.round(-targetH * 0.46 + spreadY);
      ctx.fillStyle = PAL.K;
      ctx.fillRect(px - 4, py - 4, 9, 9);
      ctx.fillStyle = PAL.W;
      ctx.fillRect(px - 3, py - 3, 7, 7);
    }
    return;
  }

  if (actor.anim === 'throw_slap') {
    ctx.fillStyle = PAL.W;
    ctx.fillRect(Math.round(14 * flipX), Math.round(-targetH * 0.58), 10 * flipX, 4);
    ctx.fillStyle = PAL.Y2;
    ctx.fillRect(Math.round(18 * flipX), Math.round(-targetH * 0.46), 8 * flipX, 4);
  }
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
    const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 5);
    ctx.save();
    ctx.fillStyle = `rgba(244, 63, 94, ${(0.06 + pulse * 0.06).toFixed(2)})`;
    ctx.strokeStyle = `rgba(244, 63, 94, ${(0.45 + pulse * 0.35).toFixed(2)})`;
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y - 2, auraR * 0.68, auraR * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  const motion = updateMotion(actor.id, actor.position.x, actor.position.z, dt, toScreen, ctx);
  const flipX = resolveStableFlipX(motion, actor.facing.x);
  const kin = computeActionKinematics(actor, elapsedSec, flipX);
  const pose = computeGroundedStride(motion.walkPhase, kin.freezeStride ? 0 : motion.speedNorm);
  const idleBreathY =
    !kin.freezeStride && motion.speedNorm < 0.05
      ? Math.sin(elapsedSec * 2.4 + actor.position.x) > 0.35
        ? -1
        : 0
      : 0;

  drawGroundedShadow(ctx, pos.x + kin.offsetX, pos.y, 40, pose.leftFootX, pose.rightFootX);
  if (actor.isPlayer) {
    drawPlayerCornerBrackets(ctx, pos.x, pos.y);
  }

  const hdKey = getRoleHdKey(actor.roleId);
  const hdImg = getHdPixelImage(hdKey);
  const rig = hdImg ? getSplitCharacterRig(hdKey, hdImg) : null;
  const targetH = 74;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(pos.x + kin.offsetX, pos.y + kin.offsetY);
  if (kin.rotateRad !== 0) {
    ctx.rotate(kin.rotateRad);
  }
  if (kin.scaleX !== 1 || kin.scaleY !== 1) {
    ctx.scale(kin.scaleX, kin.scaleY);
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
    drawArticulatedRig(ctx, rig, targetH, pose, idleBreathY);
  } else if (hdImg) {
    const drawW = Math.round((hdImg.naturalWidth / hdImg.naturalHeight) * targetH);
    ctx.drawImage(hdImg, Math.round(-drawW / 2), -targetH, drawW, targetH);
  } else {
    const fb = getWorkerSprite(actor.roleId, motion.speedNorm > 0.2 ? Math.floor(elapsedSec * 6) & 1 : 0);
    if (fb) ctx.drawImage(fb, -27, -54, 54, 54);
  }
  ctx.restore();

  const headBob = Math.round(pose.torsoBobY + idleBreathY);

  drawActionPropOverlay(ctx, actor, elapsedSec, flipX, targetH, headBob);

  // Animated sweat drop (mid heat) & ear steam puffs (high heat)
  if (actor.heat >= 45 && actor.heat < 70 && !actor.isCrazy) {
    const dropOffset = Math.round(((elapsedSec * 3.5) % 1) * 6);
    const sx = Math.round(16 * flipX);
    const sy = Math.round(-targetH * 0.82 + dropOffset + headBob);
    ctx.fillStyle = PAL.K;
    ctx.fillRect(sx - 2, sy - 2, 7, 9);
    ctx.fillStyle = PAL.B2;
    ctx.fillRect(sx - 1, sy, 5, 6);
    ctx.fillStyle = PAL.W;
    ctx.fillRect(sx, sy + 1, 2, 2);
  } else if (actor.heat >= 70 && !actor.isCrazy) {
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

  // Forced-smile sticky note badge tucked at temple/side so character's HD expression stays visible
  if (actor.masks > 0) {
    const mask = getAttachmentPixelSprite('smile_mask');
    if (mask) {
      const mw = mask.width * 2;
      const mh = mask.height * 2;
      ctx.drawImage(
        mask,
        Math.round(13 * flipX - mw / 2),
        Math.round(-targetH * 0.88 + headBob),
        mw,
        mh
      );
    }
  }

  // Crazy keyboard overhead + comic anger cross mark
  if (actor.anim === 'crazy_run' || actor.isCrazy) {
    const kb = getAttachmentPixelSprite('crazy_keyboard');
    if (kb) {
      const kw = kb.width * 3;
      const kh = kb.height * 3;
      ctx.drawImage(kb, Math.round(-kw / 2), Math.round(-targetH - kh - 2 + headBob), kw, kh);
    }
    const pulse = (Math.floor(elapsedSec * 8) & 1) === 0 ? 1 : 0;
    const ax = Math.round(-16 * flipX - pulse);
    const ay = Math.round(-targetH * 0.92 + headBob);
    ctx.fillStyle = PAL.R2;
    ctx.fillRect(ax - 3, ay, 8, 2);
    ctx.fillRect(ax, ay - 3, 2, 8);
  }

  if (actor.reflectCharges > 0) {
    ctx.fillStyle = PAL.K;
    ctx.fillRect(Math.round(18 * flipX), Math.round(-targetH * 0.5 + headBob), 14, 16);
    ctx.fillStyle = PAL.B2;
    ctx.fillRect(Math.round(18 * flipX + 2), Math.round(-targetH * 0.5 + 2 + headBob), 10, 12);
  }

  ctx.restore();

  // Nameplate + heat strip + live action badge
  const labelY = Math.round(pos.y - targetH * kin.scaleY + kin.offsetY - 12 + headBob);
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

  if (kin.actionTag) {
    const tw = Math.max(66, Math.ceil(ctx.measureText(kin.actionTag).width + 12));
    const tx = Math.round(pos.x - tw / 2);
    const ty = labelY - 35;
    ctx.fillStyle = PAL.K;
    ctx.fillRect(tx + 2, ty + 2, tw, 18);
    ctx.fillStyle = kin.actionTagBg;
    ctx.fillRect(tx, ty, tw, 18);
    ctx.strokeStyle = PAL.K;
    ctx.lineWidth = 2;
    ctx.strokeRect(tx, ty, tw, 18);
    ctx.fillStyle = PAL.K;
    ctx.textBaseline = 'middle';
    ctx.fillText(kin.actionTag, Math.round(pos.x), ty + 9);
  }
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
  const rawPose = computeGroundedStride(motion.walkPhase, motion.speedNorm);
  const pose = {
    ...rawPose,
    leftFootX: rawPose.leftFootX * 0.72,
    rightFootX: rawPose.rightFootX * 0.72,
    torsoLeanRad: 0,
  };
  drawGroundedShadow(ctx, pos.x, pos.y, 46, pose.leftFootX, pose.rightFootX);

  const hdKey = getBossHdKey(boss.kind);
  const hdImg = getHdPixelImage(hdKey);
  const rig = hdImg ? getSplitCharacterRig(hdKey, hdImg) : null;
  const targetH = boss.kind === 'boss_ai' ? 76 : 84;
  const flipX = resolveStableFlipX(motion, boss.facing.x);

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
