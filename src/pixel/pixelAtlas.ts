import type { BossKind, RoleId } from '../core/types.ts';

/**
 * Node-safe preloader for crisp 32-bit HD pixel character & office prop sprites
 * under /assets/pixel/. Falls back cleanly to procedural matrices while loading.
 */

export type HdPixelKey =
  | 'px_intern'
  | 'px_veteran'
  | 'px_workaholic'
  | 'px_prompter'
  | 'px_boss_human'
  | 'px_boss_ai'
  | 'prop_desk'
  | 'prop_toilet_stall'
  | 'prop_sink'
  | 'prop_coffee'
  | 'prop_fridge'
  | 'prop_cooler'
  | 'prop_printer'
  | 'prop_server_rack'
  | 'prop_pro_desk'
  | 'prop_breaker'
  | 'prop_whiteboard'
  | 'prop_sofa';

const HD_URLS: Record<HdPixelKey, string> = {
  px_intern: '/assets/pixel/px_intern.png',
  px_veteran: '/assets/pixel/px_veteran.png',
  px_workaholic: '/assets/pixel/px_workaholic.png',
  px_prompter: '/assets/pixel/px_prompter.png',
  px_boss_human: '/assets/pixel/px_boss_human.png',
  px_boss_ai: '/assets/pixel/px_boss_ai.png',
  prop_desk: '/assets/pixel/prop_desk.png',
  prop_toilet_stall: '/assets/pixel/prop_toilet_stall.png',
  prop_sink: '/assets/pixel/prop_sink.png',
  prop_coffee: '/assets/pixel/prop_coffee.png',
  prop_fridge: '/assets/pixel/prop_fridge.png',
  prop_cooler: '/assets/pixel/prop_cooler.png',
  prop_printer: '/assets/pixel/prop_printer.png',
  prop_server_rack: '/assets/pixel/prop_server_rack.png',
  prop_pro_desk: '/assets/pixel/prop_pro_desk.png',
  prop_breaker: '/assets/pixel/prop_breaker.png',
  prop_whiteboard: '/assets/pixel/prop_whiteboard.png',
  prop_sofa: '/assets/pixel/prop_sofa.png',
};

const hdCache = new Map<HdPixelKey, HTMLImageElement>();
let started = false;

export function preloadPixelAtlas(): void {
  if (started || typeof Image === 'undefined') return;
  started = true;
  for (const [k, url] of Object.entries(HD_URLS) as Array<[HdPixelKey, string]>) {
    const img = new Image();
    img.src = url;
    hdCache.set(k, img);
  }
}

export function getHdPixelImage(key: HdPixelKey): HTMLImageElement | null {
  if (!started && typeof Image !== 'undefined') {
    preloadPixelAtlas();
  }
  const img = hdCache.get(key);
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
  return HD_URLS[getRoleHdKey(roleId)];
}

export function getBossHdKey(kind: BossKind): HdPixelKey {
  return kind === 'boss_ai' ? 'px_boss_ai' : 'px_boss_human';
}

export function getPropHdKey(kind: string): HdPixelKey | null {
  switch (kind) {
    case 'workstation':
      return 'prop_desk';
    case 'toilet_stall':
      return 'prop_toilet_stall';
    case 'coffee_machine':
      return 'prop_coffee';
    case 'water_cooler':
      return 'prop_cooler';
    case 'printer':
      return 'prop_printer';
    case 'pro_desk':
      return 'prop_pro_desk';
    case 'power_breaker':
      return 'prop_breaker';
    case 'meeting_board':
      return 'prop_whiteboard';
    default:
      return null;
  }
}
