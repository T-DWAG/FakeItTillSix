import type { BossKind, RoleId } from '../core/types.ts';

/**
 * Node-safe preloader for crisp 32-bit HD pixel characters, bosses, and the 51-asset
 * orthogonal 3/4 modular office kit under /assets/pixel/.
 */

export type HdPixelKey =
  | 'px_intern'
  | 'px_veteran'
  | 'px_workaholic'
  | 'px_prompter'
  | 'px_boss_human'
  | 'px_boss_ai';

export type KitTileKey =
  | 'carpet_main'
  | 'carpet_walk'
  | 'bath_floor'
  | 'parquet_pantry'
  | 'server_floor'
  | 'marble_lobby'
  | 'hazard_stripe'
  | 'woven_rug'
  | 'wall_cap'
  | 'wall_drywall'
  | 'wall_restroom'
  | 'wall_server'
  | 'walnut_boss'
  | 'carpet_meeting';

export type KitPropKey =
  | 'desk_coder'
  | 'desk_overworked'
  | 'desk_cozy'
  | 'desk_pro_ai'
  | 'toilet_stall'
  | 'sink_mirror'
  | 'coffee_bar'
  | 'retro_fridge'
  | 'server_rack'
  | 'elevator_doors'
  | 'filing_bookshelf'
  | 'fabric_sofa'
  | 'conference_table'
  | 'wall_screen'
  | 'boss_desk'
  | 'boss_bookcase'
  | 'cubicle_divider'
  | 'dining_table'
  | 'pantry_microwave'
  | 'leather_sofa'
  | 'glass_wall'
  | 'office_door'
  | 'printer'
  | 'water_cooler'
  | 'whiteboard'
  | 'power_breaker'
  | 'plant_monstera'
  | 'plant_snake'
  | 'trash_bin'
  | 'archive_box'
  | 'side_table'
  | 'floor_papers'
  | 'clipboard'
  | 'wet_floor_sign'
  | 'wall_corkboard'
  | 'wall_clock'
  | 'fire_extinguisher';

const CHAR_URLS: Record<HdPixelKey, string> = {
  px_intern: '/assets/pixel/px_intern.png',
  px_veteran: '/assets/pixel/px_veteran.png',
  px_workaholic: '/assets/pixel/px_workaholic.png',
  px_prompter: '/assets/pixel/px_prompter.png',
  px_boss_human: '/assets/pixel/px_boss_human.png',
  px_boss_ai: '/assets/pixel/px_boss_ai.png',
};

const KIT_TILE_KEYS: readonly KitTileKey[] = [
  'carpet_main',
  'carpet_walk',
  'bath_floor',
  'parquet_pantry',
  'server_floor',
  'marble_lobby',
  'hazard_stripe',
  'woven_rug',
  'wall_cap',
  'wall_drywall',
  'wall_restroom',
  'wall_server',
  'walnut_boss',
  'carpet_meeting',
];

const KIT_PROP_KEYS: readonly KitPropKey[] = [
  'desk_coder',
  'desk_overworked',
  'desk_cozy',
  'desk_pro_ai',
  'toilet_stall',
  'sink_mirror',
  'coffee_bar',
  'retro_fridge',
  'server_rack',
  'elevator_doors',
  'filing_bookshelf',
  'fabric_sofa',
  'conference_table',
  'wall_screen',
  'boss_desk',
  'boss_bookcase',
  'cubicle_divider',
  'dining_table',
  'pantry_microwave',
  'leather_sofa',
  'glass_wall',
  'office_door',
  'printer',
  'water_cooler',
  'whiteboard',
  'power_breaker',
  'plant_monstera',
  'plant_snake',
  'trash_bin',
  'archive_box',
  'side_table',
  'floor_papers',
  'clipboard',
  'wet_floor_sign',
  'wall_corkboard',
  'wall_clock',
  'fire_extinguisher',
];

const charCache = new Map<HdPixelKey, HTMLImageElement>();
const tileCache = new Map<KitTileKey, HTMLImageElement>();
const propCache = new Map<KitPropKey, HTMLImageElement>();
const tileListeners = new Set<() => void>();
let started = false;
let loadedTileCount = 0;

