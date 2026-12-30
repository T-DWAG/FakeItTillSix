import {
  getHallucinationOrThrow,
  getItemOrThrow,
  getRoleOrThrow
} from '../data/registry.ts';
import type { EventBus } from './eventBus.ts';
import { clampToOffice, distance } from './mapLayout.ts';
import type { ActorState, MatchState, SceneObjectState, VisibleSocketSlot } from './stateTypes.ts';
import type { AtomicEffect, HallucinationKind, ItemDefinition, Vec2 } from './types.ts';

export interface EffectContext {
  state: MatchState;
  bus: EventBus;
  rng: () => number;
  nextEntityId: (prefix: string) => string;
}

export const MAX_INVENTORY_SLOTS = 3;
const HIT_STOP_SEC = 0.15;

export function syncActorVisualSlots(actor: ActorState): void {
  actor.slots.slot_face =
    actor.ancTimerSec > 0 ? 'anc_headset' : actor.masks > 0 ? 'smile_mask' : null;
  actor.slots.slot_back = actor.reflectCharges > 0 ? 'anti_pot' : null;
  actor.slots.slot_waist =
    actor.autoReplyTimerSec > 0
      ? 'auto_reply_bot'
      : actor.altAccounts > 0
        ? 'alt_account'
        : null;
  actor.slots.slot_hand =
    actor.bossPassCharges > 0
      ? 'best_employee'
      : actor.proUnlimitedTimerSec > 0
        ? 'pro_key'
        : (actor.inventory[0] ?? null);
}

export function clearActorChannel(state: MatchState, actor: ActorState): void {
  if (!actor.activeChannel) return;
  const obj = state.sceneObjects.find((o) => o.id === actor.activeChannel?.objectId);
  if (obj && obj.occupantId === actor.id) {
    obj.occupantId = null;
    if (obj.kind === 'workstation' && obj.state === 'working') {
      obj.state = 'idle';
    } else if (obj.kind === 'toilet_stall' && obj.state === 'occupied') {
      obj.state = 'open';
    } else if (obj.kind === 'pro_desk' && obj.state === 'occupied') {
      obj.state = 'available';
    } else if (obj.kind === 'sofa' && obj.state === 'occupied') {
      obj.state = 'idle';
    }
  }
  actor.activeChannel = null;
}

export function applyHeatDelta(
  ctx: EffectContext,
  actor: ActorState,
  delta: number,
  sourceActorId?: string
): void {
  if (actor.escaped) return;
  if (delta > 0 && actor.isCrazy) return;

  actor.heat = Math.max(0, Math.min(100, actor.heat + delta));
  if (actor.heat >= 100 && !actor.isCrazy) {
    if (actor.masks > 0) {
      actor.masks -= 1;
      actor.heat = 55;
      actor.anim = 'mask_shatter';
      syncActorVisualSlots(actor);
      ctx.state.hitStopSec = Math.max(ctx.state.hitStopSec, HIT_STOP_SEC);
      ctx.bus.emit({ type: 'MASK_BROKEN', actorId: actor.id, remainingMasks: actor.masks });
      ctx.bus.emit({ type: 'HIT_STOP', durationSec: HIT_STOP_SEC, reason: 'mask_broken' });
    } else {
      actor.heat = 100;
      actor.isCrazy = true;
      actor.anim = 'crazy_run';
      actor.stats.crazyCount += 1;
      if (actor.stats.firstCrazyAtSec === null) {
        actor.stats.firstCrazyAtSec = ctx.state.elapsedSec;
      }
      clearActorChannel(ctx.state, actor);
      ctx.state.boss.aggroTargetId = actor.id;
      ctx.state.boss.enragedTimerSec = Math.max(ctx.state.boss.enragedTimerSec, 10);
      ctx.bus.emit({ type: 'CRAZY_TRIGGERED', actorId: actor.id });
    }
    if (sourceActorId && sourceActorId !== actor.id) {
      const attacker = ctx.state.actors.find((a) => a.id === sourceActorId);
      if (attacker) attacker.stats.sabotagesLanded += 1;
    }
  }
}

