import { describe, expect, it } from 'vitest';
import { GameSimulation } from './gameState.ts';
import { SCENE_OBJECT_BLUEPRINTS, WORKER_SPAWN_POINTS } from './mapLayout.ts';
import { isSolidTile, resolveTileMovement, steerAroundWalls, worldToTile } from './tileCollision.ts';

describe('Tilemap Wall Collision, Doorway Steering & Blackout', () => {
  it('places all scene objects and worker spawns on non-solid walkable tiles', () => {
    for (const bp of SCENE_OBJECT_BLUEPRINTS) {
      const t = worldToTile(bp.position);
      expect(isSolidTile(t.tx, t.tz), `Object ${bp.id} sits in solid wall`).toBe(false);
    }
    for (const sp of WORKER_SPAWN_POINTS) {
      const t = worldToTile(sp);
      expect(isSolidTile(t.tx, t.tz), `Spawn sits in solid wall`).toBe(false);
    }
  });

  it('blocks walking directly through solid interior partition walls while sliding along free axis', () => {
    // Partition wall between Toilet and Cubicles sits at tz = 7 (world z in [-4, -3]) except doorways
    const start = { x: -12.0, z: -2.2 }; // inside cubicles near wall
    const blocked = resolveTileMovement(start, { x: -12.0, z: -5.0 });
    expect(blocked.z).toBeGreaterThan(-3.3);

    // Moving diagonally against horizontal wall slides cleanly along X
    const slid = resolveTileMovement(start, { x: -11.4, z: -4.2 });
    expect(slid.x).toBeCloseTo(-11.4, 2);
    expect(slid.z).toBeGreaterThan(-3.3);

    // Passing through the toilet doorway around x = -8.0 succeeds cleanly
    const throughDoor = resolveTileMovement({ x: -8.0, z: -2.8 }, { x: -8.0, z: -4.0 });
    expect(throughDoor.z).toBeCloseTo(-4.0, 5);
  });

  it('steers AI paths through doorways when navigating between rooms', () => {
    const wp = steerAroundWalls({ x: -12.0, z: 2.0 }, { x: -11.0, z: -7.0 });
    expect(wp.x).toBeCloseTo(-8.0, 1);
    expect(wp.z).toBeCloseTo(-3.5, 1);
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
