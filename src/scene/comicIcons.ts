import type { RoleId } from '../core/types.ts';
import { INK, drawOvalShadow, inkCircle, inkRoundRect } from './inkPrimitives.ts';

/**
 * Hand-drawn bold-ink vector art for all 24 items and 4 playable worker roles.
 * Produces pure SVG strings (Node-safe for HUD slots, modals, and unit tests)
 * plus matching 2D Canvas pickup renderers for world ground drops.
 */

const I_INK = '#181c24';

function wrapSvg(body: string, viewBox = '0 0 64 64'): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="100%" height="100%" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
}

const ITEM_SVG_MAP: Record<string, string> = {
  // ---- HEAL (5) ----
  token_std: wrapSvg(`
    <circle cx="32" cy="34" r="21" fill="#f59e0b" stroke="${I_INK}" stroke-width="3.6"/>
    <circle cx="32" cy="31" r="19" fill="#fde047" stroke="${I_INK}" stroke-width="3.2"/>
    <circle cx="32" cy="31" r="14" fill="none" stroke="#d97706" stroke-width="2.2" stroke-dasharray="4 3"/>
    <path d="M23 23 H41 M32 23 V42" stroke="${I_INK}" stroke-width="4.2"/>
    <path d="M18 19 L21 15 M46 18 L43 14" stroke="#fffbeb" stroke-width="2.6"/>
  `),

  token_pirate: wrapSvg(`
    <circle cx="32" cy="33" r="20" fill="#b45309" stroke="${I_INK}" stroke-width="3.6"/>
    <circle cx="32" cy="30" r="18" fill="#fbbf24" stroke="${I_INK}" stroke-width="3"/>
    <path d="M21 25 L27 29 L21 33 M43 25 L37 29 L43 33" fill="none" stroke="${I_INK}" stroke-width="3"/>
    <path d="M25 38 Q32 34 39 38" fill="none" stroke="${I_INK}" stroke-width="3"/>
    <path d="M16 14 L24 22 M48 14 L40 22" stroke="#dc2626" stroke-width="4"/>
  `),

  local_llm_usb: wrapSvg(`
    <rect x="22" y="10" width="20" height="14" rx="2" fill="#cbd5e1" stroke="${I_INK}" stroke-width="3"/>
    <rect x="26" y="14" width="4" height="5" fill="${I_INK}"/>
    <rect x="34" y="14" width="4" height="5" fill="${I_INK}"/>
    <rect x="17" y="23" width="30" height="29" rx="6" fill="#0d9488" stroke="${I_INK}" stroke-width="3.4"/>
    <rect x="21" y="27" width="22" height="12" rx="3" fill="#5eead4" stroke="${I_INK}" stroke-width="2.4"/>
    <path d="M25 33 H39 M32 29 V37" stroke="${I_INK}" stroke-width="2.5"/>
    <circle cx="32" cy="45" r="3" fill="#fde047" stroke="${I_INK}" stroke-width="2"/>
  `),

  pro_key: wrapSvg(`
    <circle cx="23" cy="28" r="13" fill="#facc15" stroke="${I_INK}" stroke-width="3.4"/>
    <circle cx="21" cy="28" r="5" fill="#78350f" stroke="${I_INK}" stroke-width="2.6"/>
    <path d="M35 28 H54 V39 H49 V34 H44 V39 H39 V33 H35 Z" fill="#fde047" stroke="${I_INK}" stroke-width="3.2"/>
    <path d="M15 12 L19 16 M23 9 V14 M31 12 L27 16" stroke="#fef08a" stroke-width="2.6"/>
  `),

  auto_reply_bot: wrapSvg(`
    <line x1="32" y1="8" x2="32" y2="17" stroke="${I_INK}" stroke-width="3.2"/>
    <circle cx="32" cy="8" r="4" fill="#38bdf8" stroke="${I_INK}" stroke-width="2.6"/>
    <rect x="14" y="17" width="36" height="31" rx="8" fill="#38bdf8" stroke="${I_INK}" stroke-width="3.4"/>
    <rect x="19" y="23" width="26" height="13" rx="4" fill="#0f172a" stroke="${I_INK}" stroke-width="2.4"/>
    <circle cx="26" cy="29.5" r="2.8" fill="#5eead4"/>
    <circle cx="38" cy="29.5" r="2.8" fill="#5eead4"/>
    <path d="M23 42 H41" stroke="${I_INK}" stroke-width="3"/>
    <path d="M20 53 L28 48 H44" fill="#e0f2fe" stroke="${I_INK}" stroke-width="2.6"/>
  `),

  // ---- SHIELD (5) ----
  smile_mask: wrapSvg(`
    <path d="M14 20 Q32 10 50 20 V38 Q50 52 32 55 Q14 52 14 38 Z" fill="#fef08a" stroke="${I_INK}" stroke-width="3.5"/>
    <path d="M10 24 Q14 24 14 29 M54 24 Q50 24 50 29" stroke="${I_INK}" stroke-width="3"/>
    <path d="M20 27 Q24 22 28 27 M36 27 Q40 22 44 27" fill="none" stroke="${I_INK}" stroke-width="3.2"/>
    <path d="M21 37 Q32 47 43 37" fill="none" stroke="${I_INK}" stroke-width="3.4"/>
    <path d="M41 18 L37 25 L42 29" fill="none" stroke="#b45309" stroke-width="2.2"/>
  `),

  alt_account: wrapSvg(`
    <rect x="11" y="18" width="28" height="34" rx="5" fill="#94a3b8" stroke="${I_INK}" stroke-width="3"/>
    <rect x="23" y="13" width="30" height="38" rx="6" fill="#e0e7ff" stroke="${I_INK}" stroke-width="3.4"/>
    <circle cx="38" cy="26" r="6" fill="#818cf8" stroke="${I_INK}" stroke-width="2.6"/>
    <path d="M29 43 Q38 35 47 43" fill="#6366f1" stroke="${I_INK}" stroke-width="2.6"/>
    <rect x="28" y="45" width="20" height="3" rx="1.5" fill="${I_INK}"/>
  `),

  anti_pot: wrapSvg(`
    <path d="M32 10 L52 18 V32 Q52 47 32 55 Q12 47 12 32 V18 Z" fill="#60a5fa" stroke="${I_INK}" stroke-width="3.5"/>
    <path d="M32 15 L47 21 V32 Q47 43 32 50 Q17 43 17 32 V21 Z" fill="#dbeafe" stroke="${I_INK}" stroke-width="2.4"/>
    <circle cx="32" cy="33" r="9" fill="#94a3b8" stroke="${I_INK}" stroke-width="2.4"/>
    <line x1="22" y1="43" x2="42" y2="23" stroke="#ef4444" stroke-width="4.2"/>
  `),

  anc_headset: wrapSvg(`
    <path d="M16 34 V28 A16 16 0 0 1 48 28 V34" fill="none" stroke="${I_INK}" stroke-width="6.5"/>
    <path d="M16 34 V28 A16 16 0 0 1 48 28 V34" fill="none" stroke="#c084fc" stroke-width="3.2"/>
    <rect x="10" y="30" width="12" height="20" rx="5" fill="#9333ea" stroke="${I_INK}" stroke-width="3.2"/>
    <rect x="42" y="30" width="12" height="20" rx="5" fill="#9333ea" stroke="${I_INK}" stroke-width="3.2"/>
    <path d="M26 27 Q32 23 38 27" fill="none" stroke="#38bdf8" stroke-width="2.5"/>
  `),

  best_employee: wrapSvg(`
    <path d="M22 36 L17 55 L26 50 L32 55 L38 50 L47 55 L42 36" fill="#ef4444" stroke="${I_INK}" stroke-width="3"/>
    <circle cx="32" cy="25" r="15" fill="#facc15" stroke="${I_INK}" stroke-width="3.4"/>
    <polygon points="32,14 35,21 42,21 36.5,26 38.5,33 32,29 25.5,33 27.5,26 22,21 29,21" fill="#fef08a" stroke="${I_INK}" stroke-width="2.4"/>
  `),

  // ---- SABOTAGE (6) ----
  pot_v18: wrapSvg(`
    <ellipse cx="32" cy="39" rx="20" ry="15" fill="#1e293b" stroke="${I_INK}" stroke-width="3.5"/>
    <ellipse cx="32" cy="25" rx="18" ry="6" fill="#475569" stroke="${I_INK}" stroke-width="3.2"/>
    <path d="M12 31 H8 M52 31 H56" stroke="${I_INK}" stroke-width="4"/>
    <path d="M27 17 H37" stroke="${I_INK}" stroke-width="4.2"/>
    <path d="M24 38 L27 45 L30 38 M34 38 H39 V45 H34 Z" fill="none" stroke="#f8fafc" stroke-width="2.4"/>
    <rect x="20" y="34" width="24" height="14" rx="3" fill="#dc2626" opacity="0.88" stroke="${I_INK}" stroke-width="2"/>
    <path d="M24 38 L27 44 L30 38 M35 44 V38 M39 38 H35" fill="none" stroke="#ffffff" stroke-width="2.2"/>
  `),

  deep_think_remote: wrapSvg(`
    <rect x="19" y="13" width="26" height="42" rx="6" fill="#334155" stroke="${I_INK}" stroke-width="3.4"/>
    <circle cx="32" cy="26" r="8" fill="#ef4444" stroke="${I_INK}" stroke-width="2.8"/>
    <rect x="24" y="39" width="7" height="5" rx="1.5" fill="#94a3b8" stroke="${I_INK}" stroke-width="1.8"/>
    <rect x="33" y="39" width="7" height="5" rx="1.5" fill="#94a3b8" stroke="${I_INK}" stroke-width="1.8"/>
    <path d="M23 9 Q32 4 41 9 M26 12 Q32 9 38 12" fill="none" stroke="#f97316" stroke-width="2.6"/>
  `),

  at_all_horn: wrapSvg(`
    <path d="M12 29 L43 15 V45 L12 35 Z" fill="#f97316" stroke="${I_INK}" stroke-width="3.4"/>
    <ellipse cx="43" cy="30" rx="5" ry="15" fill="#fed7aa" stroke="${I_INK}" stroke-width="3"/>
    <path d="M18 36 L22 50 H29 L25 38" fill="#475569" stroke="${I_INK}" stroke-width="3"/>
    <path d="M51 22 L57 18 M52 30 H58 M51 38 L57 42" stroke="#dc2626" stroke-width="3"/>
  `),

  meeting_lasso: wrapSvg(`
    <ellipse cx="32" cy="24" rx="18" ry="10" fill="none" stroke="#eab308" stroke-width="4.5"/>
    <ellipse cx="32" cy="24" rx="18" ry="10" fill="none" stroke="${I_INK}" stroke-width="2" stroke-dasharray="6 4"/>
    <circle cx="21" cy="32" r="4" fill="#ca8a04" stroke="${I_INK}" stroke-width="2.5"/>
    <path d="M21 36 Q20 52 36 52 Q47 52 47 41" fill="none" stroke="${I_INK}" stroke-width="4"/>
    <path d="M21 36 Q20 52 36 52 Q47 52 47 41" fill="none" stroke="#facc15" stroke-width="2.2"/>
  `),

  cable_cutter: wrapSvg(`
    <path d="M14 48 L36 22 M50 48 L28 22" stroke="${I_INK}" stroke-width="7"/>
    <path d="M14 48 L27 33" stroke="#ef4444" stroke-width="4"/>
    <path d="M50 48 L37 33" stroke="#ef4444" stroke-width="4"/>
    <path d="M24 26 L21 11 L32 22 L43 11 L40 26" fill="#e2e8f0" stroke="${I_INK}" stroke-width="2.8"/>
    <circle cx="32" cy="27" r="3" fill="#94a3b8" stroke="${I_INK}" stroke-width="2"/>
  `),

  forward_hallucination: wrapSvg(`
    <rect x="11" y="18" width="38" height="28" rx="4" fill="#fae8ff" stroke="${I_INK}" stroke-width="3.2"/>
    <path d="M12 20 L30 34 L48 20" fill="none" stroke="${I_INK}" stroke-width="3"/>
    <path d="M40 44 L55 37 L44 29 V34 H32 V39 H40 Z" fill="#d946ef" stroke="${I_INK}" stroke-width="2.6"/>
  `),

  // ---- TRAP (4) ----
  toilet_lock: wrapSvg(`
    <path d="M21 28 V20 A11 11 0 0 1 43 20 V28" fill="none" stroke="${I_INK}" stroke-width="6.5"/>
    <path d="M21 28 V20 A11 11 0 0 1 43 20 V28" fill="none" stroke="#cbd5e1" stroke-width="3"/>
    <rect x="15" y="27" width="34" height="26" rx="5" fill="#fb7185" stroke="${I_INK}" stroke-width="3.4"/>
    <circle cx="32" cy="37" r="4" fill="${I_INK}"/>
    <path d="M32 40 L30 47 H34 Z" fill="${I_INK}"/>
  `),

  fake_iced_coffee: wrapSvg(`
    <path d="M20 20 H44 L40 53 H24 Z" fill="#fde68a" stroke="${I_INK}" stroke-width="3.4"/>
    <path d="M22 31 H42 L40 53 H24 Z" fill="#78350f"/>
    <rect x="17" y="16" width="30" height="6" rx="3" fill="#f8fafc" stroke="${I_INK}" stroke-width="2.8"/>
    <path d="M36 7 L33 17" stroke="#22c55e" stroke-width="3.5"/>
    <circle cx="29" cy="39" r="3" fill="#4ade80"/>
    <circle cx="36" cy="44" r="2.5" fill="#4ade80"/>
  `),

  wet_floor_sign: wrapSvg(`
    <polygon points="32,11 52,51 12,51" fill="#facc15" stroke="${I_INK}" stroke-width="3.5"/>
    <path d="M32 23 V37" stroke="${I_INK}" stroke-width="4.2"/>
    <circle cx="32" cy="44" r="2.5" fill="${I_INK}"/>
    <path d="M16 54 Q32 49 48 54" fill="none" stroke="#38bdf8" stroke-width="3"/>
  `),

  fake_broken_note: wrapSvg(`
    <rect x="14" y="13" width="36" height="39" rx="3" fill="#fef08a" stroke="${I_INK}" stroke-width="3.2"/>
    <rect x="24" y="9" width="16" height="7" rx="2" fill="#94a3b8" stroke="${I_INK}" stroke-width="2.4"/>
    <line x1="22" y1="24" x2="42" y2="42" stroke="#dc2626" stroke-width="4"/>
    <line x1="42" y1="24" x2="22" y2="42" stroke="#dc2626" stroke-width="4"/>
  `),

  // ---- TEAM (4) ----
  milk_tea: wrapSvg(`
    <path d="M21 21 H43 L39 53 H25 Z" fill="#fed7aa" stroke="${I_INK}" stroke-width="3.4"/>
    <ellipse cx="32" cy="21" rx="12" ry="4" fill="#fffbeb" stroke="${I_INK}" stroke-width="2.8"/>
    <path d="M37 8 L34 21" stroke="#ec4899" stroke-width="4"/>
    <circle cx="28" cy="47" r="2.4" fill="${I_INK}"/>
    <circle cx="34" cy="48" r="2.4" fill="${I_INK}"/>
    <circle cx="31" cy="43" r="2.4" fill="${I_INK}"/>
  `),

  undo_key: wrapSvg(`
    <rect x="11" y="16" width="42" height="35" rx="7" fill="#64748b" stroke="${I_INK}" stroke-width="3.4"/>
    <rect x="13" y="14" width="38" height="29" rx="6" fill="#f8fafc" stroke="${I_INK}" stroke-width="3"/>
    <path d="M40 31 H25 L30 24 M25 31 L30 37" fill="none" stroke="#0284c7" stroke-width="3.4"/>
  `),

  group_buy_coupon: wrapSvg(`
    <path d="M10 21 H54 V28 A4 4 0 0 0 54 36 V43 H10 V36 A4 4 0 0 0 10 28 Z" fill="#fb7185" stroke="${I_INK}" stroke-width="3.3"/>
    <line x1="25" y1="22" x2="25" y2="42" stroke="#fff1f2" stroke-width="2.2" stroke-dasharray="3 3"/>
    <text x="39" y="36" text-anchor="middle" font-family="sans-serif" font-weight="900" font-size="13" fill="#fffbeb">-50%</text>
  `),

  elevator_close_btn: wrapSvg(`
    <circle cx="32" cy="32" r="22" fill="#94a3b8" stroke="${I_INK}" stroke-width="3.4"/>
    <circle cx="32" cy="32" r="16" fill="#ef4444" stroke="${I_INK}" stroke-width="3"/>
    <path d="M21 32 L28 25 V39 Z M43 32 L36 25 V39 Z" fill="#fef2f2" stroke="${I_INK}" stroke-width="2"/>
  `),
};