export function scatterActorItems(ctx: EffectContext, actor: ActorState, maxCount = 2): string[] {
  const dropped: string[] = [];
  while (actor.inventory.length > 0 && dropped.length < maxCount) {
    const itemId = actor.inventory.pop()!;
    dropped.push(itemId);
    const angle = ctx.rng() * Math.PI * 2;
    const dist = 1.2 + ctx.rng() * 1.4;
    const pos = clampToOffice({
      x: actor.position.x + Math.cos(angle) * dist,
      z: actor.position.z + Math.sin(angle) * dist
    });
    ctx.state.pickups.push({
      id: ctx.nextEntityId('drop'),
      itemId,
      position: pos,
      pickupLockSec: 0.9
    });
  }
  if (dropped.length > 0) {
    syncActorVisualSlots(actor);
    ctx.bus.emit({
      type: 'ITEMS_DROPPED',
      actorId: actor.id,
      itemIds: dropped,
      position: { ...actor.position }
    });
  }
  return dropped;
}

export function dropInventorySlot(ctx: EffectContext, actor: ActorState, slotIndex: number): boolean {
  if (slotIndex < 0 || slotIndex >= actor.inventory.length) return false;
  const [itemId] = actor.inventory.splice(slotIndex, 1);
  if (!itemId) return false;
  const pos = clampToOffice({
    x: actor.position.x + actor.facing.x * 1.1,
    z: actor.position.z + actor.facing.z * 1.1
  });
  ctx.state.pickups.push({
    id: ctx.nextEntityId('drop'),
    itemId,
    position: pos,
    pickupLockSec: 0.75
  });
  syncActorVisualSlots(actor);
  ctx.bus.emit({
    type: 'ITEMS_DROPPED',
    actorId: actor.id,
    itemIds: [itemId],
    position: pos
  });
  return true;
}

export function triggerHallucination(
  ctx: EffectContext,
  actor: ActorState,
  forcedKind?: HallucinationKind
): void {
  const kinds: HallucinationKind[] = ['boss_insult', 'six_fingers', 'freeze_loop'];
  const kind = forcedKind ?? kinds[Math.floor(ctx.rng() * kinds.length)] ?? 'boss_insult';
  const def = getHallucinationOrThrow(kind);

  if (kind === 'boss_insult') {
    ctx.state.boss.aggroTargetId = actor.id;
    ctx.state.boss.speedMult = def.bossSpeedMult ?? 1.5;
    ctx.state.boss.enragedTimerSec = 14;
  } else if (kind === 'six_fingers') {
    actor.kpi = Math.max(0, actor.kpi - (def.kpiPenalty ?? 15));
  } else if (kind === 'freeze_loop') {
    actor.controls.freezeSec = Math.max(actor.controls.freezeSec, def.freezeSec ?? 2.5);
  }

  ctx.bus.emit({ type: 'HALLUCINATION', actorId: actor.id, kind });
}

function findNearestOtherActor(state: MatchState, actor: ActorState, maxRange: number): ActorState | undefined {
  let best: ActorState | undefined;
  let bestDist = maxRange;
  for (const other of state.actors) {
    if (other.id === actor.id || other.escaped) continue;
    const d = distance(actor.position, other.position);
    if (d <= bestDist) {
      bestDist = d;
      best = other;
    }
  }
  return best;
}

function findTargetSceneObject(
  state: MatchState,
  actor: ActorState,
  kind: SceneObjectState['kind']
): SceneObjectState | undefined {
  let best: SceneObjectState | undefined;
  let bestDist = Infinity;
  for (const obj of state.sceneObjects) {
    if (obj.kind !== kind) continue;
    const d = distance(actor.position, obj.position);
    if (d < bestDist) {
      bestDist = d;
      best = obj;
    }
  }
  return best;
}

function checkSharedPoolGate(ctx: EffectContext, actor: ActorState, item: ItemDefinition): boolean {
  const poolEffect = item.effects.find(
    (e): e is Extract<AtomicEffect, { type: 'drain_token' }> =>
      e.type === 'drain_token' && e.source === 'shared_pool'
  );
  if (!poolEffect) return true;

  const role = getRoleOrThrow(actor.roleId);
  if (actor.proUnlimitedTimerSec > 0 || role.immuneTo429) {
    return true;
  }
  if (ctx.state.sharedTokenPool >= poolEffect.amount) {
    return true;
  }
  if (actor.altAccounts > 0) {
    actor.altAccounts -= 1;
    syncActorVisualSlots(actor);
    return true;
  }

  if (role.freezeOn429Sec > 0) {
    actor.controls.freezeSec = Math.max(actor.controls.freezeSec, role.freezeOn429Sec);
  }
  applyHeatDelta(ctx, actor, 10);
  ctx.bus.emit({ type: 'ERROR_429', actorId: actor.id });
  return false;
}

