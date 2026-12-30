import {
  ITEMS,
  MVP_ITEMS,
  ROLES,
  getModifierOrThrow,
  getRoleOrThrow
} from '../data/registry.ts';
import { decideAiColleagueCommands, stepBoss } from './aiColleagues.ts';
import { EventBus } from './eventBus.ts';
import {
  MAX_INVENTORY_SLOTS,
  applyHeatDelta,
  clearActorChannel,
  dropInventorySlot,
  syncActorVisualSlots,
  triggerWetFloorSlide,
  useInventoryItem,
  type EffectContext
} from './itemEffects.ts';
import {
  BOSS_PATROL_WAYPOINTS,
  ITEM_SPAWN_PADS,
  SCENE_OBJECT_BLUEPRINTS,
  WORKER_SPAWN_POINTS,
  distance
} from './mapLayout.ts';
import { resolveTileMovement } from './tileCollision.ts';
import type { ActorState, MatchState, SceneObjectState } from './stateTypes.ts';
import type { AwardResult, PlayerCommand, RoleId } from './types.ts';

export interface SimulationOptions {
  playerRoleId?: RoleId;
  activeModifiers?: string[];
  mvpOnlyItems?: boolean;
  matchDurationSec?: number;
  initialSharedPool?: number;
  rng?: () => number;
}

const AI_NAMES = ['老王', '卷卷', '阿杰'];

export class GameSimulation {
  readonly state: MatchState;
  readonly bus = new EventBus();
  private readonly rng: () => number;
  private readonly itemPoolIds: string[];
  private entityCounter = 0;
  private itemSpawnTimerSec = 4;
  private aiThinkTimerSec = 0;

  constructor(options: SimulationOptions = {}) {
    this.rng = options.rng ?? Math.random;
    const playerRoleId = options.playerRoleId ?? 'intern';
    const activeModifiers = options.activeModifiers ?? [];
    const matchDurationSec = options.matchDurationSec ?? 180;
    const maxSharedPool = options.initialSharedPool ?? 1600;

    this.itemPoolIds = (options.mvpOnlyItems ? MVP_ITEMS : ITEMS).map((i) => i.id);

    const otherRoles = ROLES.map((r) => r.id).filter((id) => id !== playerRoleId);
    const assignedRoles: RoleId[] = [playerRoleId, ...otherRoles.slice(0, 3)];

    const actors: ActorState[] = assignedRoles.map((roleId, idx) => {
      const role = getRoleOrThrow(roleId);
      const spawn = WORKER_SPAWN_POINTS[idx] ?? { x: 0, z: 0 };
      const actor: ActorState = {
        id: idx === 0 ? 'player' : `ai_${idx}`,
        name: idx === 0 ? `你(${role.name})` : `${AI_NAMES[idx - 1] ?? '同事'}(${role.name})`,
        roleId,
        isPlayer: idx === 0,
        position: { ...spawn },
        facing: { x: 0, z: 1 },
        moveInput: { x: 0, z: 0 },
        heat: 12,
        kpi: 0,
        personalTokens: 400,
        inventory: idx === 0 ? ['token_std', 'pot_v18'] : ['token_std'],
        cooldowns: {},
        slots: { slot_face: null, slot_back: null, slot_waist: null, slot_hand: null },
        masks: role.startingMasks,
        altAccounts: 0,
        reflectCharges: 0,
        bossPassCharges: 0,
        ancTimerSec: 0,
        proUnlimitedTimerSec: 0,
        autoReplyTimerSec: 0,
        controls: {
          rootSec: 0,
          slipSec: 0,
          slipDir: { x: 0, z: 1 },
          freezeSec: 0,
          slowSec: 0,
          slowMult: 1
        },
        heatOverTime: [],
        activeChannel: null,
        isCrazy: false,
        escaped: false,
        usedPirateRecentlySec: 0,
        awayFromSlackingSec: 0,
        anim: 'idle',
        actionPoseTimerSec: 0,
        stats: {
          sabotagesLanded: 0,
          crazyCount: 0,
          firstCrazyAtSec: null,
          toiletSec: 0,
          sharedTokensConsumed: 0
        }
      };
      syncActorVisualSlots(actor);
      return actor;
    });

    const bossKind = activeModifiers.some((id) => getModifierOrThrow(id).bossKindOverride === 'boss_ai')
      ? 'boss_ai'
      : 'boss_human';

    const sceneObjects: SceneObjectState[] = SCENE_OBJECT_BLUEPRINTS.map((bp) => ({
      id: bp.id,
      kind: bp.kind,
      label: bp.label,
      variant: bp.variant,
      position: { ...bp.position },
      radius: bp.radius,
      state: bp.initialState,
      stateTimerSec: 0,
      occupantId: null,
      fakeBrokenByActorId: null,
      capacity: bp.capacity,
      boardedIds: bp.kind === 'elevator' ? [] : undefined,
      openTimeRemainingSec: bp.kind === 'elevator' ? 20 : undefined
    }));

    const silenceMod = activeModifiers
      .map((id) => getModifierOrThrow(id))
      .find((m) => m.periodicSilenceIntervalSec);

    this.state = {
      matchDurationSec,
      elapsedSec: 0,
      timeRemainingSec: matchDurationSec,
      phase: 1,
      sharedTokenPool: maxSharedPool,
      maxSharedTokenPool: maxSharedPool,
      activeModifiers,
      silenceTimerSec: 0,
      nextSilenceInSec: silenceMod?.periodicSilenceIntervalSec ?? 0,
      blackoutTimerSec: 0,
      hitStopSec: 0,
      actors,
      boss: {
        kind: bossKind,
        position: { ...BOSS_PATROL_WAYPOINTS[0]! },
        facing: { x: 0, z: 1 },
        patrolIndex: 1,
        aggroTargetId: null,
        enragedTimerSec: 0,
        speedMult: 1.0,
        slipSec: 0,
        slipDir: { x: 0, z: 1 },
        anim: 'walk'
      },
      sceneObjects,
      pickups: [],
      zones: [],
      ended: false,
      awards: []
    };

    for (let i = 0; i < 5; i++) {
      this.spawnRandomPickup(i);
    }
  }

