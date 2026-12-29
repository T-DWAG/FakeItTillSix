import { describe, expect, it } from 'vitest';
import { ITEMS, ROLES } from '../data/registry.ts';
import {
  PIXEL_BOSS_MATRICES,
  PIXEL_ITEM_MATRICES,
  PIXEL_ROLE_MATRICES,
} from '../pixel/pixelSprites.ts';

describe('16-bit pixel matrix sprite coverage', () => {
  it('provides pixel matrices for all 24 items in src/data/items.json', () => {
    expect(ITEMS).toHaveLength(24);
    for (const item of ITEMS) {
      const rows = PIXEL_ITEM_MATRICES[item.id];
      expect(rows, `Missing pixel matrix for item ${item.id}`).toBeDefined();
      expect(rows!.length).toBeGreaterThanOrEqual(6);
    }
  });

  it('provides 2-frame animation matrices for all 4 roles and 2 bosses', () => {
    expect(ROLES).toHaveLength(4);
    for (const role of ROLES) {
      const frames = PIXEL_ROLE_MATRICES[role.id];
      expect(frames).toHaveLength(2);
      expect(frames[0].length).toBeGreaterThanOrEqual(16);
    }
    expect(PIXEL_BOSS_MATRICES.boss_human).toHaveLength(2);
    expect(PIXEL_BOSS_MATRICES.boss_ai).toHaveLength(2);
  });
});
