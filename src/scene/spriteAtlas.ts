import type { BossKind, RoleId } from '../core/types.ts';

/**
 * Node-safe preloader and registry for hand-drawn ONI x GGD raster art sprites.
 * Returns null gracefully while loading or inside headless Vitest tests.
 */

export type ArtAssetKey =
  | 'office_map_bg'
  | 'lobby_bg'
  | 'char_intern'
  | 'char_veteran'
  | 'char_workaholic'
  | 'char_prompter'
  | 'boss_human'
  | 'boss_ai'
  | 'icon_smile_mask'
  | 'icon_pot_v18'
  | 'icon_token_std'
  | 'icon_coffee_cup'
  | 'icon_wet_floor_sign'
  | 'icon_toilet_lock'
  | 'icon_action_interact'
  | 'icon_elevator_close';

const ASSET_URLS: Record<ArtAssetKey, string> = {
  office_map_bg: '/assets/art/office_map_bg.png',
  lobby_bg: '/assets/art/lobby_bg.png',
  char_intern: '/assets/art/char_intern.png',
  char_veteran: '/assets/art/char_veteran.png',
  char_workaholic: '/assets/art/char_workaholic.png',
  char_prompter: '/assets/art/char_prompter.png',
  boss_human: '/assets/art/boss_human.png',
  boss_ai: '/assets/art/boss_ai.png',
  icon_smile_mask: '/assets/art/icon_smile_mask.png',
  icon_pot_v18: '/assets/art/icon_pot_v18.png',
  icon_token_std: '/assets/art/icon_token_std.png',
  icon_coffee_cup: '/assets/art/icon_coffee_cup.png',
  icon_wet_floor_sign: '/assets/art/icon_wet_floor_sign.png',
  icon_toilet_lock: '/assets/art/icon_toilet_lock.png',
  icon_action_interact: '/assets/art/icon_action_interact.png',
  icon_elevator_close: '/assets/art/icon_elevator_close.png',
};

const ITEM_TO_ART_ICON: Record<string, ArtAssetKey> = {
  smile_mask: 'icon_smile_mask',
  pot_v18: 'icon_pot_v18',
  token_std: 'icon_token_std',
  token_pirate: 'icon_token_std',
  fake_iced_coffee: 'icon_coffee_cup',
  milk_tea: 'icon_coffee_cup',
  wet_floor_sign: 'icon_wet_floor_sign',
  toilet_lock: 'icon_toilet_lock',
  elevator_close_btn: 'icon_elevator_close',
};

const imageCache = new Map<ArtAssetKey, HTMLImageElement>();
let preloadStarted = false;

export function preloadArtAssets(): void {
  if (preloadStarted || typeof Image === 'undefined') return;
  preloadStarted = true;
  for (const [key, url] of Object.entries(ASSET_URLS) as Array<[ArtAssetKey, string]>) {
    const img = new Image();
    img.src = url;
    imageCache.set(key, img);
  }
}

export function getLoadedArtImage(key: ArtAssetKey): HTMLImageElement | null {
  if (!preloadStarted && typeof Image !== 'undefined') {
    preloadArtAssets();
  }
  const img = imageCache.get(key);
  if (!img || !img.complete || img.naturalWidth === 0) return null;
  return img;
}

export function getRoleSpriteKey(roleId: RoleId): ArtAssetKey {
  switch (roleId) {
    case 'intern':
      return 'char_intern';
    case 'veteran':
      return 'char_veteran';
    case 'workaholic':
      return 'char_workaholic';
    case 'prompter':
      return 'char_prompter';
  }
}

export function getBossSpriteKey(kind: BossKind): ArtAssetKey {
  return kind === 'boss_ai' ? 'boss_ai' : 'boss_human';
}

export function getItemArtIconKey(itemId: string): ArtAssetKey | null {
  return ITEM_TO_ART_ICON[itemId] ?? null;
}

export function getItemArtIconUrl(itemId: string): string | null {
  const key = getItemArtIconKey(itemId);
  return key ? ASSET_URLS[key] : null;
}
