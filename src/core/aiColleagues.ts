import { getItemOrThrow, getRoleOrThrow } from '../data/registry.ts';
import type { EffectContext } from './itemEffects.ts';
import { applyHeatDelta, scatterActorItems, syncActorVisualSlots } from './itemEffects.ts';
import { BOSS_PATROL_WAYPOINTS, distance } from './mapLayout.ts';
import { resolveTileMovement, steerAroundWalls } from './tileCollision.ts';
import type { ActorState, MatchState, SceneObjectState } from './stateTypes.ts';
import type { PlayerCommand, Vec2 } from './types.ts';

function dirTowards(from: Vec2, to: Vec2): Vec2 {
  const goal = steerAroundWalls(from, to);
  const dx = goal.x - from.x;
  const dz = goal.z - from.z;
  const len = Math.hypot(dx, dz);
  if (len < 0.05) return { x: 0, z: 0 };
  return { x: dx / len, z: dz / len };
}

function findObjectByKind(state: MatchState, kind: SceneObjectState['kind']): SceneObjectState | undefined {
  return state.sceneObjects.find((o) => o.kind === kind);
}

export function decideAiColleagueCommands(
  state: MatchState,
  actor: ActorState,
  rng: () => number
): PlayerCommand[] {
  if (actor.escaped || actor.isCrazy || actor.controls.freezeSec > 0 || actor.controls.rootSec > 0) {
    return [{ type: 'MOVE', actorId: actor.id, dir: { x: 0, z: 0 } }];
  }

  const commands: PlayerCommand[] = [];
  const role = getRoleOrThrow(actor.roleId);
  const elevator = findObjectByKind(state, 'elevator');
  const toilet = findObjectByKind(state, 'toilet_stall');

  for (let i = 0; i < actor.inventory.length; i++) {
    const def = getItemOrThrow(actor.inventory[i]!);
    if (def.morphology === 'equip_slot') {
      commands.push({ type: 'USE_ITEM', actorId: actor.id, slotIndex: i });
      return commands;
    }
  }

  if (elevator && (elevator.state === 'countdown_open' || elevator.state === 'fast_closing')) {
    const dElev = distance(actor.position, elevator.position);
    if (dElev <= elevator.radius) {
      commands.push({ type: 'INTERACT', actorId: actor.id, targetObjectId: elevator.id });
      const closeBtnIdx = actor.inventory.indexOf('elevator_close_btn');
      if (closeBtnIdx >= 0 && rng() < 0.45) {
        commands.push({ type: 'USE_ITEM', actorId: actor.id, slotIndex: closeBtnIdx });
      }
      return commands;
    }
    commands.push({ type: 'MOVE', actorId: actor.id, dir: dirTowards(actor.position, elevator.position) });
    return commands;
  }

  if (actor.activeChannel?.kind === 'toilet') {
    const lockIdx = actor.inventory.indexOf('toilet_lock');
    if (lockIdx >= 0 && toilet && toilet.state === 'occupied') {
      commands.push({ type: 'USE_ITEM', actorId: actor.id, slotIndex: lockIdx });
    }
    if (actor.heat > 22) {
      commands.push({ type: 'MOVE', actorId: actor.id, dir: { x: 0, z: 0 } });
      return commands;
    }
  }

  if (actor.heat >= 62) {
    const healIdx = actor.inventory.findIndex((id) => getItemOrThrow(id).category === 'heal');
    if (healIdx >= 0) {
      commands.push({ type: 'USE_ITEM', actorId: actor.id, slotIndex: healIdx });
      return commands;
    }

    const toiletLooksUsable =
      toilet &&
      (toilet.state === 'open' ||
        (toilet.state === 'fake_broken' &&
          (role.canDetectFake || toilet.fakeBrokenByActorId === actor.id)));

    if (toilet && toiletLooksUsable) {
      if (distance(actor.position, toilet.position) <= toilet.radius) {
        commands.push({ type: 'INTERACT', actorId: actor.id, targetObjectId: toilet.id });
      } else {
        commands.push({ type: 'MOVE', actorId: actor.id, dir: dirTowards(actor.position, toilet.position) });
      }
      return commands;
    }
  }

  const sabIdx = actor.inventory.findIndex((id) => getItemOrThrow(id).category === 'sabotage');
  if (sabIdx >= 0) {
    const rival = state.actors.find(
      (o) => o.id !== actor.id && !o.escaped && !o.isCrazy && distance(actor.position, o.position) <= 3.2
    );
    if (rival && (rival.masks === 0 || rival.heat >= 45 || rng() < 0.25)) {
      commands.push({ type: 'USE_ITEM', actorId: actor.id, slotIndex: sabIdx, targetActorId: rival.id });
      return commands;
    }
  }

  const teaIdx = actor.inventory.indexOf('milk_tea');
  if (teaIdx >= 0) {
    const crazyMate = state.actors.find(
      (o) => o.id !== actor.id && o.isCrazy && distance(actor.position, o.position) <= 3.2
    );
    if (crazyMate) {
      commands.push({ type: 'USE_ITEM', actorId: actor.id, slotIndex: teaIdx, targetActorId: crazyMate.id });
      return commands;
    }
  }

  if (actor.inventory.length < 3 && state.pickups.length > 0) {
    let bestPickup = state.pickups[0];
    let bestDist = Infinity;
    for (const p of state.pickups) {
      if (p.pickupLockSec > 0) continue;
      const d = distance(actor.position, p.position);
      if (d < bestDist) {
        bestDist = d;
        bestPickup = p;
      }
    }
    if (bestPickup && bestDist < 7.0) {
      commands.push({ type: 'MOVE', actorId: actor.id, dir: dirTowards(actor.position, bestPickup.position) });
      return commands;
    }
  }

  if (actor.activeChannel?.kind === 'work' && actor.heat < 65 && actor.kpi < 100) {
    commands.push({ type: 'MOVE', actorId: actor.id, dir: { x: 0, z: 0 } });
    return commands;
  }

  const desk = state.sceneObjects.find(
    (o) => o.kind === 'workstation' && (o.state === 'idle' || o.occupantId === actor.id)
  );
  if (desk) {
    const frontSeat = { x: desk.position.x, z: desk.position.z + 0.42 };
    if (distance(actor.position, desk.position) <= desk.radius) {
      commands.push({ type: 'INTERACT', actorId: actor.id, targetObjectId: desk.id });
    } else {
      commands.push({ type: 'MOVE', actorId: actor.id, dir: dirTowards(actor.position, frontSeat) });
    }
  }

  return commands;
}