  private get ctx(): EffectContext {
    return {
      state: this.state,
      bus: this.bus,
      rng: this.rng,
      nextEntityId: (prefix) => `${prefix}_${++this.entityCounter}`
    };
  }

  private spawnRandomPickup(padIdx?: number): void {
    if (this.state.pickups.length >= 9) return;
    const pad =
      ITEM_SPAWN_PADS[
        padIdx !== undefined
          ? padIdx % ITEM_SPAWN_PADS.length
          : Math.floor(this.rng() * ITEM_SPAWN_PADS.length)
      ]!;
    const itemId = this.itemPoolIds[Math.floor(this.rng() * this.itemPoolIds.length)] ?? 'token_std';
    this.state.pickups.push({
      id: `pick_${++this.entityCounter}`,
      itemId,
      position: { ...pad },
      pickupLockSec: 0
    });
  }

  dispatch(cmd: PlayerCommand): boolean {
    if (this.state.ended) return false;
    const actor = this.state.actors.find((a) => a.id === cmd.actorId);
    if (!actor || actor.escaped) return false;

    switch (cmd.type) {
      case 'MOVE': {
        const len = Math.hypot(cmd.dir.x, cmd.dir.z);
        if (len > 0.01) {
          actor.moveInput = { x: cmd.dir.x / len, z: cmd.dir.z / len };
          actor.facing = { ...actor.moveInput };
          actor.actionPoseTimerSec = 0;
          clearActorChannel(this.state, actor);
        } else {
          actor.moveInput = { x: 0, z: 0 };
        }
        return true;
      }

      case 'USE_ITEM':
        return useInventoryItem(this.ctx, actor, cmd.slotIndex, cmd.targetActorId);

      case 'DROP_ITEM':
        return dropInventorySlot(this.ctx, actor, cmd.slotIndex);

      case 'INTERACT':
        return this.handleInteract(actor, cmd.targetObjectId);
    }
  }

  private handleInteract(actor: ActorState, explicitObjectId?: string): boolean {
    if (actor.isCrazy || actor.controls.freezeSec > 0 || actor.controls.rootSec > 0) return false;
    const obj = explicitObjectId
      ? this.state.sceneObjects.find((o) => o.id === explicitObjectId)
      : this.state.sceneObjects
          .filter((o) => distance(actor.position, o.position) <= o.radius)
          .sort((a, b) => distance(actor.position, a.position) - distance(actor.position, b.position))[0];
    if (!obj || distance(actor.position, obj.position) > obj.radius + 0.5) return false;

    const role = getRoleOrThrow(actor.roleId);
    const faceObject = () => {
      const dx = obj.position.x - actor.position.x;
      const dz = obj.position.z - actor.position.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.05) actor.facing = { x: dx / d, z: dz / d };
    };

    if (obj.kind === 'elevator') {
      if (obj.state !== 'countdown_open' && obj.state !== 'fast_closing') return false;
      const boarded = obj.boardedIds ?? [];
      if (boarded.length >= (obj.capacity ?? 3)) return false;
      clearActorChannel(this.state, actor);
      actor.escaped = true;
      boarded.push(actor.id);
      obj.boardedIds = boarded;
      return true;
    }

