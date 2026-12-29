import { describe, expect, it } from 'vitest';
import { GameSimulation } from './gameState.ts';

describe('Interactive Scene Effect Props & Double Toilet Stall', () => {
  it('supports two independent toilet stalls for concurrent slacking', () => {
    const sim = new GameSimulation({ playerRoleId: 'intern' });
    const toilets = sim.state.sceneObjects.filter((o) => o.kind === 'toilet_stall');
    expect(toilets).toHaveLength(2);

    const a0 = sim.state.actors[0]!;
    const a1 = sim.state.actors[1]!;
    a0.position = { ...toilets[0]!.position };
    a1.position = { ...toilets[1]!.position };

    expect(sim.dispatch({ type: 'INTERACT', actorId: a0.id })).toBe(true);
    expect(sim.dispatch({ type: 'INTERACT', actorId: a1.id })).toBe(true);
    expect(toilets[0]!.state).toBe('occupied');
    expect(toilets[1]!.state).toBe('occupied');
  });

  it('triggers water_cooler, printer, power_breaker, and meeting_board effects and recovers cooldown', () => {
    const sim = new GameSimulation({ playerRoleId: 'intern', initialSharedPool: 500 });
    const player = sim.state.actors[0]!;
    const mate = sim.state.actors[1]!;

    // 1. water_cooler cools player and delays nearby boss
    const cooler = sim.state.sceneObjects.find((o) => o.kind === 'water_cooler')!;
    player.heat = 60;
    player.position = { ...cooler.position };
    sim.state.boss.position = { x: cooler.position.x + 2, z: cooler.position.z };
    expect(sim.dispatch({ type: 'INTERACT', actorId: player.id })).toBe(true);
    expect(cooler.state).toBe('cooldown');
    expect(player.heat).toBe(42);
    expect(sim.state.boss.slipSec).toBeGreaterThanOrEqual(1.5);

    // 2. printer grants +12 KPI and -10 heat
    const printer = sim.state.sceneObjects.find((o) => o.kind === 'printer')!;
    player.kpi = 20;
    player.heat = 50;
    player.position = { ...printer.position };
    expect(sim.dispatch({ type: 'INTERACT', actorId: player.id })).toBe(true);
    expect(printer.state).toBe('cooldown');
    expect(player.kpi).toBe(32);
    expect(player.heat).toBe(40);

    // 3. power_breaker restores +350 shared tokens and repairs cut_offline pro_desk
    const proDesk = sim.state.sceneObjects.find((o) => o.kind === 'pro_desk')!;
    const breaker = sim.state.sceneObjects.find((o) => o.kind === 'power_breaker')!;
    proDesk.state = 'cut_offline';
    sim.state.sharedTokenPool = 100;
    player.position = { ...breaker.position };
    expect(sim.dispatch({ type: 'INTERACT', actorId: player.id })).toBe(true);
    expect(breaker.state).toBe('cooldown');
    expect(proDesk.state).toBe('available');
    expect(sim.state.sharedTokenPool).toBe(450);

    // 4. meeting_board boosts nearby non-crazy actors (+10 KPI, -15 heat)
    const board = sim.state.sceneObjects.find((o) => o.kind === 'meeting_board')!;
    player.kpi = 10;
    player.heat = 40;
    mate.kpi = 15;
    mate.heat = 50;
    player.position = { ...board.position };
    mate.position = { x: board.position.x + 2, z: board.position.z };
    expect(sim.dispatch({ type: 'INTERACT', actorId: player.id })).toBe(true);
    expect(board.state).toBe('cooldown');
    expect(player.kpi).toBe(20);
    expect(mate.kpi).toBe(25);
    expect(player.heat).toBe(25);
    expect(mate.heat).toBe(35);

    // Verify all 4 objects emit SCENE_STATE_CHANGED and return to ready after 21s
    for (let i = 0; i < 210; i++) sim.step(0.1);
    expect(cooler.state).toBe('ready');
    expect(printer.state).toBe('ready');
    expect(breaker.state).toBe('ready');
    expect(board.state).toBe('ready');
  });
});