const ROLE_SVG_MAP: Record<RoleId, string> = {
  intern: wrapSvg(`
    <circle cx="32" cy="32" r="28" fill="#e0f2fe" stroke="${I_INK}" stroke-width="3"/>
    <path d="M17 55 Q19 41 32 41 Q45 41 47 55 Z" fill="#22c55e" stroke="${I_INK}" stroke-width="3"/>
    <circle cx="32" cy="27" r="14" fill="#fde68a" stroke="${I_INK}" stroke-width="3.2"/>
    <path d="M18 24 Q24 11 38 14 Q47 16 46 25 Q37 19 18 24 Z" fill="#334155" stroke="${I_INK}" stroke-width="2.6"/>
    <rect x="27" y="43" width="10" height="8" rx="1.5" fill="#ffffff" stroke="${I_INK}" stroke-width="2"/>
    <circle cx="27" cy="28" r="2.2" fill="${I_INK}"/>
    <circle cx="37" cy="28" r="2.2" fill="${I_INK}"/>
    <path d="M27 34 Q32 37 37 34" fill="none" stroke="${I_INK}" stroke-width="2.4"/>
  `),

  veteran: wrapSvg(`
    <circle cx="32" cy="32" r="28" fill="#fef3c7" stroke="${I_INK}" stroke-width="3"/>
    <path d="M16 55 Q18 41 32 41 Q46 41 48 55 Z" fill="#475569" stroke="${I_INK}" stroke-width="3"/>
    <path d="M29 41 L32 51 L35 41" fill="#f59e0b" stroke="${I_INK}" stroke-width="2"/>
    <circle cx="32" cy="27" r="14" fill="#fed7aa" stroke="${I_INK}" stroke-width="3.2"/>
    <path d="M18 22 Q18 12 24 16 M46 22 Q46 12 40 16" fill="#475569" stroke="${I_INK}" stroke-width="2.8"/>
    <rect x="21" y="24" width="9" height="7" rx="2" fill="#e0f2fe" stroke="${I_INK}" stroke-width="2.2"/>
    <rect x="34" y="24" width="9" height="7" rx="2" fill="#e0f2fe" stroke="${I_INK}" stroke-width="2.2"/>
    <line x1="30" y1="27" x2="34" y2="27" stroke="${I_INK}" stroke-width="2"/>
    <path d="M25 31 Q28 33 30 31 M34 31 Q37 33 39 31" fill="none" stroke="#9a3412" stroke-width="1.6"/>
  `),

  workaholic: wrapSvg(`
    <circle cx="32" cy="32" r="28" fill="#fee2e2" stroke="${I_INK}" stroke-width="3"/>
    <path d="M16 55 Q18 41 32 41 Q46 41 48 55 Z" fill="#ef4444" stroke="${I_INK}" stroke-width="3"/>
    <circle cx="32" cy="27" r="14" fill="#fecaca" stroke="${I_INK}" stroke-width="3.2"/>
    <path d="M18 22 L22 10 L28 16 L34 9 L40 16 L46 12 L45 23 Z" fill="#7f1d1d" stroke="${I_INK}" stroke-width="2.4"/>
    <path d="M22 23 L29 26 M42 23 L35 26" stroke="${I_INK}" stroke-width="2.8"/>
    <circle cx="26" cy="28" r="2.2" fill="${I_INK}"/>
    <circle cx="38" cy="28" r="2.2" fill="${I_INK}"/>
    <path d="M26 35 L32 33 L38 35" fill="none" stroke="${I_INK}" stroke-width="2.5"/>
  `),

  prompter: wrapSvg(`
    <circle cx="32" cy="32" r="28" fill="#cffafe" stroke="${I_INK}" stroke-width="3"/>
    <path d="M16 55 Q18 41 32 41 Q46 41 48 55 Z" fill="#06b6d4" stroke="${I_INK}" stroke-width="3"/>
    <circle cx="32" cy="27" r="14" fill="#fde68a" stroke="${I_INK}" stroke-width="3.2"/>
    <path d="M15 27 V22 A17 17 0 0 1 49 22 V27" fill="none" stroke="${I_INK}" stroke-width="4.5"/>
    <rect x="13" y="23" width="6" height="10" rx="2" fill="#0f172a" stroke="${I_INK}" stroke-width="2"/>
    <rect x="45" y="23" width="6" height="10" rx="2" fill="#0f172a" stroke="${I_INK}" stroke-width="2"/>
    <path d="M23 26 H30 M34 26 H41" stroke="${I_INK}" stroke-width="3"/>
    <path d="M28 34 Q32 37 36 33" fill="none" stroke="${I_INK}" stroke-width="2.4"/>
  `),
};