function notifyTileListeners(): void {
  for (const cb of tileListeners) cb();
}

export function preloadPixelAtlas(): void {
  if (started || typeof Image === 'undefined') return;
  started = true;

  for (const [k, url] of Object.entries(CHAR_URLS) as Array<[HdPixelKey, string]>) {
    const img = new Image();
    img.src = url;
    charCache.set(k, img);
  }

  for (const tk of KIT_TILE_KEYS) {
    const img = new Image();
    img.onload = () => {
      loadedTileCount += 1;
      if (loadedTileCount === KIT_TILE_KEYS.length || loadedTileCount % 4 === 0) {
        notifyTileListeners();
      }
    };
    img.src = `/assets/pixel/kit/tiles/tile_${tk}.png`;
    tileCache.set(tk, img);
  }

  for (const pk of KIT_PROP_KEYS) {
    const img = new Image();
    img.src = `/assets/pixel/kit/props/prop_${pk}.png`;
    propCache.set(pk, img);
  }
}

export function onKitTilesLoaded(cb: () => void): () => void {
  if (!started && typeof Image !== 'undefined') preloadPixelAtlas();
  tileListeners.add(cb);
  return () => {
    tileListeners.delete(cb);
  };
}

export function getHdPixelImage(key: HdPixelKey): HTMLImageElement | null {
  if (!started && typeof Image !== 'undefined') preloadPixelAtlas();
  const img = charCache.get(key);
  if (!img || !img.complete || img.naturalWidth === 0) return null;
  return img;
}

export function getKitTileImage(key: KitTileKey): HTMLImageElement | null {
  if (!started && typeof Image !== 'undefined') preloadPixelAtlas();
  const img = tileCache.get(key);
  if (!img || !img.complete || img.naturalWidth === 0) return null;
  return img;
}

export function getKitPropImage(key: KitPropKey): HTMLImageElement | null {
  if (!started && typeof Image !== 'undefined') preloadPixelAtlas();
  const img = propCache.get(key);
  if (!img || !img.complete || img.naturalWidth === 0) return null;
  return img;
}

export function getRoleHdKey(roleId: RoleId): HdPixelKey {
  switch (roleId) {
    case 'intern':
      return 'px_intern';
    case 'veteran':
      return 'px_veteran';
    case 'workaholic':
      return 'px_workaholic';
    case 'prompter':
      return 'px_prompter';
  }
}

export function getRoleHdUrl(roleId: RoleId): string {
  return CHAR_URLS[getRoleHdKey(roleId)];
}

export function getBossHdKey(kind: BossKind): HdPixelKey {
  return kind === 'boss_ai' ? 'px_boss_ai' : 'px_boss_human';
}

export function getPropHdKey(kind: string, variant?: string): KitPropKey | null {
  if (kind === 'workstation') {
    if (variant === 'desk_overworked' || variant === 'desk_cozy' || variant === 'desk_coder') {
      return variant;
    }
    return 'desk_coder';
  }
  if (kind === 'sofa') {
    return variant === 'leather_sofa' ? 'leather_sofa' : 'fabric_sofa';
  }
  switch (kind) {
    case 'pro_desk':
      return 'desk_pro_ai';
    case 'boss_desk':
      return 'boss_desk';
    case 'conference_table':
      return 'conference_table';
    case 'toilet_stall':
      return 'toilet_stall';
    case 'coffee_machine':
      return 'coffee_bar';
    case 'fridge':
      return 'retro_fridge';
    case 'microwave':
      return 'pantry_microwave';
    case 'water_cooler':
      return 'water_cooler';
    case 'printer':
      return 'printer';
    case 'power_breaker':
      return 'power_breaker';
    case 'meeting_board':
      return 'whiteboard';
    case 'trash_bin':
      return 'trash_bin';
    case 'fire_extinguisher':
      return 'fire_extinguisher';
    default:
      return null;
  }
}
