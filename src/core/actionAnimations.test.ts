import { describe, expect, it } from 'vitest';
import { GameSimulation } from './gameState.ts';

describe('Interactive Action Animations, Front Seating & New Office Gimmicks', () => {
  it('seats worker IN FRONT of desk on workstation interact and keeps typing/toilet animations sustained', () => {
    const sim = new GameSimulation({ playerRoleId: 'intern' });
    const player = sim.state.actors[0]!;

    const desks = sim.state.sceneObjects.filter((o) => o.kind === 'workstation');
    expect(desks).toHaveLength(10);

    const desk = desks[0]!;
    player.position = { ...desk.position };
    expect(sim.dispatch({ type: 'INTERACT', actorId: player.id })).toBe(true);
    expect(player.anim).toBe('typing');
    expect(player.position.z).toBeGreaterThan(desk.position.z);
    sim.step(0.25);
    expect(player.anim).toBe('typing');

    const toilet = sim.state.sceneObjects.find((o) => o.kind === 'toilet_stall')!;
    player.position = { ...toilet.position };
    expect(sim.dispatch({ type: 'INTERACT', actorId: player.id })).toBe(true);
    expect(player.anim).toBe('toilet_squat');
    sim.step(0.5);
    expect(player.anim).toBe('toilet_squat');

    sim.dispatch({ type: 'MOVE', actorId: player.id, dir: { x: 1, z: 0 } });
    sim.step(0.1);
    expect(player.anim).not.toBe('toilet_squat');
  });

  it('triggers original transient poses and all 7 new interactive office gimmicks cleanly', () => {
    const sim = new GameSimulation({ playerRoleId: 'intern', initialSharedPool: 1600 });
    const player = sim.state.actors[0]!;
    const mate = sim.state.actors[1]!;

    // 1. meeting_board -> draw_pie -> expires to idle
    const board = sim.state.sceneObjects.find((o) => o.kind === 'meeting_board')!;
    player.position = { ...board.position };
    expect(sim.dispatch({ type: 'INTERACT', actorId: player.id })).toBe(true);
    expect(player.anim).toBe('draw_pie');
    expect(player.actionPoseTimerSec).toBeGreaterThan(0.8);
    sim.step(0.4);
    expect(player.anim).toBe('draw_pie');
    sim.step(1.1);
    expect(player.anim).toBe('idle');

    // 2. boss_desk -> +18 KPI & item & typing pose
    const bossDesk = sim.state.sceneObjects.find((o) => o.kind === 'boss_desk')!;
    player.kpi = 10;
    player.inventory = [];
    player.position = { ...bossDesk.position };
    expect(sim.dispatch({ type: 'INTERACT', actorId: player.id })).toBe(true);
    expect(player.kpi).toBe(28);
    expect(player.inventory).toHaveLength(1);
    expect(player.anim).toBe('typing');

    // 3. conference_table -> +14 KPI & roots nearby rival
    const conf = sim.state.sceneObjects.find((o) => o.kind === 'conference_table')!;
    player.position = { ...conf.position };
    mate.position = { x: conf.position.x + 1.5, z: conf.position.z };
    expect(sim.dispatch({ type: 'INTERACT', actorId: player.id })).toBe(true);
    expect(player.kpi).toBe(42);
    expect(mate.controls.rootSec).toBeGreaterThanOrEqual(1.5);
    expect(player.anim).toBe('draw_pie');

    // 4. fridge -> -22 heat & drink_sip
    const fridge = sim.state.sceneObjects.find((o) => o.kind === 'fridge')!;
    player.heat = 60;
    player.position = { ...fridge.position };
    expect(sim.dispatch({ type: 'INTERACT', actorId: player.id })).toBe(true);
    expect(player.heat).toBe(38);
    expect(player.anim).toBe('drink_sip');

    // 5. microwave -> luosifen heats nearby rivals & cools actor
    const micro = sim.state.sceneObjects.find((o) => o.kind === 'microwave')!;
    player.heat = 50;
    mate.heat = 20;
    player.position = { ...micro.position };
    mate.position = { x: micro.position.x + 1.2, z: micro.position.z };
    expect(sim.dispatch({ type: 'INTERACT', actorId: player.id })).toBe(true);
    expect(player.heat).toBe(35);
    expect(mate.heat).toBe(34);

    // 6. trash_bin -> rummage animation & loot
    const trash = sim.state.sceneObjects.find((o) => o.kind === 'trash_bin')!;
    player.inventory = [];
    player.position = { ...trash.position };
    expect(sim.dispatch({ type: 'INTERACT', actorId: player.id })).toBe(true);
    expect(player.anim).toBe('rummage');
    expect(player.inventory).toHaveLength(1);

    // 7. fire_extinguisher -> spray_foam & slips nearby boss
    const ext = sim.state.sceneObjects.find((o) => o.kind === 'fire_extinguisher')!;
    player.heat = 60;
    player.position = { ...ext.position };
    sim.state.boss.position = { x: ext.position.x - 2, z: ext.position.z };
    expect(sim.dispatch({ type: 'INTERACT', actorId: player.id })).toBe(true);
    expect(player.anim).toBe('spray_foam');
    expect(player.heat).toBe(35);
    expect(sim.state.boss.slipSec).toBeGreaterThanOrEqual(2.2);

    // 8. sofa -> sustained sofa_nap channel cooling
    const sofa = sim.state.sceneObjects.find((o) => o.kind === 'sofa')!;
    player.heat = 50;
    player.position = { ...sofa.position };
    expect(sim.dispatch({ type: 'INTERACT', actorId: player.id })).toBe(true);
    expect(player.anim).toBe('sofa_nap');
    expect(sofa.state).toBe('occupied');
    sim.step(0.5);
    expect(player.anim).toBe('sofa_nap');
    expect(player.heat).toBeLessThan(48);

    // Sabotage USE_ITEM -> throw_slap
    player.position = { ...mate.position };
    player.inventory = ['pot_v18'];
    expect(sim.dispatch({ type: 'USE_ITEM', actorId: player.id, slotIndex: 0, targetActorId: mate.id })).toBe(true);
    expect(player.anim).toBe('throw_slap');
  });
});
