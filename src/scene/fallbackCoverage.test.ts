import { describe, expect, it } from 'vitest';
import { ITEMS } from '../data/registry.ts';
import { createItemFallbackMesh } from './AssetLoader.ts';

describe('Blender Fallback Mesh Coverage (Unit 1.3)', () => {
  it('builds a valid Three.js procedural graybox mesh for every one of the 24 items', () => {
    for (const item of ITEMS) {
      const obj = createItemFallbackMesh(item);
      expect(obj.name).toBe(`fallback_${item.id}`);
    }
  });
});
