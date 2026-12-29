import { describe, expect, it } from 'vitest';
import { ITEMS, ROLES } from '../data/registry.ts';
import { getItemSvgMarkup, getRolePortraitSvg } from './comicIcons.ts';

describe('comicIcons 2D vector coverage', () => {
  it('provides valid bold-ink SVG icons for all 24 items', () => {
    expect(ITEMS).toHaveLength(24);
    for (const item of ITEMS) {
      const svg = getItemSvgMarkup(item.id);
      expect(svg, `Missing SVG icon for item ${item.id}`).toContain('<svg');
      expect(svg).toContain('</svg>');
      expect(svg).toContain('#181c24');
    }
  });

  it('provides valid bold-ink portrait SVGs for all 4 worker roles', () => {
    expect(ROLES).toHaveLength(4);
    for (const role of ROLES) {
      const portrait = getRolePortraitSvg(role.id);
      expect(portrait, `Missing portrait SVG for role ${role.id}`).toContain('<svg');
      expect(portrait).toContain('</svg>');
      expect(portrait).toContain('#181c24');
    }
  });
});
