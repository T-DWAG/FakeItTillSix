import { describe, expect, it } from 'vitest';
import { GameSimulation } from './gameState.ts';

function createSeededRng(seed = 42): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

describe('Fake It Till Six — Pure Core Simulation & AI (Unit 1.2)', () => {
  it('1. runs a full 180s match across phases 1->2->3, opens elevator, and generates all 4 awards', () => {
    const sim = new GameSimulation({ playerRoleId: 'veteran', rng: createSeededRng(101) });
    const seenPhases = new Set<number>();

    // Allow headroom for 0.15s hit-stop pauses during a 180s match
    for (let i = 0; i < 2200 && !sim.state.ended; i++) {
      seenPhases.add(sim.state.phase);
      sim.step(0.1);
    }

    expect(sim.state.ended).toBe(true);
    expect([...seenPhases].sort()).toEqual([1, 2, 3]);
    expect(sim.state.awards.map((a) => a.awardId)).toEqual([
      'best_scapegoat',
      'first_crazy',
      'toilet_god',
      'token_blackhole'
    ]);

    const history = sim.bus.getHistory();
    expect(history.some((e) => e.type === 'ELEVATOR_OPEN')).toBe(true);
    expect(history.some((e) => e.type === 'MATCH_END')).toBe(true);
  });

  it('2. triggers ERROR_429 and freezes prompter when shared pool is depleted, bypassed by alt_account', () => {
    const sim = new GameSimulation({
      playerRoleId: 'prompter',
      initialSharedPool: 100,
      rng: createSeededRng(7)
    });
    const player = sim.state.actors[0]!;
    player.inventory = ['token_std'];

    const used = sim.dispatch({ type: 'USE_ITEM', actorId: player.id, slotIndex: 0 });
    expect(used).toBe(false);
    expect(player.controls.freezeSec).toBe(3);
    expect(sim.bus.getHistory().some((e) => e.type === 'ERROR_429' && e.actorId === player.id)).toBe(true);

    // Equip alt_account and retry with un-frozen prompter
    player.controls.freezeSec = 0;
    player.inventory = ['alt_account', 'token_std'];
    expect(sim.dispatch({ type: 'USE_ITEM', actorId: player.id, slotIndex: 0 })).toBe(true);
    expect(player.altAccounts).toBe(1);
    expect(sim.dispatch({ type: 'USE_ITEM', actorId: player.id, slotIndex: 0 })).toBe(true);
    expect(player.altAccounts).toBe(0);
  });

  it('3. breaks smile_mask on first 100-heat overload, triggers crazy on second, and calms with milk_tea', () => {
    const sim = new GameSimulation({ playerRoleId: 'veteran', rng: createSeededRng(11) });
    const player = sim.state.actors[0]!;
    const savior = sim.state.actors[1]!;

    // First overload: veteran starts with 1 mask
    player.heat = 95;
    savior.position = { x: player.position.x + 1, z: player.position.z };
    savior.inventory = ['pot_v18'];

    expect(sim.dispatch({ type: 'USE_ITEM', actorId: savior.id, slotIndex: 0, targetActorId: player.id })).toBe(true);
    expect(player.masks).toBe(0);
    expect(player.heat).toBe(55);
    expect(player.isCrazy).toBe(false);
    expect(sim.state.hitStopSec).toBeCloseTo(0.15, 2);
    expect(sim.bus.getHistory().some((e) => e.type === 'MASK_BROKEN' && e.actorId === player.id)).toBe(true);

    // Clear hitStop & cooldown and overload again with 0 masks
    sim.state.hitStopSec = 0;
    delete savior.cooldowns['pot_v18'];
    player.heat = 60;
    savior.inventory = ['pot_v18'];
    expect(sim.dispatch({ type: 'USE_ITEM', actorId: savior.id, slotIndex: 0, targetActorId: player.id })).toBe(true);
    expect(player.isCrazy).toBe(true);
    expect(sim.state.boss.aggroTargetId).toBe(player.id);
    expect(sim.bus.getHistory().some((e) => e.type === 'CRAZY_TRIGGERED' && e.actorId === player.id)).toBe(true);

    // Calm crazy with milk_tea
    savior.inventory = ['milk_tea'];
    expect(sim.dispatch({ type: 'USE_ITEM', actorId: savior.id, slotIndex: 0, targetActorId: player.id })).toBe(true);
    expect(player.isCrazy).toBe(false);
    expect(player.heat).toBe(70);
    expect(sim.bus.getHistory().some((e) => e.type === 'CRAZY_CALMED' && e.actorId === player.id)).toBe(true);
  });

  it('4. bounces pot_v18 and deep_think_remote back onto attacker when defender wears anti_pot', () => {
    const sim = new GameSimulation({ playerRoleId: 'intern', rng: createSeededRng(15) });
    const attacker = sim.state.actors[0]!;
    const defender = sim.state.actors[1]!;

    defender.position = { x: attacker.position.x + 1.5, z: attacker.position.z };
    defender.inventory = ['anti_pot'];
    expect(sim.dispatch({ type: 'USE_ITEM', actorId: defender.id, slotIndex: 0 })).toBe(true);
    expect(defender.reflectCharges).toBe(1);
    expect(defender.slots.slot_back).toBe('anti_pot');

    const attackerInitialHeat = attacker.heat;
    attacker.inventory = ['pot_v18', 'deep_think_remote'];
    attacker.personalTokens = 400;

    // Reflected pot_v18 hits attacker
    expect(sim.dispatch({ type: 'USE_ITEM', actorId: attacker.id, slotIndex: 0, targetActorId: defender.id })).toBe(true);
    expect(defender.reflectCharges).toBe(0);
    expect(attacker.heat).toBe(attackerInitialHeat + 55);
    expect(sim.bus.getHistory().some((e) => e.type === 'SABOTAGE_REFLECTED' && e.attackerId === attacker.id)).toBe(true);

    // Re-equip anti_pot and bounce deep_think_remote onto attacker
    defender.inventory = ['anti_pot'];
    sim.dispatch({ type: 'USE_ITEM', actorId: defender.id, slotIndex: 0 });
    attacker.inventory = ['deep_think_remote', 'token_std'];
    expect(sim.dispatch({ type: 'USE_ITEM', actorId: attacker.id, slotIndex: 0, targetActorId: defender.id })).toBe(true);
    expect(attacker.personalTokens).toBe(0);
    expect(attacker.inventory).toEqual([]);
  });

  it('5. triggers pirate token hallucinations (boss_insult cleared by undo_key, six_fingers KPI loss, freeze_loop)', () => {
    // 1) boss_insult (index 0) + undo_key
    const sim = new GameSimulation({ playerRoleId: 'intern', rng: () => 0.1 });
    const player = sim.state.actors[0]!;
    player.kpi = 50;
    player.inventory = ['token_pirate', 'undo_key'];
    expect(sim.dispatch({ type: 'USE_ITEM', actorId: player.id, slotIndex: 0 })).toBe(true);
    expect(sim.state.boss.aggroTargetId).toBe(player.id);
    expect(sim.state.boss.speedMult).toBe(1.5);

    expect(sim.dispatch({ type: 'USE_ITEM', actorId: player.id, slotIndex: 0 })).toBe(true);
    expect(sim.state.boss.aggroTargetId).toBeNull();
    expect(sim.state.boss.speedMult).toBe(1.0);

    // 2) six_fingers (index 1 => rng in [0.34, 0.66])
    const queue2: number[] = [];
    const sim2 = new GameSimulation({
      playerRoleId: 'intern',
      rng: () => queue2.shift() ?? 0.9
    });
    const p2 = sim2.state.actors[0]!;
    p2.kpi = 50;
    p2.inventory = ['token_pirate'];
    queue2.push(0.1, 0.45); // trigger hallucination + select six_fingers
    sim2.dispatch({ type: 'USE_ITEM', actorId: p2.id, slotIndex: 0 });
    expect(p2.kpi).toBe(70); // +35 - 15

    // 3) freeze_loop (index 2 => rng >= 0.67)
    const queue3: number[] = [];
    const sim3 = new GameSimulation({
      playerRoleId: 'intern',
      rng: () => queue3.shift() ?? 0.9
    });
    const p3 = sim3.state.actors[0]!;
    p3.inventory = ['token_pirate'];
    queue3.push(0.1, 0.85); // trigger hallucination + select freeze_loop
    sim3.dispatch({ type: 'USE_ITEM', actorId: p3.id, slotIndex: 0 });
    expect(p3.controls.freezeSec).toBe(2.5);
  });

  it('6. locks toilet_stall for 6s blocking rivals and lets prompter see through fake_broken_note', () => {
    const sim = new GameSimulation({ playerRoleId: 'prompter', rng: createSeededRng(21) });
    const prompter = sim.state.actors[0]!;
    const rival = sim.state.actors[1]!;
    const toilet = sim.state.sceneObjects.find((o) => o.kind === 'toilet_stall')!;

    rival.position = { ...toilet.position };
    expect(sim.dispatch({ type: 'INTERACT', actorId: rival.id, targetObjectId: toilet.id })).toBe(true);
    rival.inventory = ['toilet_lock'];
    expect(sim.dispatch({ type: 'USE_ITEM', actorId: rival.id, slotIndex: 0 })).toBe(true);
    expect(toilet.state).toBe('locked');

    prompter.position = { ...toilet.position };
    expect(sim.dispatch({ type: 'INTERACT', actorId: prompter.id, targetObjectId: toilet.id })).toBe(false);

    for (let i = 0; i < 65; i++) sim.step(0.1);
    expect(toilet.state).toBe('open');

    const otherNonPrompter = sim.state.actors[2]!;
    rival.inventory = ['fake_broken_note'];
    expect(sim.dispatch({ type: 'USE_ITEM', actorId: rival.id, slotIndex: 0 })).toBe(true);
    expect(toilet.state).toBe('fake_broken');

    otherNonPrompter.position = { ...toilet.position };
    expect(sim.dispatch({ type: 'INTERACT', actorId: otherNonPrompter.id, targetObjectId: toilet.id })).toBe(false);
    expect(sim.dispatch({ type: 'INTERACT', actorId: prompter.id, targetObjectId: toilet.id })).toBe(true);
  });

  it('7. causes boss to slip on wet_floor_sign and bowl into nearby worker, scattering items', () => {
    const sim = new GameSimulation({ playerRoleId: 'intern', rng: createSeededRng(33) });
    const player = sim.state.actors[0]!;
    const victim = sim.state.actors[1]!;

    player.position = { x: 0, z: 0 };
    player.facing = { x: 1, z: 0 };
    player.inventory = ['wet_floor_sign'];
    expect(sim.dispatch({ type: 'USE_ITEM', actorId: player.id, slotIndex: 0 })).toBe(true);

    const zone = sim.state.zones[0]!;
    sim.state.boss.position = { x: zone.position.x, z: zone.position.z };
    sim.state.boss.aggroTargetId = victim.id;
    sim.state.boss.enragedTimerSec = 5;
    victim.position = { x: zone.position.x + 1.6, z: zone.position.z };
    victim.inventory = ['token_std', 'smile_mask'];

    sim.step(0.1); // boss chases victim across wet floor -> slips
    expect(sim.state.boss.slipSec).toBeGreaterThan(0);

    sim.step(0.1); // boss bowls into victim
    expect(victim.controls.slipSec).toBeGreaterThan(0);
    expect(victim.inventory).toHaveLength(0);
    expect(sim.bus.getHistory().some((e) => e.type === 'BOSS_SLIPPED' && e.bowledActorIds.includes(victim.id))).toBe(true);
    expect(sim.bus.getHistory().some((e) => e.type === 'ITEMS_DROPPED' && e.actorId === victim.id)).toBe(true);
  });

  it('8. drops held item via DROP_ITEM onto ground for another actor to pick up', () => {
    const sim = new GameSimulation({ playerRoleId: 'intern', rng: createSeededRng(44) });
    const player = sim.state.actors[0]!;
    const mate = sim.state.actors[1]!;
    sim.state.pickups = [];

    mate.position = { x: 0, z: 0 };
    mate.facing = { x: 1, z: 0 };
    mate.inventory = ['smile_mask'];

    expect(sim.dispatch({ type: 'DROP_ITEM', actorId: mate.id, slotIndex: 0 })).toBe(true);
    expect(mate.inventory).toHaveLength(0);
    expect(sim.state.pickups).toHaveLength(1);

    // Wait 0.8s so pickupLockSec expires, then move player onto the dropped item
    for (let i = 0; i < 8; i++) sim.step(0.1);
    player.inventory = [];
    player.position = { ...sim.state.pickups[0]!.position };
    sim.step(0.1);

    expect(player.inventory).toContain('smile_mask');
    expect(sim.state.pickups).toHaveLength(0);
  });

  it('9. activates group_buy_coupon healing -40 heat for both actors after 3s inside zone', () => {
    const sim = new GameSimulation({ playerRoleId: 'intern', rng: createSeededRng(55) });
    const a1 = sim.state.actors[0]!;
    const a2 = sim.state.actors[1]!;

    a1.position = { x: 0, z: 0 };
    a1.facing = { x: 1, z: 0 };
    a1.heat = 65;
    a1.inventory = ['group_buy_coupon'];
    expect(sim.dispatch({ type: 'USE_ITEM', actorId: a1.id, slotIndex: 0 })).toBe(true);

    const zone = sim.state.zones[0]!;
    a1.position = { ...zone.position };
    a2.position = { ...zone.position };
    a2.heat = 70;

    for (let i = 0; i < 31; i++) {
      a1.position = { ...zone.position };
      a2.position = { ...zone.position };
      sim.step(0.1);
    }

    expect(sim.state.zones.some((z) => z.id === zone.id)).toBe(false);
    expect(a1.heat).toBeLessThan(40);
    expect(a2.heat).toBeLessThan(45);
  });

  it('10. shortens elevator departure by 3s and sets fast_closing via elevator_close_btn', () => {
    const sim = new GameSimulation({ playerRoleId: 'intern', rng: createSeededRng(66) });
    const player = sim.state.actors[0]!;
    const elevator = sim.state.sceneObjects.find((o) => o.kind === 'elevator')!;

    // Advance until elevator opens in final 20s (allowing for hit-stops)
    while (sim.state.timeRemainingSec > 19.5 && !sim.state.ended) {
      sim.step(0.1);
    }
    expect(elevator.state).toBe('countdown_open');
    const beforeClose = elevator.openTimeRemainingSec!;

    player.isCrazy = false;
    player.escaped = false;
    player.controls.freezeSec = 0;
    player.heat = 20;
    player.inventory = ['elevator_close_btn'];
    expect(sim.dispatch({ type: 'USE_ITEM', actorId: player.id, slotIndex: 0 })).toBe(true);
    expect(elevator.state).toBe('fast_closing');
    expect(elevator.openTimeRemainingSec!).toBeLessThanOrEqual(Math.max(0.2, beforeClose - 3) + 0.01);
  });
});