    if (obj.kind === 'toilet_stall') {
      const canSeeThroughFake =
        obj.state === 'fake_broken' &&
        (role.canDetectFake || obj.fakeBrokenByActorId === actor.id);
      if (obj.state !== 'open' && !canSeeThroughFake) return false;
      clearActorChannel(this.state, actor);
      obj.state = 'occupied';
      obj.occupantId = actor.id;
      actor.activeChannel = { objectId: obj.id, kind: 'toilet' };
      actor.moveInput = { x: 0, z: 0 };
      actor.facing = { x: 0, z: 1 };
      actor.anim = 'toilet_squat';
      actor.actionPoseTimerSec = 0;
      return true;
    }

    if (obj.kind === 'workstation') {
      if (obj.state !== 'idle' && obj.occupantId !== actor.id) return false;
      clearActorChannel(this.state, actor);
      obj.state = 'working';
      obj.occupantId = actor.id;
      actor.activeChannel = { objectId: obj.id, kind: 'work' };
      actor.moveInput = { x: 0, z: 0 };
      // Seat cleanly IN FRONT of the desk so desk is behind and character is in front
      actor.position = resolveTileMovement(actor.position, {
        x: obj.position.x,
        z: obj.position.z + 0.38,
      });
      actor.facing = { x: 0, z: -1 };
      actor.anim = 'typing';
      actor.actionPoseTimerSec = 0;
      return true;
    }

    if (obj.kind === 'pro_desk') {
      if (obj.state !== 'available' && obj.occupantId !== actor.id) return false;
      clearActorChannel(this.state, actor);
      obj.state = 'occupied';
      obj.occupantId = actor.id;
      actor.activeChannel = { objectId: obj.id, kind: 'pro' };
      actor.moveInput = { x: 0, z: 0 };
      actor.position = resolveTileMovement(actor.position, {
        x: obj.position.x,
        z: obj.position.z + 0.38,
      });
      actor.facing = { x: 0, z: -1 };
      actor.anim = 'typing';
      actor.actionPoseTimerSec = 0;
      return true;
    }

    if (obj.kind === 'sofa') {
      if (obj.state !== 'idle' && obj.occupantId !== actor.id) return false;
      clearActorChannel(this.state, actor);
      obj.state = 'occupied';
      obj.occupantId = actor.id;
      actor.activeChannel = { objectId: obj.id, kind: 'nap' };
      actor.moveInput = { x: 0, z: 0 };
      actor.position = resolveTileMovement(actor.position, {
        x: obj.position.x,
        z: obj.position.z + 0.22,
      });
      actor.facing = { x: 1, z: 0 };
      actor.anim = 'sofa_nap';
      actor.actionPoseTimerSec = 0;
      return true;
    }

    if (obj.kind === 'coffee_machine') {
      if (obj.state !== 'ready') return false;
      faceObject();
      actor.anim = 'drink_sip';
      actor.actionPoseTimerSec = 1.0;
      applyHeatDelta(this.ctx, actor, -25);
      obj.state = 'cooldown';
      obj.stateTimerSec = 10;
      this.bus.emit({
        type: 'SCENE_STATE_CHANGED',
        objectId: obj.id,
        kind: obj.kind,
        state: obj.state
      });
      return true;
    }

    if (obj.kind === 'water_cooler') {
      if (obj.state !== 'ready') return false;
      faceObject();
      actor.anim = 'drink_sip';
      actor.actionPoseTimerSec = 1.0;
      applyHeatDelta(this.ctx, actor, -18);
      if (distance(this.state.boss.position, obj.position) <= 7.0) {
        this.state.boss.slipSec = Math.max(this.state.boss.slipSec, 1.5);
      }
      if (this.state.boss.aggroTargetId === actor.id) {
        this.state.boss.aggroTargetId = null;
      }
      obj.state = 'cooldown';
      obj.stateTimerSec = 12;
      this.bus.emit({
        type: 'SCENE_STATE_CHANGED',
        objectId: obj.id,
        kind: obj.kind,
        state: obj.state
      });
      return true;
    }

    if (obj.kind === 'printer') {
      if (obj.state !== 'ready') return false;
      faceObject();
      actor.anim = 'kick_printer';
      actor.actionPoseTimerSec = 0.9;
      actor.kpi = Math.min(100, actor.kpi + 12);
      applyHeatDelta(this.ctx, actor, -10);
      obj.state = 'cooldown';
      obj.stateTimerSec = 14;
      this.bus.emit({
        type: 'SCENE_STATE_CHANGED',
        objectId: obj.id,
        kind: obj.kind,
        state: obj.state
      });
      return true;
    }