export function stepBoss(ctx: EffectContext, dt: number): void {
  const { state } = ctx;
  const boss = state.boss;

  if (boss.slipSec > 0) {
    boss.slipSec = Math.max(0, boss.slipSec - dt);
    boss.anim = 'slip_fall';
    const slideSpeed = 6.2;
    boss.position = resolveTileMovement(boss.position, {
      x: boss.position.x + boss.slipDir.x * slideSpeed * dt,
      z: boss.position.z + boss.slipDir.z * slideSpeed * dt
    });
    const bowled: string[] = [];
    for (const actor of state.actors) {
      if (actor.escaped || actor.controls.slipSec > 0) continue;
      if (distance(boss.position, actor.position) <= 1.45) {
        actor.controls.slipSec = 1.1;
        actor.controls.slipDir = { ...boss.slipDir };
        actor.anim = 'slip_fall';
        scatterActorItems(ctx, actor, 2);
        applyHeatDelta(ctx, actor, 20);
        bowled.push(actor.id);
      }
    }
    if (bowled.length > 0) {
      ctx.bus.emit({
        type: 'BOSS_SLIPPED',
        position: { ...boss.position },
        bowledActorIds: bowled
      });
    }
    return;
  }

  if (boss.enragedTimerSec > 0) {
    boss.enragedTimerSec = Math.max(0, boss.enragedTimerSec - dt);
    if (boss.enragedTimerSec === 0) {
      boss.speedMult = 1.0;
    }
  }

  let targetActor: ActorState | undefined = boss.aggroTargetId
    ? state.actors.find((a) => a.id === boss.aggroTargetId && !a.escaped)
    : undefined;

  if (!targetActor) {
    targetActor = state.actors.find((a) => a.isCrazy && !a.escaped);
  }
  if (!targetActor && boss.kind === 'boss_ai') {
    const active = state.actors.filter((a) => !a.escaped);
    active.sort((a, b) => a.kpi - b.kpi);
    targetActor = active[0];
  }

  let moveGoal: Vec2;
  if (targetActor) {
    moveGoal = targetActor.position;
  } else {
    const wp = BOSS_PATROL_WAYPOINTS[boss.patrolIndex % BOSS_PATROL_WAYPOINTS.length]!;
    if (distance(boss.position, wp) < 0.7) {
      boss.patrolIndex = (boss.patrolIndex + 1) % BOSS_PATROL_WAYPOINTS.length;
    }
    moveGoal = BOSS_PATROL_WAYPOINTS[boss.patrolIndex % BOSS_PATROL_WAYPOINTS.length]!;
  }

  const dir = dirTowards(boss.position, moveGoal);
  const speed = 2.6 * boss.speedMult * (state.phase === 3 ? 1.2 : 1.0);
  if (dir.x !== 0 || dir.z !== 0) {
    const blend = Math.min(1, dt * 6);
    const fx = boss.facing.x + (dir.x - boss.facing.x) * blend;
    const fz = boss.facing.z + (dir.z - boss.facing.z) * blend;
    const flen = Math.hypot(fx, fz);
    boss.facing = flen > 0.01 ? { x: fx / flen, z: fz / flen } : dir;
  }
  boss.position = resolveTileMovement(boss.position, {
    x: boss.position.x + dir.x * speed * dt,
    z: boss.position.z + dir.z * speed * dt
  });
  boss.anim = 'walk';

  for (const actor of state.actors) {
    if (actor.escaped) continue;
    const d = distance(boss.position, actor.position);
    if (d <= 2.3) {
      if (actor.bossPassCharges > 0) {
        actor.bossPassCharges -= 1;
        syncActorVisualSlots(actor);
        boss.aggroTargetId = null;
        boss.patrolIndex = (boss.patrolIndex + 2) % BOSS_PATROL_WAYPOINTS.length;
        continue;
      }
      if (actor.ancTimerSec > 0) continue;
      const role = getRoleOrThrow(actor.roleId);
      applyHeatDelta(ctx, actor, 14 * role.bossHeatMult * dt);
    }
  }

  for (let i = state.zones.length - 1; i >= 0; i--) {
    const zone = state.zones[i]!;
    if (zone.kind === 'wet_floor' && distance(boss.position, zone.position) <= zone.radius) {
      boss.slipSec = 1.2;
      boss.slipDir = boss.facing.x === 0 && boss.facing.z === 0 ? { x: 1, z: 0 } : { ...boss.facing };
      boss.anim = 'slip_fall';
      state.zones.splice(i, 1);
      ctx.bus.emit({ type: 'BOSS_SLIPPED', position: { ...boss.position }, bowledActorIds: [] });
      break;
    }
  }
}