function executeAtomicEffect(
  ctx: EffectContext,
  actor: ActorState,
  target: ActorState | undefined,
  item: ItemDefinition,
  eff: AtomicEffect
): void {
  const actorRole = getRoleOrThrow(actor.roleId);

  switch (eff.type) {
    case 'modify_heat': {
      const scaledDelta =
        eff.delta < 0 && item.category === 'heal'
          ? Math.round(eff.delta * actorRole.tokenHealMult)
          : eff.delta;

      if (eff.scope === 'self') {
        if (eff.durationSec && eff.durationSec > 0) {
          actor.heatOverTime.push({
            remainingSec: eff.durationSec,
            heatPerSec: scaledDelta / eff.durationSec
          });
        } else {
          applyHeatDelta(ctx, actor, scaledDelta);
        }
      } else if (eff.scope === 'target' && target) {
        if (eff.durationSec && eff.durationSec > 0) {
          target.heatOverTime.push({
            remainingSec: eff.durationSec,
            heatPerSec: eff.delta / eff.durationSec
          });
        } else {
          applyHeatDelta(ctx, target, eff.delta, actor.id);
        }
      } else if (eff.scope === 'aoe_others') {
        for (const other of ctx.state.actors) {
          if (other.id === actor.id || other.escaped) continue;
          if (distance(actor.position, other.position) <= 4.5) {
            if (other.ancTimerSec > 0 && item.id === 'at_all_horn') continue;
            applyHeatDelta(ctx, other, eff.delta, actor.id);
          }
        }
      }
      break;
    }

    case 'modify_kpi': {
      const recipient = eff.scope === 'target' ? target : actor;
      if (recipient) {
        recipient.kpi = Math.max(0, Math.min(100, recipient.kpi + eff.delta));
      }
      break;
    }

    case 'drain_token': {
      if (eff.source === 'shared_pool') {
        if (actor.proUnlimitedTimerSec <= 0 && !actorRole.immuneTo429) {
          const consumed = Math.min(ctx.state.sharedTokenPool, eff.amount);
          ctx.state.sharedTokenPool -= consumed;
          actor.stats.sharedTokensConsumed += consumed;
        }
      } else if (eff.source === 'target_actor' && target) {
        if (eff.drainAll) {
          target.personalTokens = 0;
          target.inventory = target.inventory.filter(
            (id) => id !== 'token_std' && id !== 'token_pirate'
          );
          syncActorVisualSlots(target);
        } else {
          target.personalTokens = Math.max(0, target.personalTokens - eff.amount);
        }
      }
      break;
    }

    case 'grant_shield': {
      const charges = eff.charges ?? 1;
      const maxStacks = eff.maxStacks ?? 2;
      if (eff.shieldKind === 'mask') {
        actor.masks = Math.min(maxStacks, actor.masks + charges);
      } else if (eff.shieldKind === 'alt_account') {
        actor.altAccounts = Math.min(maxStacks, actor.altAccounts + charges);
      } else if (eff.shieldKind === 'reflect_sabotage') {
        actor.reflectCharges = Math.min(maxStacks, actor.reflectCharges + charges);
      } else if (eff.shieldKind === 'boss_pass') {
        actor.bossPassCharges = Math.min(maxStacks, actor.bossPassCharges + charges);
      } else if (eff.shieldKind === 'anc_noise_cancel') {
        actor.ancTimerSec = Math.max(actor.ancTimerSec, eff.durationSec ?? 15);
      } else if (eff.shieldKind === 'pro_unlimited') {
        actor.proUnlimitedTimerSec = Math.max(actor.proUnlimitedTimerSec, eff.durationSec ?? 30);
      } else if (eff.shieldKind === 'auto_reply') {
        actor.autoReplyTimerSec = Math.max(actor.autoReplyTimerSec, eff.durationSec ?? 10);
      }
      syncActorVisualSlots(actor);
      break;
    }

    case 'roll_hallucination': {
      if (item.id === 'token_pirate') {
        actor.usedPirateRecentlySec = 25;
      }
      if (ctx.rng() < eff.chance) {
        triggerHallucination(ctx, actor, eff.forcedKind);
      }
      break;
    }

    case 'apply_control': {
      const recipient = eff.scope === 'target' ? target : actor;
      if (!recipient) break;
      if (eff.controlKind === 'meeting_root') {
        recipient.controls.rootSec = Math.max(recipient.controls.rootSec, eff.durationSec);
        clearActorChannel(ctx.state, recipient);
      } else if (eff.controlKind === 'freeze') {
        recipient.controls.freezeSec = Math.max(recipient.controls.freezeSec, eff.durationSec);
      } else if (eff.controlKind === 'slow') {
        recipient.controls.slowSec = Math.max(recipient.controls.slowSec, eff.durationSec);
        recipient.controls.slowMult = eff.speedMultiplier ?? 0.75;
      } else if (eff.controlKind === 'slip_slide') {
        recipient.controls.slipSec = Math.max(recipient.controls.slipSec, eff.durationSec);
        recipient.controls.slipDir = { ...recipient.facing };
        recipient.anim = 'slip_fall';
        if (eff.dropItems) scatterActorItems(ctx, recipient, 2);
      }
      break;
    }

    case 'interrupt_channel': {
      if (eff.scope === 'target' && target) {
        clearActorChannel(ctx.state, target);
        if (item.id === 'cable_cutter') {
          scatterActorItems(ctx, target, 1);
        }
      } else if (eff.scope === 'aoe_others') {
        const radius = eff.radius ?? 4.5;
        for (const other of ctx.state.actors) {
          if (other.id === actor.id || other.escaped) continue;
          if (other.ancTimerSec > 0 && item.id === 'at_all_horn') continue;
          if (distance(actor.position, other.position) <= radius) {
            clearActorChannel(ctx.state, other);
          }
        }
      }
      break;
    }

    case 'set_scene_state': {
      const obj = findTargetSceneObject(ctx.state, actor, eff.objectKind);
      if (!obj) break;

      if (eff.objectKind === 'elevator' && eff.nextState === 'fast_closing') {
        if (obj.state === 'countdown_open' || obj.state === 'fast_closing') {
          obj.state = 'fast_closing';
          obj.openTimeRemainingSec = Math.max(
            0.2,
            (obj.openTimeRemainingSec ?? 5) + (eff.deltaSec ?? -3)
          );
          ctx.bus.emit({
            type: 'SCENE_STATE_CHANGED',
            objectId: obj.id,
            kind: obj.kind,
            state: obj.state
          });
        }
        break;
      }

      obj.state = eff.nextState;
      obj.stateTimerSec = eff.durationSec ?? 6;
      if (eff.nextState === 'fake_broken') {
        obj.fakeBrokenByActorId = actor.id;
      }
      if (eff.nextState === 'cut_offline' && obj.occupantId) {
        const occ = ctx.state.actors.find((a) => a.id === obj.occupantId);
        if (occ) clearActorChannel(ctx.state, occ);
      }
      ctx.bus.emit({
        type: 'SCENE_STATE_CHANGED',
        objectId: obj.id,
        kind: obj.kind,
        state: obj.state
      });
      break;
    }

    case 'control_boss_aggro': {
      const subject = eff.scope === 'target' ? target : actor;
      if (eff.mode === 'clear') {
        ctx.state.boss.aggroTargetId = null;
        ctx.state.boss.enragedTimerSec = 0;
        ctx.state.boss.speedMult = 1.0;
      } else if (eff.mode === 'attract' && subject) {
        if (!eff.requiresPirateHistory || subject.usedPirateRecentlySec > 0) {
          ctx.state.boss.aggroTargetId = subject.id;
          ctx.state.boss.enragedTimerSec = 12;
          ctx.state.boss.speedMult = 1.45;
        }
      } else if (eff.mode === 'redirect') {
        if (ctx.state.boss.aggroTargetId === actor.id) {
          const fallback = findNearestOtherActor(ctx.state, actor, 20);
          ctx.state.boss.aggroTargetId = fallback ? fallback.id : null;
        }
      }
      break;
    }

    case 'calm_crazy': {
      if (target && target.isCrazy) {
        target.isCrazy = false;
        target.heat = eff.heatResetTo;
        target.anim = 'idle';
        if (ctx.state.boss.aggroTargetId === target.id) {
          ctx.state.boss.aggroTargetId = null;
        }
        ctx.bus.emit({ type: 'CRAZY_CALMED', actorId: target.id, saviorId: actor.id });
      }
      break;
    }

    case 'spawn_world_zone': {
      const dropPos = clampToOffice({
        x: actor.position.x + actor.facing.x * 0.8,
        z: actor.position.z + actor.facing.z * 0.8
      });
      ctx.state.zones.push({
        id: ctx.nextEntityId('zone'),
        kind: eff.zoneKind,
        ownerId: actor.id,
        ownerGraceSec: eff.zoneKind === 'wet_floor' ? 1.2 : 0,
        position: dropPos,
        radius: eff.radius,
        remainingSec: eff.durationSec,
        channelProgressSec: 0,
        requiredPlayers: eff.requiredPlayers ?? 1,
        channelSec: eff.channelSec ?? 0,
        heatDelta: eff.heatDelta ?? 0,
        dropItems: Boolean(eff.dropItems)
      });
      break;
    }
  }
}