    if (obj.kind === 'power_breaker') {
      if (obj.state !== 'ready') return false;
      faceObject();
      actor.anim = 'pull_lever';
      actor.actionPoseTimerSec = 0.9;
      this.state.sharedTokenPool = Math.min(
        this.state.maxSharedTokenPool,
        this.state.sharedTokenPool + 350
      );
      for (const target of this.state.sceneObjects) {
        if (target.kind === 'pro_desk' && target.state === 'cut_offline') {
          target.state = 'available';
          target.stateTimerSec = 0;
        }
      }
      obj.state = 'cooldown';
      obj.stateTimerSec = 20;
      this.state.blackoutTimerSec = 4.5;
      this.bus.emit({
        type: 'SCENE_STATE_CHANGED',
        objectId: obj.id,
        kind: obj.kind,
        state: obj.state
      });
      return true;
    }

    if (obj.kind === 'meeting_board') {
      if (obj.state !== 'ready') return false;
      faceObject();
      actor.anim = 'draw_pie';
      actor.actionPoseTimerSec = 1.25;
      for (const member of this.state.actors) {
        if (member.escaped || member.isCrazy) continue;
        if (distance(member.position, obj.position) <= 5.5) {
          member.kpi = Math.min(100, member.kpi + 10);
          applyHeatDelta(this.ctx, member, -15);
        }
      }
      obj.state = 'cooldown';
      obj.stateTimerSec = 16;
      this.bus.emit({
        type: 'SCENE_STATE_CHANGED',
        objectId: obj.id,
        kind: obj.kind,
        state: obj.state
      });
      return true;
    }

    if (obj.kind === 'boss_desk') {
      if (obj.state !== 'ready') return false;
      faceObject();
      actor.anim = 'typing';
      actor.actionPoseTimerSec = 1.1;
      actor.kpi = Math.min(100, actor.kpi + 18);
      if (actor.inventory.length < MAX_INVENTORY_SLOTS) {
        const bonusPool = ['pro_key', 'best_employee', 'smile_mask', 'token_std'];
        actor.inventory.push(bonusPool[Math.floor(this.rng() * bonusPool.length)] ?? 'token_std');
        syncActorVisualSlots(actor);
      }
      if (distance(this.state.boss.position, obj.position) <= 11.0) {
        this.state.boss.aggroTargetId = actor.id;
        this.state.boss.enragedTimerSec = Math.max(this.state.boss.enragedTimerSec, 6);
      }
      obj.state = 'cooldown';
      obj.stateTimerSec = 22;
      this.bus.emit({ type: 'SCENE_STATE_CHANGED', objectId: obj.id, kind: obj.kind, state: obj.state });
      return true;
    }

    if (obj.kind === 'conference_table') {
      if (obj.state !== 'ready') return false;
      faceObject();
      actor.anim = 'draw_pie';
      actor.actionPoseTimerSec = 1.35;
      actor.kpi = Math.min(100, actor.kpi + 14);
      applyHeatDelta(this.ctx, actor, -12);
      for (const other of this.state.actors) {
        if (other.id === actor.id || other.escaped || other.isCrazy) continue;
        if (distance(other.position, obj.position) <= 6.0) {
          other.controls.rootSec = Math.max(other.controls.rootSec, 1.5);
          clearActorChannel(this.state, other);
        }
      }
      obj.state = 'cooldown';
      obj.stateTimerSec = 18;
      this.bus.emit({ type: 'SCENE_STATE_CHANGED', objectId: obj.id, kind: obj.kind, state: obj.state });
      return true;
    }

    if (obj.kind === 'fridge') {
      if (obj.state !== 'ready') return false;
      faceObject();
      actor.anim = 'drink_sip';
      actor.actionPoseTimerSec = 1.0;
      applyHeatDelta(this.ctx, actor, -22);
      if (actor.inventory.length < MAX_INVENTORY_SLOTS) {
        actor.inventory.push(this.rng() < 0.55 ? 'milk_tea' : 'token_std');
        syncActorVisualSlots(actor);
      }
      obj.state = 'cooldown';
      obj.stateTimerSec = 16;
      this.bus.emit({ type: 'SCENE_STATE_CHANGED', objectId: obj.id, kind: obj.kind, state: obj.state });
      return true;
    }

