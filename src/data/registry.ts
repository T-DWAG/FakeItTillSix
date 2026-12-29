import rawItems from './items.json';
import rawRoles from './roles.json';
import rawModifiers from './modifiers.json';
import type {
  HallucinationDefinition,
  HallucinationKind,
  ItemDefinition,
  ModifierDefinition,
  ModifiersCatalog,
  RoleDefinition,
  RoleId
} from '../core/types.ts';
import {
  validateItemsContract,
  validateModifiersContract,
  validateRolesContract
} from './validateContracts.ts';

function assertValid(label: string, result: { valid: boolean; errors: string[] }): void {
  if (!result.valid) {
    throw new Error(`[ContractError:${label}]\n- ${result.errors.join('\n- ')}`);
  }
}

assertValid('items.json', validateItemsContract(rawItems));
assertValid('roles.json', validateRolesContract(rawRoles));
assertValid('modifiers.json', validateModifiersContract(rawModifiers));

export const ITEMS: readonly ItemDefinition[] = rawItems as ItemDefinition[];
export const MVP_ITEMS: readonly ItemDefinition[] = ITEMS.filter((i) => i.mvpIncluded);
export const ROLES: readonly RoleDefinition[] = rawRoles as RoleDefinition[];
export const MODIFIERS_CATALOG: ModifiersCatalog = rawModifiers as ModifiersCatalog;

const itemMap = new Map<string, ItemDefinition>(ITEMS.map((i) => [i.id, i]));
const roleMap = new Map<RoleId, RoleDefinition>(ROLES.map((r) => [r.id, r]));
const hallucinationMap = new Map<HallucinationKind, HallucinationDefinition>(
  MODIFIERS_CATALOG.hallucinations.map((h) => [h.id, h])
);
const modifierMap = new Map<string, ModifierDefinition>(
  MODIFIERS_CATALOG.dailyModifiers.map((m) => [m.id, m])
);

export function getItemOrThrow(id: string): ItemDefinition {
  const found = itemMap.get(id);
  if (!found) throw new Error(`Unknown item id: "${id}"`);
  return found;
}

export function getRoleOrThrow(id: RoleId): RoleDefinition {
  const found = roleMap.get(id);
  if (!found) throw new Error(`Unknown role id: "${id}"`);
  return found;
}

export function getHallucinationOrThrow(id: HallucinationKind): HallucinationDefinition {
  const found = hallucinationMap.get(id);
  if (!found) throw new Error(`Unknown hallucination kind: "${id}"`);
  return found;
}

export function getModifierOrThrow(id: string): ModifierDefinition {
  const found = modifierMap.get(id);
  if (!found) throw new Error(`Unknown modifier id: "${id}"`);
  return found;
}
