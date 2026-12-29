import {
  ATOMIC_EFFECT_TYPES,
  FALLBACK_SHAPES,
  HALLUCINATION_KINDS,
  ITEM_CATEGORIES,
  ITEM_MORPHOLOGIES,
  ITEM_RARITIES,
  ROLE_IDS,
  SOCKET_SLOTS,
  type ItemDefinition,
  type ModifiersCatalog,
  type RoleDefinition
} from '../core/types.ts';

export interface ContractValidationResult {
  valid: boolean;
  errors: string[];
}

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const ID_RE = /^[a-z0-9_]+$/;

function inSet<T extends string>(allowed: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value);
}

export function validateItemsContract(items: unknown): ContractValidationResult {
  const errors: string[] = [];
  if (!Array.isArray(items)) {
    return { valid: false, errors: ['items.json must be an array'] };
  }

  const seenIds = new Set<string>();

  items.forEach((raw, idx) => {
    const item = raw as Partial<ItemDefinition>;
    const prefix = `items[${idx}] (${item.id ?? 'unknown'})`;

    if (!item.id || typeof item.id !== 'string' || !ID_RE.test(item.id)) {
      errors.push(`${prefix}: invalid id (must be snake_case ascii)`);
    } else if (seenIds.has(item.id)) {
      errors.push(`${prefix}: duplicate item id "${item.id}"`);
    } else {
      seenIds.add(item.id);
    }

    if (!item.name || typeof item.name !== 'string') {
      errors.push(`${prefix}: missing name`);
    }
    if (!inSet(ITEM_CATEGORIES, item.category)) {
      errors.push(`${prefix}: invalid category "${String(item.category)}"`);
    }
    if (!inSet(ITEM_MORPHOLOGIES, item.morphology)) {
      errors.push(`${prefix}: invalid morphology "${String(item.morphology)}"`);
    }
    if (!inSet(ITEM_RARITIES, item.rarity)) {
      errors.push(`${prefix}: invalid rarity "${String(item.rarity)}"`);
    }
    if (!inSet(SOCKET_SLOTS, item.slot)) {
      errors.push(`${prefix}: invalid socket slot "${String(item.slot)}"`);
    }
    if (item.morphology === 'equip_slot' && item.slot === 'none') {
      errors.push(`${prefix}: equip_slot item must bind to a visible socket, not "none"`);
    }
    if (!inSet(FALLBACK_SHAPES, item.fallbackShape)) {
      errors.push(`${prefix}: invalid fallbackShape "${String(item.fallbackShape)}"`);
    }
    if (typeof item.fallbackColor !== 'string' || !HEX_COLOR_RE.test(item.fallbackColor)) {
      errors.push(`${prefix}: fallbackColor must be #RRGGBB`);
    }
    if (typeof item.id === 'string') {
      const expectedMesh = `models/${item.id}.glb`;
      const expectedIcon = `icons/${item.id}.png`;
      if (item.meshPath !== expectedMesh) {
        errors.push(`${prefix}: meshPath "${String(item.meshPath)}" must match "${expectedMesh}"`);
      }
      if (item.iconPath !== expectedIcon) {
        errors.push(`${prefix}: iconPath "${String(item.iconPath)}" must match "${expectedIcon}"`);
      }
    }
    if (typeof item.cooldownSec !== 'number' || item.cooldownSec < 0) {
      errors.push(`${prefix}: cooldownSec must be >= 0`);
    }
    if (typeof item.charges !== 'number' || item.charges < 1) {
      errors.push(`${prefix}: charges must be >= 1`);
    }
    if (typeof item.mvpIncluded !== 'boolean') {
      errors.push(`${prefix}: mvpIncluded must be boolean`);
    }
    if (!Array.isArray(item.effects) || item.effects.length === 0) {
      errors.push(`${prefix}: effects must be a non-empty array of AtomicEffect`);
    } else {
      item.effects.forEach((eff, eIdx) => {
        if (!eff || typeof eff !== 'object' || !inSet(ATOMIC_EFFECT_TYPES, (eff as { type?: unknown }).type)) {
          errors.push(`${prefix}.effects[${eIdx}]: unknown atomic effect type "${String((eff as { type?: unknown })?.type)}"`);
        }
      });
    }
  });

  return { valid: errors.length === 0, errors };
}

