import { describe, expect, it } from 'vitest';
import {
  ITEMS,
  MODIFIERS_CATALOG,
  MVP_ITEMS,
  ROLES,
  getItemOrThrow,
  getRoleOrThrow
} from './registry.ts';
import {
  validateItemsContract,
  validateModifiersContract,
  validateRolesContract
} from './validateContracts.ts';

describe('Fake It Till Six — Data & Asset Contracts (Unit 1.1)', () => {
  it('validates all 24 items, 4 roles, 5 daily modifiers, and 3 hallucinations', () => {
    expect(validateItemsContract(ITEMS)).toEqual({ valid: true, errors: [] });
    expect(validateRolesContract(ROLES)).toEqual({ valid: true, errors: [] });
    expect(validateModifiersContract(MODIFIERS_CATALOG)).toEqual({ valid: true, errors: [] });

    expect(ITEMS).toHaveLength(24);
    expect(ROLES).toHaveLength(4);
    expect(MODIFIERS_CATALOG.dailyModifiers).toHaveLength(5);
    expect(MODIFIERS_CATALOG.hallucinations).toHaveLength(3);
  });

  it('locks the exact 5 category counts and 5 morphology counts from the normalized spec', () => {
    const byCat = ITEMS.reduce<Record<string, number>>((acc, item) => {
      acc[item.category] = (acc[item.category] ?? 0) + 1;
      return acc;
    }, {});
    expect(byCat).toEqual({
      heal: 5,
      shield: 5,
      sabotage: 6,
      trap: 4,
      team: 4
    });

    const byMorph = ITEMS.reduce<Record<string, number>>((acc, item) => {
      acc[item.morphology] = (acc[item.morphology] ?? 0) + 1;
      return acc;
    }, {});
    expect(byMorph).toEqual({
      instant_self: 5,
      equip_slot: 5,
      cast_target: 7,
      aoe_pulse: 2,
      place_world: 5
    });
  });

  it('locks the exact 8 Step-1 MVP items for rapid slice validation', () => {
    expect(MVP_ITEMS).toHaveLength(8);
    expect(MVP_ITEMS.map((i) => i.id).sort()).toEqual([
      'anti_pot',
      'deep_think_remote',
      'elevator_close_btn',
      'pot_v18',
      'smile_mask',
      'toilet_lock',
      'token_pirate',
      'token_std'
    ]);
  });

  it('enforces strict Blender asset naming parity (models/<id>.glb & icons/<id>.png)', () => {
    for (const item of ITEMS) {
      expect(item.meshPath).toBe(`models/${item.id}.glb`);
      expect(item.iconPath).toBe(`icons/${item.id}.png`);
    }
    expect(getItemOrThrow('anti_pot').slot).toBe('slot_back');
    expect(getRoleOrThrow('workaholic').auraHeatPerSecToOthers).toBeGreaterThan(0);
  });

  it('rejects broken item contracts (duplicate id, mismatched mesh path, invalid socket, unknown effect)', () => {
    const base = ITEMS[0]!;
    const broken = [
      base,
      {
        ...base,
        morphology: 'equip_slot',
        slot: 'none',
        meshPath: 'models/wrong_name.glb',
        effects: [{ type: 'non_existent_effect' }]
      }
    ];
    const result = validateItemsContract(broken);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('duplicate item id'))).toBe(true);
    expect(result.errors.some((e) => e.includes('equip_slot item must bind to a visible socket'))).toBe(true);
    expect(result.errors.some((e) => e.includes('meshPath'))).toBe(true);
    expect(result.errors.some((e) => e.includes('unknown atomic effect type'))).toBe(true);
  });
});
