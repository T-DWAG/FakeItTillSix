import type { ActorState, BossState } from '../core/stateTypes.ts';
import { getRoleOrThrow } from '../data/registry.ts';
import { PAL } from '../pixel/palette.ts';
import { getBossHdKey, getHdPixelImage, getRoleHdKey } from '../pixel/pixelAtlas.ts';
import {
  getAttachmentPixelSprite,
  getBossSprite,
  getWorkerSprite,
} from '../pixel/pixelSprites.ts';

export type ScreenProjectFn = (wx: number, wy: number, wz: number) => { x: number; y: number };

function drawPixelShadow(ctx: CanvasRenderingContext2D, cx: number, cy: number, width: number): void {
  const w = Math.round(width);
  ctx.fillStyle = 'rgba(18, 16, 29, 0.36)';
  ctx.fillRect(Math.round(cx - w * 0.5), cy - 3, w, 6);
  ctx.fillRect(Math.round(cx - w * 0.36), cy - 5, Math.round(w * 0.72), 10);
}

export function drawWorker(
  ctx: CanvasRenderingContext2D,
  actor: ActorState,
  elapsedSec: number,
  pxPerM: number,
  toScreen: ScreenProjectFn
): void {
  const pos = toScreen(actor.position.x, 0, actor.position.z);

  // Workaholic stepped pixel aura ring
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

  // Player cyan/gold underfoot pixel bracket
  if (actor.isPlayer) {
    ctx.fillStyle = PAL.K;
    ctx.fillRect(Math.round(pos.x - 24), pos.y - 3, 48, 9);
    ctx.fillStyle = PAL.B2;
    ctx.fillRect(Math.round(pos.x - 22), pos.y - 1, 44, 5);
    ctx.fillStyle = PAL.Y2;
    ctx.fillRect(Math.round(pos.x - 16), pos.y, 32, 3);
  }

  drawPixelShadow(ctx, pos.x, pos.y, 38);

  const isMoving =
    actor.anim === 'walk' || actor.anim === 'walk_panic' || actor.anim === 'crazy_run';
  const stepRate =
    actor.anim === 'crazy_run' ? 12 : actor.anim === 'walk_panic' ? 9 : isMoving ? 7 : 2.2;
  const frameIdx = Math.floor(elapsedSec * stepRate) & 1;
  const hopPx = isMoving ? (frameIdx === 1 ? 5 : 0) : frameIdx === 1 ? 1 : 0;
  const waddle = isMoving ? (frameIdx === 1 ? 0.06 : -0.06) : 0;

  const hdImg = getHdPixelImage(getRoleHdKey(actor.roleId));
  const targetH = 74;
  let drawW = 48;
  const drawH = targetH;
  if (hdImg) {
    drawW = Math.round((hdImg.naturalWidth / hdImg.naturalHeight) * targetH);
  }

  const flipX = actor.facing.x < -0.15 ? -1 : 1;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(pos.x), Math.round(pos.y - hopPx));

  if (actor.anim === 'slip_fall' || actor.controls.slipSec > 0) {
    ctx.translate(0, -14);
    ctx.rotate(1.25);
  } else if (waddle !== 0) {
    ctx.rotate(waddle);
  }

  // Pot on back
  const hasPot =
    actor.inventory.includes('pot_v18') ||
    actor.slots.slot_back === 'pot_v18' ||
    actor.controls.slowSec > 0;
  if (hasPot) {
    const pot = getAttachmentPixelSprite('back_pot');
    if (pot) {
      const pw = pot.width * 3;
      const ph = pot.height * 3;
      ctx.drawImage(pot, Math.round(-16 * flipX - pw / 2), Math.round(-drawH * 0.64), pw, ph);
    }
  }

  // Draw crisp HD pixel character (or procedural matrix fallback)
  ctx.save();
  ctx.scale(flipX, 1);
  if (hdImg) {
    ctx.drawImage(hdImg, Math.round(-drawW / 2), Math.round(-drawH), drawW, drawH);
  } else {
    const fb = getWorkerSprite(actor.roleId, frameIdx);
    if (fb) {
      ctx.drawImage(fb, -27, -54, 54, 54);
    }
  }
  ctx.restore();

  // Overheat ear steam pixels
  if (actor.heat >= 70 && !actor.isCrazy) {
    const p = Math.floor(elapsedSec * 5) % 3;
    ctx.fillStyle = PAL.K;
    ctx.fillRect(Math.round(-24 - p * 4), Math.round(-drawH * 0.72 - p * 4), 10, 10);
    ctx.fillStyle = PAL.W;
    ctx.fillRect(Math.round(-22 - p * 4), Math.round(-drawH * 0.72 - p * 4 + 2), 6, 6);
    ctx.fillStyle = PAL.K;
    ctx.fillRect(Math.round(16 + p * 4), Math.round(-drawH * 0.72 - p * 4), 10, 10);
    ctx.fillStyle = PAL.W;
    ctx.fillRect(Math.round(18 + p * 4), Math.round(-drawH * 0.72 - p * 4 + 2), 6, 6);
  }

  // Forced-smile sticky note mask over face
  if (actor.masks > 0) {
    const mask = getAttachmentPixelSprite('smile_mask');
    if (mask) {
      const mw = mask.width * 3;
      const mh = mask.height * 3;
      ctx.drawImage(mask, Math.round(-mw / 2 + 2 * flipX), Math.round(-drawH * 0.8), mw, mh);
    }
  }

  // Crazy keyboard held overhead
  if (actor.anim === 'crazy_run' || actor.isCrazy) {
    const kb = getAttachmentPixelSprite('crazy_keyboard');
    if (kb) {
      const kw = kb.width * 3;
      const kh = kb.height * 3;
      ctx.drawImage(kb, Math.round(-kw / 2), Math.round(-drawH - kh - 2), kw, kh);
    }
  }

  // Anti-pot pixel shield chip
  if (actor.reflectCharges > 0) {
    ctx.fillStyle = PAL.K;
    ctx.fillRect(Math.round(18 * flipX), Math.round(-drawH * 0.5), 14, 16);
    ctx.fillStyle = PAL.B2;
    ctx.fillRect(Math.round(18 * flipX + 2), Math.round(-drawH * 0.5 + 2), 10, 12);
  }

  ctx.restore();

  // Nameplate + heat strip
  const labelY = Math.round(pos.y - hopPx - drawH - 12);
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
  pxPerM: number,
  toScreen: ScreenProjectFn
): void {
  const pos = toScreen(boss.position.x, 0, boss.position.z);
  const enraged = boss.enragedTimerSec > 0 || boss.aggroTargetId !== null;
  const facingRad = Math.atan2(boss.facing.z, boss.facing.x);

  // Vision cone wedge
  const coneRadius = (enraged ? 3.5 : 2.7) * pxPerM;
  ctx.save();
  ctx.fillStyle = enraged ? 'rgba(239, 68, 68, 0.22)' : 'rgba(245, 166, 91, 0.16)';
  ctx.beginPath();
  ctx.moveTo(pos.x, pos.y);
  ctx.arc(pos.x, pos.y, coneRadius, facingRad - 0.45, facingRad + 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  drawPixelShadow(ctx, pos.x, pos.y, 46);

  const frameIdx = Math.floor(elapsedSec * (boss.kind === 'boss_ai' ? 5 : 7)) & 1;
  const hover = boss.kind === 'boss_ai' ? (frameIdx === 1 ? 4 : 0) : frameIdx === 1 ? 3 : 0;
  const hdImg = getHdPixelImage(getBossHdKey(boss.kind));
  const targetH = boss.kind === 'boss_ai' ? 76 : 84;
  let drawW = 54;
  if (hdImg) {
    drawW = Math.round((hdImg.naturalWidth / hdImg.naturalHeight) * targetH);
  }
  const flipX = boss.facing.x < -0.15 ? -1 : 1;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(pos.x), Math.round(pos.y - hover));

  if (boss.slipSec > 0) {
    ctx.translate(0, -14);
    ctx.rotate(1.1);
  }

  ctx.save();
  ctx.scale(flipX, 1);
  if (hdImg) {
    ctx.drawImage(hdImg, Math.round(-drawW / 2), Math.round(-targetH), drawW, targetH);
  } else {
    const fb = getBossSprite(boss.kind, frameIdx);
    if (fb) ctx.drawImage(fb, -32, -64, 64, 64);
  }
  ctx.restore();

  if (enraged) {
    ctx.fillStyle = PAL.K;
    ctx.fillRect(18, Math.round(-targetH - 4), 16, 18);
    ctx.fillStyle = PAL.R2;
    ctx.fillRect(20, Math.round(-targetH - 2), 12, 14);
    ctx.fillStyle = PAL.W;
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('!', 26, Math.round(-targetH + 9));
  }

  ctx.restore();

  const tag = boss.kind === 'boss_ai' ? 'AI 监工' : '主管查岗';
  ctx.save();
  ctx.font = 'bold 11px monospace, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = PAL.K;
  ctx.fillText(tag, Math.round(pos.x + 1), Math.round(pos.y - targetH - 6));
  ctx.fillStyle = PAL.R1;
  ctx.fillText(tag, Math.round(pos.x), Math.round(pos.y - targetH - 7));
  ctx.restore();
}