export function getItemSvgMarkup(itemId: string): string {
  return (
    ITEM_SVG_MAP[itemId] ??
    wrapSvg(
      `<circle cx="32" cy="32" r="20" fill="#fde047" stroke="${I_INK}" stroke-width="3.4"/>
       <text x="32" y="38" text-anchor="middle" font-size="22" font-weight="900" fill="${I_INK}">?</text>`
    )
  );
}

export function getRolePortraitSvg(roleId: RoleId): string {
  return ROLE_SVG_MAP[roleId];
}

/**
 * Draws an item ground pickup directly on 2D Canvas with comic backing badge,
 * gentle bobbing, and bold hand-inked icon strokes matching ITEM_SVG_MAP.
 */
export function drawItemCanvas(
  ctx: CanvasRenderingContext2D,
  itemId: string,
  cx: number,
  cy: number,
  radius: number,
  accentColor: string,
  elapsedSec: number
): void {
  const bob = Math.sin(elapsedSec * 3.4 + cx * 0.05) * 3;
  drawOvalShadow(ctx, cx, cy + radius * 0.86, radius * 0.88, radius * 0.36, 0.25);

  const y = cy + bob;
  inkCircle(ctx, cx, y, radius, {
    fill: '#fffbeb',
    stroke: INK,
    lineWidth: 2.6,
  });
  ctx.save();
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, y, radius - 3, 0, Math.PI * 2);
  ctx.stroke();

  const s = radius * 0.65;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;

  switch (itemId) {
    case 'token_std':
    case 'token_pirate': {
      inkCircle(ctx, cx, y, s * 0.72, { fill: '#facc15', stroke: INK, lineWidth: 2.2 });
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.35, y - s * 0.25);
      ctx.lineTo(cx + s * 0.35, y - s * 0.25);
      ctx.moveTo(cx, y - s * 0.25);
      ctx.lineTo(cx, y + s * 0.35);
      ctx.stroke();
      break;
    }
    case 'smile_mask': {
      inkCircle(ctx, cx, y, s * 0.74, { fill: '#fef08a', stroke: INK, lineWidth: 2.2 });
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.35, y - s * 0.12);
      ctx.lineTo(cx - s * 0.14, y - s * 0.24);
      ctx.moveTo(cx + s * 0.14, y - s * 0.24);
      ctx.lineTo(cx + s * 0.35, y - s * 0.12);
      ctx.moveTo(cx - s * 0.32, y + s * 0.15);
      ctx.quadraticCurveTo(cx, y + s * 0.48, cx + s * 0.32, y + s * 0.15);
      ctx.stroke();
      break;
    }
    case 'pot_v18': {
      inkRoundRect(ctx, cx - s * 0.75, y - s * 0.32, s * 1.5, s * 0.9, 5, {
        fill: '#1e293b',
        stroke: INK,
        lineWidth: 2.2,
      });
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(cx - s * 0.48, y - s * 0.1, s * 0.96, s * 0.42);
      break;
    }
    case 'pro_key':
    case 'undo_key': {
      inkRoundRect(ctx, cx - s * 0.68, y - s * 0.5, s * 1.36, s * 1.0, 4, {
        fill: itemId === 'pro_key' ? '#fde047' : '#e2e8f0',
        stroke: INK,
        lineWidth: 2.2,
      });
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.32, y);
      ctx.lineTo(cx + s * 0.32, y);
      ctx.stroke();
      break;
    }
    case 'milk_tea':
    case 'fake_iced_coffee': {
      inkRoundRect(ctx, cx - s * 0.44, y - s * 0.48, s * 0.88, s * 1.05, 3, {
        fill: itemId === 'milk_tea' ? '#fed7aa' : '#92400e',
        stroke: INK,
        lineWidth: 2.2,
      });
      ctx.beginPath();
      ctx.moveTo(cx + s * 0.12, y - s * 0.82);
      ctx.lineTo(cx + s * 0.04, y - s * 0.48);
      ctx.stroke();
      break;
    }
    case 'wet_floor_sign': {
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(cx, y - s * 0.72);
      ctx.lineTo(cx + s * 0.65, y + s * 0.55);
      ctx.lineTo(cx - s * 0.65, y + s * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    default: {
      inkRoundRect(ctx, cx - s * 0.6, y - s * 0.52, s * 1.2, s * 1.04, 4, {
        fill: accentColor,
        stroke: INK,
        lineWidth: 2.2,
      });
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx, y, s * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
  }
  ctx.restore();
}
