import type { HdPixelKey } from './pixelAtlas.ts';

/**
 * Pure runtime character hip/leg rig splitter & physically grounded bipedal walk kinematics.
 * Splits each 32-bit HD pixel sprite once into cached (upper, leftLeg, rightLeg) canvases
 * so one stance foot ALWAYS stays planted flush on the floor during locomotion.
 */

export interface RigSplitRatio {
  hipRatio: number;
  splitXRatio: number;
}

export const RIG_SPLIT_CONFIG: Partial<Record<HdPixelKey, RigSplitRatio>> = {
  px_intern: { hipRatio: 0.74, splitXRatio: 0.48 },
  px_veteran: { hipRatio: 0.76, splitXRatio: 0.56 },
  px_workaholic: { hipRatio: 0.76, splitXRatio: 0.54 },
  px_prompter: { hipRatio: 0.76, splitXRatio: 0.45 },
  px_boss_human: { hipRatio: 0.78, splitXRatio: 0.46 },
  px_boss_ai: { hipRatio: 0.66, splitXRatio: 0.5 },
};

export interface SplitCharacterRig {
  upper: HTMLCanvasElement;
  leftLeg: HTMLCanvasElement;
  rightLeg: HTMLCanvasElement;
  hipY: number;
  splitX: number;
  naturalWidth: number;
  naturalHeight: number;
}

export interface GroundedStridePose {
  leftFootX: number;
  leftFootLiftY: number;
  rightFootX: number;
  rightFootLiftY: number;
  torsoBobY: number;
  torsoLeanRad: number;
}

const rigCache = new Map<HdPixelKey, SplitCharacterRig>();

/**
 * Pure bipedal walk kinematics ensuring gravity & strict single-foot ground contact:
 * - At least one foot ALWAYS has `liftY === 0` (planted on ground plane).
 * - `leftFootLiftY <= 0` and `rightFootLiftY <= 0` (negative = lifted upward).
 * - When `speedNorm === 0` (idle or pushing into wall), both feet lock to `(0, 0)`.
 */
export function computeGroundedStride(
  walkPhase: number,
  speedNorm: number
): GroundedStridePose {
  const sNorm = Math.max(0, Math.min(1, speedNorm));
  if (sNorm <= 0.001) {
    return {
      leftFootX: 0,
      leftFootLiftY: 0,
      rightFootX: 0,
      rightFootLiftY: 0,
      torsoBobY: 0,
      torsoLeanRad: 0,
    };
  }

  const s = Math.sin(walkPhase);
  const c = Math.cos(walkPhase);

  const leftFootLiftY = s < 0 ? s * 3.2 * sNorm : 0;
  const rightFootLiftY = s > 0 ? -s * 3.2 * sNorm : 0;

  return {
    leftFootX: -c * 3.5 * sNorm,
    leftFootLiftY,
    rightFootX: c * 3.5 * sNorm,
    rightFootLiftY,
    torsoBobY: -Math.abs(s) * 1.8 * sNorm,
    torsoLeanRad: 0.055 * sNorm,
  };
}

function makeSubCanvas(
  img: HTMLImageElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, sw);
  c.height = Math.max(1, sh);
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
  }
  return c;
}

export function getSplitCharacterRig(
  key: HdPixelKey,
  img: HTMLImageElement
): SplitCharacterRig | null {
  if (typeof document === 'undefined' || img.naturalWidth === 0 || img.naturalHeight === 0) {
    return null;
  }
  const hit = rigCache.get(key);
  if (hit) return hit;

  const cfg = RIG_SPLIT_CONFIG[key] ?? { hipRatio: 0.75, splitXRatio: 0.5 };
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const hipY = Math.max(1, Math.min(h - 2, Math.round(h * cfg.hipRatio)));
  const splitX = Math.max(1, Math.min(w - 1, Math.round(w * cfg.splitXRatio)));

  // 2px vertical overlap in upper prevents any crack when torso bobs vertically
  const upperH = Math.min(h, hipY + 2);
  const legH = Math.max(1, h - hipY);

  const rig: SplitCharacterRig = {
    upper: makeSubCanvas(img, 0, 0, w, upperH),
    leftLeg: makeSubCanvas(img, 0, hipY, splitX, legH),
    rightLeg: makeSubCanvas(img, splitX, hipY, w - splitX, legH),
    hipY,
    splitX,
    naturalWidth: w,
    naturalHeight: h,
  };
  rigCache.set(key, rig);
  return rig;
}
