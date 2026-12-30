// ============================================================================
// Fake It Till Six (《演到六点！》) — Core Domain & Asset Contracts
// Zero engine / DOM dependencies. Portable 1:1 to Three.js, Steam, or Cocos.
// ============================================================================

export const SOCKET_SLOTS = [
  'slot_face',
  'slot_back',
  'slot_waist',
  'slot_hand',
  'none'
] as const;
export type SocketSlot = (typeof SOCKET_SLOTS)[number];

export const ITEM_CATEGORIES = ['heal', 'shield', 'sabotage', 'trap', 'team'] as const;
export type ItemCategory = (typeof ITEM_CATEGORIES)[number];

export const ITEM_MORPHOLOGIES = [
  'instant_self',
  'equip_slot',
  'cast_target',
  'aoe_pulse',
  'place_world'
] as const;
export type ItemMorphology = (typeof ITEM_MORPHOLOGIES)[number];

export const ITEM_RARITIES = ['common', 'rare', 'epic'] as const;
export type ItemRarity = (typeof ITEM_RARITIES)[number];

export const FALLBACK_SHAPES = ['box', 'cylinder', 'sphere', 'cone', 'torus', 'plane'] as const;
export type FallbackShape = (typeof FALLBACK_SHAPES)[number];

export const ROLE_IDS = ['intern', 'veteran', 'workaholic', 'prompter'] as const;
export type RoleId = (typeof ROLE_IDS)[number];

export const BOSS_KINDS = ['boss_human', 'boss_ai'] as const;
export type BossKind = (typeof BOSS_KINDS)[number];

export const ANIMATION_IDS = [
  'idle',
  'walk',
  'walk_panic',
  'typing',
  'toilet_squat',
  'draw_pie',
  'drink_sip',
  'kick_printer',
  'pull_lever',
  'sofa_nap',
  'rummage',
  'spray_foam',
  'interact',
  'throw_slap',
  'slip_fall',
  'crazy_run',
  'mask_shatter'
] as const;
export type AnimationId = (typeof ANIMATION_IDS)[number];

export const SCENE_OBJECT_KINDS = [
  'workstation',
  'toilet_stall',
  'pro_desk',
  'coffee_machine',
  'water_cooler',
  'printer',
  'power_breaker',
  'meeting_board',
  'boss_desk',
  'conference_table',
  'fridge',
  'microwave',
  'sofa',
  'trash_bin',
  'fire_extinguisher',
  'elevator',
  'world_prop'
] as const;
export type SceneObjectKind = (typeof SCENE_OBJECT_KINDS)[number];

export const SHIELD_KINDS = [
  'mask',
  'alt_account',
  'reflect_sabotage',
  'anc_noise_cancel',
  'boss_pass',
  'auto_reply',
  'pro_unlimited'
] as const;
export type ShieldKind = (typeof SHIELD_KINDS)[number];

export const CONTROL_KINDS = ['meeting_root', 'slip_slide', 'freeze', 'slow'] as const;
export type ControlKind = (typeof CONTROL_KINDS)[number];

export const HALLUCINATION_KINDS = ['boss_insult', 'six_fingers', 'freeze_loop'] as const;
export type HallucinationKind = (typeof HALLUCINATION_KINDS)[number];

export const WORLD_ZONE_KINDS = ['group_buy', 'trap_coffee', 'wet_floor'] as const;
export type WorldZoneKind = (typeof WORLD_ZONE_KINDS)[number];

export const ATOMIC_EFFECT_TYPES = [
  'modify_heat',
  'modify_kpi',
  'drain_token',
  'grant_shield',
  'roll_hallucination',
  'apply_control',
  'interrupt_channel',
  'set_scene_state',
  'control_boss_aggro',
  'calm_crazy',
  'spawn_world_zone'
] as const;
export type AtomicEffectType = (typeof ATOMIC_EFFECT_TYPES)[number];

export type EffectTargetScope = 'self' | 'target' | 'aoe_others' | 'aoe_all' | 'scene_object';

