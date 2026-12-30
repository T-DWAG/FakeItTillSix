import { describe, expect, it } from 'vitest';
import { GameSimulation } from './gameState.ts';
import { SCENE_OBJECT_BLUEPRINTS, WORKER_SPAWN_POINTS } from './mapLayout.ts';
import { isSolidTile, resolveTileMovement, steerAroundWalls, worldToTile } from './tileCollision.ts';

describe('40x21 6-Zone Tilemap Collision, Doorway Steering & Blackout', () => {
  it('places all 28 scene objects and worker spawns on non-solid walkable tiles', () => {
    for (const bp of SCENE_OBJECT_BLUEPRINTS) {
      const t = worldToTile(bp.position);
      expect(isSolidTile(t.tx, t.tz), `Object ${bp.id} sits in solid wall (${t.tx},${t.tz})`).toBe(false);
    }
    for (const sp of WORKER_SPAWN_POINTS) {
      const t = worldToTile(sp);
      expect(isSolidTile(t.tx, t.tz), `Spawn (${t.tx},${t.tz}) sits in solid wall`).toBe(false);
    }
  });

  it('blocks walking directly through solid corridor partition walls while sliding along free axis', () => {
    // Partition wall between Boss Office and Corridor sits at tz = 7 (z in [-3.5, -2.5]) except doorway tx = 7
    const start = { x: -16.0, z: -1.8 };
    const blocked = resolveTileMovement(start, { x: -16.0, z: -5.0 });
    expect(blocked.z).toBeGreaterThan(-2.6);

    // Moving diagonally against horizontal partition wall slides cleanly along X
    const slid = resolveTileMovement(start, { x: -15.3, z: -4.0 });
    expect(slid.x).toBeCloseTo(-15.3, 2);
    expect(slid.z).toBeGreaterThan(-2.6);

    // Passing through the Boss Office door at tx = 7 (x = -12.5) succeeds cleanly
    const throughDoor = resolveTileMovement({ x: -12.5, z: -2.0 }, { x: -12.5, z: -4.2 });
    expect(throughDoor.z).toBeCloseTo(-4.2, 5);
  });

  it('steers AI paths through corridor doorways when navigating between cubicles and upper rooms', () => {
    const wp = steerAroundWalls({ x: -10.0, z: 4.0 }, { x: -15.0, z: -6.0 });
    expect(wp.x).toBeCloseTo(-9.5, 1);
    expect(wp.z).toBeCloseTo(-0.6, 1);
  });

  it('triggers blackoutTimerSec when activating power_breaker and counts down cleanly', () => {
    const sim = new GameSimulation({ playerRoleId: 'intern' });
    const player = sim.state.actors[0]!;
    const breaker = sim.state.sceneObjects.find((o) => o.kind === 'power_breaker')!;
    player.position = { ...breaker.position };

    expect(sim.state.blackoutTimerSec).toBe(0);
    expect(sim.dispatch({ type: 'INTERACT', actorId: player.id })).toBe(true);
    expect(sim.state.blackoutTimerSec).toBe(4.5);

    sim.step(1.5);
    expect(sim.state.blackoutTimerSec).toBeCloseTo(3.0, 2);
  });
});