export function useInventoryItem(
  ctx: EffectContext,
  actor: ActorState,
  slotIndex: number,
  explicitTargetId?: string
): boolean {
  if (actor.isCrazy || actor.escaped || actor.controls.freezeSec > 0) return false;
  const itemId = actor.inventory[slotIndex];
  if (!itemId) return false;
  if ((actor.cooldowns[itemId] ?? 0) > 0) return false;

  const item = getItemOrThrow(itemId);

  if (item.id === 'elevator_close_btn') {
    const elevator = ctx.state.sceneObjects.find((o) => o.kind === 'elevator');
    if (!elevator || (elevator.state !== 'countdown_open' && elevator.state !== 'fast_closing')) {
      return false;
    }
  }

  if (!checkSharedPoolGate(ctx, actor, item)) {
    return false;
  }

  let target: ActorState | undefined;
  if (item.morphology === 'cast_target') {
    target = explicitTargetId
      ? ctx.state.actors.find((a) => a.id === explicitTargetId && a.id !== actor.id && !a.escaped)
      : findNearestOtherActor(ctx.state, actor, 3.6);
    if (!target && item.id !== 'undo_key') {
      return false;
    }
    if (!target && item.id === 'undo_key') {
      target = actor;
    }
  }

  actor.inventory.splice(slotIndex, 1);
  if (item.cooldownSec > 0) {
    actor.cooldowns[itemId] = item.cooldownSec;
  }

  let effectiveActor = actor;
  let effectiveTarget = target;
  if (
    item.category === 'sabotage' &&
    item.morphology === 'cast_target' &&
    target &&
    target.reflectCharges > 0
  ) {
    target.reflectCharges -= 1;
    syncActorVisualSlots(target);
    effectiveActor = target;
    effectiveTarget = actor;
    effectiveActor.stats.sabotagesLanded += 1;
    ctx.state.hitStopSec = Math.max(ctx.state.hitStopSec, HIT_STOP_SEC);
    ctx.bus.emit({
      type: 'SABOTAGE_REFLECTED',
      attackerId: actor.id,
      defenderId: target.id,
      itemId: item.id
    });
    ctx.bus.emit({ type: 'HIT_STOP', durationSec: HIT_STOP_SEC, reason: 'sabotage_reflected' });
  } else if (item.category === 'sabotage' && target) {
    actor.stats.sabotagesLanded += 1;
  }

  if (item.category === 'sabotage' || item.morphology === 'cast_target' || item.morphology === 'aoe_pulse') {
    actor.anim = 'throw_slap';
    actor.actionPoseTimerSec = 0.55;
  } else if (item.id === 'token_std' || item.id === 'token_pirate' || item.id === 'milk_tea') {
    actor.anim = 'drink_sip';
    actor.actionPoseTimerSec = 0.65;
  } else {
    actor.anim = 'interact';
    actor.actionPoseTimerSec = 0.45;
  }

  for (const eff of item.effects) {
    executeAtomicEffect(ctx, effectiveActor, effectiveTarget, item, eff);
  }

  syncActorVisualSlots(actor);
  if (target) syncActorVisualSlots(target);

  ctx.bus.emit({
    type: 'ITEM_USED',
    actorId: actor.id,
    targetId: effectiveTarget?.id,
    itemId: item.id
  });
  return true;
}

export function triggerWetFloorSlide(
  ctx: EffectContext,
  victim: ActorState,
  slideDir: Vec2,
  dropItems: boolean
): void {
  const len = Math.hypot(slideDir.x, slideDir.z) || 1;
  victim.controls.slipSec = 1.25;
  victim.controls.slipDir = { x: slideDir.x / len, z: slideDir.z / len };
  victim.anim = 'slip_fall';
  clearActorChannel(ctx.state, victim);
  if (dropItems) {
    scatterActorItems(ctx, victim, 2);
  }
}

export function getVisibleSlotKeys(): readonly VisibleSocketSlot[] {
  return ['slot_face', 'slot_back', 'slot_waist', 'slot_hand'] as const;
}