    if (obj.kind === 'microwave') {
      if (obj.state !== 'ready') return false;
      faceObject();
      actor.anim = 'interact';
      actor.actionPoseTimerSec = 0.9;
      applyHeatDelta(this.ctx, actor, -15);
      for (const other of this.state.actors) {
        if (other.id === actor.id || other.escaped) continue;
        if (distance(other.position, obj.position) <= 5.5) {
          applyHeatDelta(this.ctx, other, 14, actor.id);
        }
      }
      if (this.state.boss.aggroTargetId === actor.id) {
        this.state.boss.aggroTargetId = null;
      }
      obj.state = 'cooldown';
      obj.stateTimerSec = 18;
      this.bus.emit({ type: 'SCENE_STATE_CHANGED', objectId: obj.id, kind: obj.kind, state: obj.state });
      return true;
    }

    if (obj.kind === 'trash_bin') {
      if (obj.state !== 'ready') return false;
      faceObject();
      actor.anim = 'rummage';
      actor.actionPoseTimerSec = 0.95;
      if (actor.inventory.length < MAX_INVENTORY_SLOTS) {
        const lootPool = ['token_std', 'smile_mask', 'wet_floor_sign', 'pot_v18'];
        actor.inventory.push(lootPool[Math.floor(this.rng() * lootPool.length)] ?? 'token_std');
        syncActorVisualSlots(actor);
      } else {
        actor.kpi = Math.min(100, actor.kpi + 8);
      }
      obj.state = 'cooldown';
      obj.stateTimerSec = 16;
      this.bus.emit({ type: 'SCENE_STATE_CHANGED', objectId: obj.id, kind: obj.kind, state: obj.state });
      return true;
    }

    if (obj.kind === 'fire_extinguisher') {
      if (obj.state !== 'ready') return false;
      faceObject();
      actor.anim = 'spray_foam';
      actor.actionPoseTimerSec = 1.1;
      for (const member of this.state.actors) {
        if (member.escaped) continue;
        if (distance(member.position, obj.position) <= 4.5) {
          applyHeatDelta(this.ctx, member, -25);
        }
      }
      if (distance(this.state.boss.position, obj.position) <= 6.5) {
        this.state.boss.slipSec = Math.max(this.state.boss.slipSec, 2.2);
        this.state.boss.aggroTargetId = null;
      }
      obj.state = 'cooldown';
      obj.stateTimerSec = 20;
      this.bus.emit({ type: 'SCENE_STATE_CHANGED', objectId: obj.id, kind: obj.kind, state: obj.state });
      return true;
    }

