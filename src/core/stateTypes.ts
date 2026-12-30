import type {
  AnimationId,
  AwardResult,
  BossKind,
  RoleId,
  SceneObjectKind,
  SocketSlot,
  Vec2,
  WorldZoneKind
} from './types.ts';

export type VisibleSocketSlot = Exclude<SocketSlot, 'none'>;

export interface HeatOverTimeEffect {
  remainingSec: number;
  heatPerSec: number;
}

export interface ActorControlsState {
  rootSec: number;
  slipSec: number;
  slipDir: Vec2;
  freezeSec: number;
  slowSec: number;
  slowMult: number;
}

export interface ActorChannelState {
  objectId: string;
  kind: 'work' | 'toilet' | 'coffee' | 'pro' | 'nap';
}

export interface ActorStats {
  sabotagesLanded: number;
  crazyCount: number;
  firstCrazyAtSec: number | null;
  toiletSec: number;
  sharedTokensConsumed: number;
}

export interface ActorState {
  id: string;
  name: string;
  roleId: RoleId;
  isPlayer: boolean;
  position: Vec2;
  facing: Vec2;
  moveInput: Vec2;
  heat: number;
  kpi: number;
  personalTokens: number;
  inventory: string[];
  cooldowns: Record<string, number>;
  slots: Record<VisibleSocketSlot, string | null>;
  masks: number;
  altAccounts: number;
  reflectCharges: number;
  bossPassCharges: number;
  ancTimerSec: number;
  proUnlimitedTimerSec: number;
  autoReplyTimerSec: number;
  controls: ActorControlsState;
  heatOverTime: HeatOverTimeEffect[];
  activeChannel: ActorChannelState | null;
  isCrazy: boolean;
  escaped: boolean;
  usedPirateRecentlySec: number;
  awayFromSlackingSec: number;
  anim: AnimationId;
  actionPoseTimerSec: number;
  stats: ActorStats;
}

export interface BossState {
  kind: BossKind;
  position: Vec2;
  facing: Vec2;
  patrolIndex: number;
  aggroTargetId: string | null;
  enragedTimerSec: number;
  speedMult: number;
  slipSec: number;
  slipDir: Vec2;
  anim: AnimationId;
}

export interface SceneObjectState {
  id: string;
  kind: SceneObjectKind;
  label: string;
  variant?: string;
  position: Vec2;
  radius: number;
  state: string;
  stateTimerSec: number;
  occupantId: string | null;
  fakeBrokenByActorId: string | null;
  capacity?: number;
  boardedIds?: string[];
  openTimeRemainingSec?: number;
}

export interface WorldPickup {
  id: string;
  itemId: string;
  position: Vec2;
  pickupLockSec: number;
}

export interface WorldZone {
  id: string;
  kind: WorldZoneKind;
  ownerId: string;
  ownerGraceSec: number;
  position: Vec2;
  radius: number;
  remainingSec: number;
  channelProgressSec: number;
  requiredPlayers: number;
  channelSec: number;
  heatDelta: number;
  dropItems: boolean;
}

export interface MatchState {
  matchDurationSec: number;
  elapsedSec: number;
  timeRemainingSec: number;
  phase: 1 | 2 | 3;
  sharedTokenPool: number;
  maxSharedTokenPool: number;
  activeModifiers: string[];
  silenceTimerSec: number;
  nextSilenceInSec: number;
  blackoutTimerSec: number;
  hitStopSec: number;
  actors: ActorState[];
  boss: BossState;
  sceneObjects: SceneObjectState[];
  pickups: WorldPickup[];
  zones: WorldZone[];
  ended: boolean;
  awards: AwardResult[];
}
