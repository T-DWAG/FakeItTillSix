import { describe, expect, it } from 'vitest';
import { computeGroundedStride } from '../pixel/characterRig.ts';

describe('Grounded bipedal walk kinematics', () => {
  it('locks both feet strictly on ground (0, 0) when idle or blocked against a wall', () => {
    for (const phase of [0, 0.5, 1.57, 3.14, 4.71]) {
      const pose = computeGroundedStride(phase, 0);
      expect(pose.leftFootX).toBe(0);
      expect(pose.leftFootLiftY).toBe(0);
      expect(pose.rightFootX).toBe(0);
      expect(pose.rightFootLiftY).toBe(0);
      expect(pose.torsoBobY).toBe(0);
      expect(pose.torsoLeanRad).toBe(0);
    }
  });

  it('always keeps at least one stance foot planted flush on the floor across the walk cycle', () => {
    for (let i = 0; i < 32; i++) {
      const phase = (i / 32) * Math.PI * 2;
      const pose = computeGroundedStride(phase, 1);
      expect(pose.leftFootLiftY).toBeLessThanOrEqual(0);
      expect(pose.rightFootLiftY).toBeLessThanOrEqual(0);
      expect(Math.abs(pose.leftFootLiftY)).toBeLessThanOrEqual(4);
      expect(Math.abs(pose.rightFootLiftY)).toBeLessThanOrEqual(4);
      expect(pose.leftFootLiftY === 0 || pose.rightFootLiftY === 0).toBe(true);
    }
  });
});