    return false;
  }

  step(dt: number): void {
    if (this.state.ended || dt <= 0) return;

    if (this.state.hitStopSec > 0) {
      this.state.hitStopSec = Math.max(0, this.state.hitStopSec - dt);
      return;
    }

    this.state.elapsedSec += dt;
    this.state.timeRemainingSec = Math.max(0, this.state.matchDurationSec - this.state.elapsedSec);
    if (this.state.blackoutTimerSec > 0) {
      this.state.blackoutTimerSec = Math.max(0, this.state.blackoutTimerSec - dt);
    }

    const ratio = this.state.elapsedSec / this.state.matchDurationSec;
    this.state.phase = ratio >= 2 / 3 ? 3 : ratio >= 1 / 3 ? 2 : 1;

    const rateMult = this.state.activeModifiers.includes('rate_limit_429') ? 0.5 : 1.0;
    this.state.sharedTokenPool = Math.min(
      this.state.maxSharedTokenPool,
      this.state.sharedTokenPool + 22 * rateMult * dt
    );

    const silenceMod = this.state.activeModifiers
      .map((id) => getModifierOrThrow(id))
      .find((m) => m.periodicSilenceIntervalSec);
    if (silenceMod) {
      if (this.state.silenceTimerSec > 0) {
        this.state.silenceTimerSec = Math.max(0, this.state.silenceTimerSec - dt);
      } else {
        this.state.nextSilenceInSec -= dt;
        if (this.state.nextSilenceInSec <= 0) {
          this.state.silenceTimerSec = silenceMod.periodicSilenceDurationSec ?? 20;
          this.state.nextSilenceInSec = silenceMod.periodicSilenceIntervalSec ?? 45;
        }
      }
    }

    const elevator = this.state.sceneObjects.find((o) => o.kind === 'elevator');
    if (elevator && elevator.state === 'closed' && this.state.timeRemainingSec <= 20) {
      elevator.state = 'countdown_open';
      elevator.openTimeRemainingSec = this.state.timeRemainingSec;
      this.bus.emit({
        type: 'ELEVATOR_OPEN',
        secondsLeft: elevator.openTimeRemainingSec,
        capacity: elevator.capacity ?? 3
      });
    }

    if (elevator && (elevator.state === 'countdown_open' || elevator.state === 'fast_closing')) {
      elevator.openTimeRemainingSec = Math.max(0, (elevator.openTimeRemainingSec ?? 0) - dt);
      if (elevator.openTimeRemainingSec <= 0) {
        const pinched = this.state.actors.some(
          (a) =>
            !a.escaped &&
            distance(a.position, elevator.position) > elevator.radius &&
            distance(a.position, elevator.position) <= elevator.radius + 1.8
        );
        if (pinched) {
          this.bus.emit({ type: 'HIT_STOP', durationSec: 0.15, reason: 'elevator_pinch' });
        }
        elevator.state = 'departed';
        this.finishMatch();
        return;
      }
    }

    this.itemSpawnTimerSec -= dt;
    if (this.itemSpawnTimerSec <= 0) {
      this.spawnRandomPickup();
      this.itemSpawnTimerSec = 7.5 / rateMult;
    }

    this.aiThinkTimerSec -= dt;
    if (this.aiThinkTimerSec <= 0) {
      this.aiThinkTimerSec = 0.25;
      for (const actor of this.state.actors) {
        if (actor.isPlayer) continue;
        const cmds = decideAiColleagueCommands(this.state, actor, this.rng);
        for (const cmd of cmds) {
          this.dispatch(cmd);
        }
      }
    }

    this.stepSceneObjects(dt);
    this.stepActors(dt);
    this.stepPickupsAndZones(dt);
    stepBoss(this.ctx, dt);

    if (this.state.timeRemainingSec <= 0) {
      this.finishMatch();
    }
  }

  private stepSceneObjects(dt: number): void {
    for (const obj of this.state.sceneObjects) {
      if (obj.stateTimerSec > 0) {
        obj.stateTimerSec = Math.max(0, obj.stateTimerSec - dt);
        if (obj.stateTimerSec === 0) {
          if (obj.kind === 'toilet_stall' && (obj.state === 'locked' || obj.state === 'fake_broken')) {
            obj.state = obj.occupantId ? 'occupied' : 'open';
            obj.fakeBrokenByActorId = null;
          } else if (
            (obj.kind === 'coffee_machine' ||
              obj.kind === 'water_cooler' ||
              obj.kind === 'printer' ||
              obj.kind === 'power_breaker' ||
              obj.kind === 'meeting_board' ||
              obj.kind === 'boss_desk' ||
              obj.kind === 'conference_table' ||
              obj.kind === 'fridge' ||
              obj.kind === 'microwave' ||
              obj.kind === 'trash_bin' ||
              obj.kind === 'fire_extinguisher') &&
            obj.state === 'cooldown'
          ) {
            obj.state = 'ready';
          } else if (obj.kind === 'pro_desk' && obj.state === 'cut_offline') {
            obj.state = 'available';
          }
          this.bus.emit({
            type: 'SCENE_STATE_CHANGED',
            objectId: obj.id,
            kind: obj.kind,
            state: obj.state
          });
        }
      }
    }
  }

  private stepActors(dt: number): void {
    const passiveHeatMod = this.state.activeModifiers.includes('ac_broken') ? 1.4 : 1.0;
    const phaseHeatMult = this.state.phase === 3 ? 2.0 : 1.0;

    for (const actor of this.state.actors) {
      if (actor.escaped) continue;

      for (const key of Object.keys(actor.cooldowns)) {
        const next = Math.max(0, (actor.cooldowns[key] ?? 0) - dt);
        if (next === 0) delete actor.cooldowns[key];
        else actor.cooldowns[key] = next;
      }
      if (actor.actionPoseTimerSec > 0) actor.actionPoseTimerSec = Math.max(0, actor.actionPoseTimerSec - dt);
      if (actor.ancTimerSec > 0) actor.ancTimerSec = Math.max(0, actor.ancTimerSec - dt);
      if (actor.proUnlimitedTimerSec > 0) actor.proUnlimitedTimerSec = Math.max(0, actor.proUnlimitedTimerSec - dt);
      if (actor.autoReplyTimerSec > 0) actor.autoReplyTimerSec = Math.max(0, actor.autoReplyTimerSec - dt);
      if (actor.usedPirateRecentlySec > 0) actor.usedPirateRecentlySec = Math.max(0, actor.usedPirateRecentlySec - dt);
      if (actor.controls.rootSec > 0) actor.controls.rootSec = Math.max(0, actor.controls.rootSec - dt);
      if (actor.controls.freezeSec > 0) actor.controls.freezeSec = Math.max(0, actor.controls.freezeSec - dt);
      if (actor.controls.slowSec > 0) {
        actor.controls.slowSec = Math.max(0, actor.controls.slowSec - dt);
        if (actor.controls.slowSec === 0) actor.controls.slowMult = 1;
      }

      for (let i = actor.heatOverTime.length - 1; i >= 0; i--) {
        const hot = actor.heatOverTime[i]!;
        const slice = Math.min(dt, hot.remainingSec);
        applyHeatDelta(this.ctx, actor, hot.heatPerSec * slice);
        hot.remainingSec -= dt;
        if (hot.remainingSec <= 0) actor.heatOverTime.splice(i, 1);
      }

      const role = getRoleOrThrow(actor.roleId);

      if (role.auraHeatPerSecToOthers > 0 && !actor.isCrazy) {
        for (const other of this.state.actors) {
          if (other.id === actor.id || other.escaped || other.ancTimerSec > 0) continue;
          if (distance(actor.position, other.position) <= role.auraRadius) {
            applyHeatDelta(this.ctx, other, role.auraHeatPerSecToOthers * dt, actor.id);
          }
        }
      }

      if (actor.activeChannel) {
        if (actor.activeChannel.kind === 'work') {
          actor.kpi = Math.min(100, actor.kpi + 4.5 * role.handWorkKpiMult * dt);
          const autoReplyFactor = actor.autoReplyTimerSec > 0 ? 0.4 : 1.0;
          applyHeatDelta(this.ctx, actor, 5.2 * passiveHeatMod * phaseHeatMult * autoReplyFactor * dt);
          actor.anim = 'typing';
        } else if (actor.activeChannel.kind === 'toilet') {
          actor.awayFromSlackingSec = 0;
          actor.stats.toiletSec += dt;
          applyHeatDelta(this.ctx, actor, -12 * role.toiletHealMult * dt);
          actor.anim = 'toilet_squat';
        } else if (actor.activeChannel.kind === 'pro') {
          actor.kpi = Math.min(100, actor.kpi + 8.0 * dt);
          applyHeatDelta(this.ctx, actor, -14 * dt);
          actor.anim = 'typing';
        } else if (actor.activeChannel.kind === 'nap') {
          actor.awayFromSlackingSec = 0;
          applyHeatDelta(this.ctx, actor, -10 * dt);
          actor.anim = 'sofa_nap';
        }
      } else {
        actor.awayFromSlackingSec += dt;
        const slackingPenalty =
          actor.awayFromSlackingSec > 20 ? role.awayFromSlackingHeatMult : 1.0;
        const autoReplyFactor = actor.autoReplyTimerSec > 0 ? 0.35 : 1.0;
        applyHeatDelta(
          this.ctx,
          actor,
          2.0 * passiveHeatMod * phaseHeatMult * slackingPenalty * autoReplyFactor * dt
        );
      }

      if (actor.controls.slipSec > 0) {
        actor.controls.slipSec = Math.max(0, actor.controls.slipSec - dt);
        actor.position = resolveTileMovement(actor.position, {
          x: actor.position.x + actor.controls.slipDir.x * 5.2 * dt,
          z: actor.position.z + actor.controls.slipDir.z * 5.2 * dt
        });
        actor.anim = 'slip_fall';
      } else if (actor.isCrazy) {
        const angle = this.state.elapsedSec * 3.1 + actor.id.charCodeAt(0);
        const speed = 3.6;
        actor.position = resolveTileMovement(actor.position, {
          x: actor.position.x + Math.cos(angle) * speed * dt,
          z: actor.position.z + Math.sin(angle) * speed * dt
        });
        actor.anim = 'crazy_run';
      } else if (actor.controls.freezeSec <= 0 && actor.controls.rootSec <= 0) {
        const moving = Math.hypot(actor.moveInput.x, actor.moveInput.z) > 0.01;
        if (moving) {
          const baseSpeed = 4.2 * role.moveSpeedMult * actor.controls.slowMult;
          actor.position = resolveTileMovement(actor.position, {
            x: actor.position.x + actor.moveInput.x * baseSpeed * dt,
            z: actor.position.z + actor.moveInput.z * baseSpeed * dt
          });
          actor.anim = actor.heat >= 75 ? 'walk_panic' : 'walk';
          if (this.state.silenceTimerSec > 0) {
            this.state.boss.aggroTargetId = actor.id;
          }
        } else if (!actor.activeChannel && actor.actionPoseTimerSec <= 0) {
          actor.anim = 'idle';
        }
      }

      syncActorVisualSlots(actor);
    }
  }

  private stepPickupsAndZones(dt: number): void {
    for (let i = this.state.pickups.length - 1; i >= 0; i--) {
      const p = this.state.pickups[i]!;
      if (p.pickupLockSec > 0) {
        p.pickupLockSec = Math.max(0, p.pickupLockSec - dt);
        continue;
      }
      for (const actor of this.state.actors) {
        if (actor.escaped || actor.isCrazy || actor.inventory.length >= MAX_INVENTORY_SLOTS) continue;
        if (distance(actor.position, p.position) <= 1.15) {
          actor.inventory.push(p.itemId);
          syncActorVisualSlots(actor);
          this.state.pickups.splice(i, 1);
          break;
        }
      }
    }

    for (let i = this.state.zones.length - 1; i >= 0; i--) {
      const zone = this.state.zones[i]!;
      zone.remainingSec -= dt;
      if (zone.ownerGraceSec > 0) {
        zone.ownerGraceSec = Math.max(0, zone.ownerGraceSec - dt);
      }
      if (zone.remainingSec <= 0) {
        this.state.zones.splice(i, 1);
        continue;
      }

      if (zone.kind === 'wet_floor') {
        const victim = this.state.actors.find(
          (a) =>
            !a.escaped &&
            a.controls.slipSec <= 0 &&
            !(zone.ownerGraceSec > 0 && a.id === zone.ownerId) &&
            distance(a.position, zone.position) <= zone.radius
        );
        if (victim) {
          triggerWetFloorSlide(this.ctx, victim, victim.facing, zone.dropItems);
          this.state.zones.splice(i, 1);
        }
      } else if (zone.kind === 'trap_coffee') {
        const victim = this.state.actors.find(
          (a) =>
            !a.escaped &&
            a.id !== zone.ownerId &&
            !getRoleOrThrow(a.roleId).canDetectFake &&
            distance(a.position, zone.position) <= zone.radius
        );
        if (victim) {
          applyHeatDelta(this.ctx, victim, zone.heatDelta, zone.ownerId);
          this.state.zones.splice(i, 1);
        }
      } else if (zone.kind === 'group_buy') {
        const inside = this.state.actors.filter(
          (a) => !a.escaped && !a.isCrazy && distance(a.position, zone.position) <= zone.radius
        );
        if (inside.length >= zone.requiredPlayers) {
          zone.channelProgressSec += dt;
          if (zone.channelProgressSec >= zone.channelSec) {
            for (const member of inside) {
              applyHeatDelta(this.ctx, member, zone.heatDelta);
            }
            this.state.zones.splice(i, 1);
          }
        } else {
          zone.channelProgressSec = Math.max(0, zone.channelProgressSec - dt * 0.5);
        }
      }
    }
  }

  private finishMatch(): void {
    if (this.state.ended) return;
    this.state.ended = true;

    const actors = this.state.actors;
    const bySabotage = [...actors].sort((a, b) => b.stats.sabotagesLanded - a.stats.sabotagesLanded)[0]!;
    const byFirstCrazy =
      [...actors]
        .filter((a) => a.stats.firstCrazyAtSec !== null)
        .sort((a, b) => (a.stats.firstCrazyAtSec ?? 999) - (b.stats.firstCrazyAtSec ?? 999))[0] ??
      [...actors].sort((a, b) => b.heat - a.heat)[0]!;
    const byToilet = [...actors].sort((a, b) => b.stats.toiletSec - a.stats.toiletSec)[0]!;
    const byTokens = [...actors].sort(
      (a, b) => b.stats.sharedTokensConsumed - a.stats.sharedTokensConsumed
    )[0]!;

    const awards: AwardResult[] = [
      {
        awardId: 'best_scapegoat',
        title: '今日最佳甩锅王',
        winnerId: bySabotage.id,
        winnerName: bySabotage.name,
        statLabel: `背刺命中 ${bySabotage.stats.sabotagesLanded} 次`
      },
      {
        awardId: 'first_crazy',
        title: '年度最先破防奖',
        winnerId: byFirstCrazy.id,
        winnerName: byFirstCrazy.name,
        statLabel:
          byFirstCrazy.stats.firstCrazyAtSec !== null
            ? `${Math.round(byFirstCrazy.stats.firstCrazyAtSec)}s 破防掀桌`
            : `终局最高红温 ${Math.round(byFirstCrazy.heat)}`
      },
      {
        awardId: 'toilet_god',
        title: '带薪摸鱼之神',
        winnerId: byToilet.id,
        winnerName: byToilet.name,
        statLabel: `霸占厕所 ${byToilet.stats.toiletSec.toFixed(1)} 秒`
      },
      {
        awardId: 'token_blackhole',
        title: '算力黑洞',
        winnerId: byTokens.id,
        winnerName: byTokens.name,
        statLabel: `独吞共享池 ${byTokens.stats.sharedTokensConsumed} Token`
      }
    ];

    this.state.awards = awards;
    this.bus.emit({
      type: 'MATCH_END',
      escapedIds: actors.filter((a) => a.escaped).map((a) => a.id),
      awards
    });
  }
}