export function validateRolesContract(roles: unknown): ContractValidationResult {
  const errors: string[] = [];
  if (!Array.isArray(roles)) {
    return { valid: false, errors: ['roles.json must be an array'] };
  }

  const seen = new Set<string>();
  roles.forEach((raw, idx) => {
    const role = raw as Partial<RoleDefinition>;
    const prefix = `roles[${idx}] (${role.id ?? 'unknown'})`;
    if (!inSet(ROLE_IDS, role.id)) {
      errors.push(`${prefix}: invalid role id "${String(role.id)}"`);
    } else if (seen.has(role.id)) {
      errors.push(`${prefix}: duplicate role id "${role.id}"`);
    } else {
      seen.add(role.id);
    }
    if (typeof role.moveSpeedMult !== 'number' || role.moveSpeedMult <= 0) {
      errors.push(`${prefix}: moveSpeedMult must be > 0`);
    }
    if (typeof role.bodyColor !== 'string' || !HEX_COLOR_RE.test(role.bodyColor)) {
      errors.push(`${prefix}: bodyColor must be #RRGGBB`);
    }
    if (typeof role.accentColor !== 'string' || !HEX_COLOR_RE.test(role.accentColor)) {
      errors.push(`${prefix}: accentColor must be #RRGGBB`);
    }
  });

  for (const requiredRole of ROLE_IDS) {
    if (!seen.has(requiredRole)) {
      errors.push(`roles.json missing required role "${requiredRole}"`);
    }
  }

  return { valid: errors.length === 0, errors };
}

export function validateModifiersContract(catalog: unknown): ContractValidationResult {
  const errors: string[] = [];
  if (!catalog || typeof catalog !== 'object') {
    return { valid: false, errors: ['modifiers.json must be an object'] };
  }

  const c = catalog as Partial<ModifiersCatalog>;
  if (!Array.isArray(c.dailyModifiers) || c.dailyModifiers.length === 0) {
    errors.push('modifiers.json: dailyModifiers must be non-empty array');
  } else {
    const seen = new Set<string>();
    c.dailyModifiers.forEach((m, idx) => {
      if (!m.id || !ID_RE.test(m.id)) {
        errors.push(`dailyModifiers[${idx}]: invalid id`);
      } else if (seen.has(m.id)) {
        errors.push(`dailyModifiers[${idx}]: duplicate id "${m.id}"`);
      } else {
        seen.add(m.id);
      }
      if (!m.name) errors.push(`dailyModifiers[${idx}]: missing name`);
    });
  }

  if (!Array.isArray(c.hallucinations) || c.hallucinations.length === 0) {
    errors.push('modifiers.json: hallucinations must be non-empty array');
  } else {
    const seen = new Set<string>();
    c.hallucinations.forEach((h, idx) => {
      if (!inSet(HALLUCINATION_KINDS, h.id)) {
        errors.push(`hallucinations[${idx}]: invalid kind "${String(h.id)}"`);
      } else if (seen.has(h.id)) {
        errors.push(`hallucinations[${idx}]: duplicate kind "${h.id}"`);
      } else {
        seen.add(h.id);
      }
      if (!h.toastText) errors.push(`hallucinations[${idx}]: missing toastText`);
    });
    for (const required of HALLUCINATION_KINDS) {
      if (!seen.has(required)) {
        errors.push(`modifiers.json missing required hallucination "${required}"`);
      }
    }
  }

  return { valid: errors.length === 0, errors };
}