export type AtomicEffect =
  | {
      type: 'modify_heat';
      scope: EffectTargetScope;
      delta: number;
      durationSec?: number;
    }
  | {
      type: 'modify_kpi';
      scope: 'self' | 'target';
      delta: number;
    }
  | {
      type: 'drain_token';
      source: 'shared_pool' | 'target_actor';
      amount: number;
      drainAll?: boolean;
      durationSec?: number;
    }
  | {
      type: 'grant_shield';
      scope: 'self';
      shieldKind: ShieldKind;
      charges?: number;
      durationSec?: number;
      maxStacks?: number;
      sideEffect?: 'deaf_footsteps' | 'beacon_visible' | 'smoke_slow';
    }
  | {
      type: 'roll_hallucination';
      scope: 'self';
      chance: number;
      forcedKind?: HallucinationKind;
    }
  | {
      type: 'apply_control';
      scope: 'self' | 'target' | 'aoe_others';
      controlKind: ControlKind;
      durationSec: number;
      speedMultiplier?: number;
      dropItems?: boolean;
      radius?: number;
    }
  | {
      type: 'interrupt_channel';
      scope: 'target' | 'aoe_others';
      radius?: number;
    }
  | {
      type: 'set_scene_state';
      objectKind: SceneObjectKind;
      nextState: string;
      durationSec?: number;
      deltaSec?: number;
    }
  | {
      type: 'control_boss_aggro';
      mode: 'attract' | 'redirect' | 'clear';
      scope: 'self' | 'target';
      requiresPirateHistory?: boolean;
    }
  | {
      type: 'calm_crazy';
      scope: 'target';
      heatResetTo: number;
    }
  | {
      type: 'spawn_world_zone';
      zoneKind: WorldZoneKind;
      radius: number;
      durationSec: number;
      requiredPlayers?: number;
      channelSec?: number;
      heatDelta?: number;
      dropItems?: boolean;
    };

export interface ItemDefinition {
  id: string;
  name: string;
  category: ItemCategory;
  morphology: ItemMorphology;
  rarity: ItemRarity;
  slot: SocketSlot;
  cooldownSec: number;
  charges: number;
  mvpIncluded: boolean;
  meshPath: string;
  iconPath: string;
  fallbackColor: string;
  fallbackShape: FallbackShape;
  summary: string;
  effects: AtomicEffect[];
}

export interface RoleDefinition {
  id: RoleId;
  name: string;
  title: string;
  moveSpeedMult: number;
  pickupSpeedMult: number;
  handWorkKpiMult: number;
  tokenHealMult: number;
  toiletHealMult: number;
  startingMasks: number;
  immuneTo429: boolean;
  canDetectFake: boolean;
  bossHeatMult: number;
  awayFromSlackingHeatMult: number;
  auraHeatPerSecToOthers: number;
  auraRadius: number;
  freezeOn429Sec: number;
  bodyColor: string;
  accentColor: string;
  accessoryLabel: string;
  passiveDesc: string;
  weaknessDesc: string;
}

export interface ModifierDefinition {
  id: string;
  name: string;
  description: string;
  tokenSpawnRateMult?: number;
  bossKindOverride?: BossKind;
  singleProDeskOnly?: boolean;
  passiveHeatMult?: number;
  periodicSilenceIntervalSec?: number;
  periodicSilenceDurationSec?: number;
}

export interface HallucinationDefinition {
  id: HallucinationKind;
  name: string;
  toastText: string;
  description: string;
  bossSpeedMult?: number;
  kpiPenalty?: number;
  freezeSec?: number;
  requiresUndoToClear?: boolean;
}

export interface ModifiersCatalog {
  dailyModifiers: ModifierDefinition[];
  hallucinations: HallucinationDefinition[];
}

export interface Vec2 {
  x: number;
  z: number;
}

export type PlayerCommand =
  | { type: 'MOVE'; actorId: string; dir: Vec2 }
  | { type: 'INTERACT'; actorId: string; targetObjectId?: string }
  | { type: 'USE_ITEM'; actorId: string; slotIndex: number; targetActorId?: string }
  | { type: 'DROP_ITEM'; actorId: string; slotIndex: number };

export interface AwardResult {
  awardId: 'best_scapegoat' | 'first_crazy' | 'toilet_god' | 'token_blackhole';
  title: string;
  winnerId: string;
  winnerName: string;
  statLabel: string;
}

export type GameEvent =
  | { type: 'ITEM_USED'; actorId: string; targetId?: string; itemId: string }
  | { type: 'SABOTAGE_REFLECTED'; attackerId: string; defenderId: string; itemId: string }
  | { type: 'MASK_BROKEN'; actorId: string; remainingMasks: number }
  | { type: 'CRAZY_TRIGGERED'; actorId: string }
  | { type: 'CRAZY_CALMED'; actorId: string; saviorId: string }
  | { type: 'ERROR_429'; actorId: string }
  | { type: 'HALLUCINATION'; actorId: string; kind: HallucinationKind }
  | { type: 'ITEMS_DROPPED'; actorId: string; itemIds: string[]; position: Vec2 }
  | { type: 'BOSS_SLIPPED'; position: Vec2; bowledActorIds: string[] }
  | { type: 'SCENE_STATE_CHANGED'; objectId: string; kind: SceneObjectKind; state: string }
  | { type: 'ELEVATOR_OPEN'; secondsLeft: number; capacity: number }
  | { type: 'HIT_STOP'; durationSec: number; reason: 'mask_broken' | 'sabotage_reflected' | 'elevator_pinch' }
  | { type: 'MATCH_END'; escapedIds: string[]; awards: AwardResult[] };
