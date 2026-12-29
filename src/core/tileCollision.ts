import { OFFICE_BOUNDS, distance } from './mapLayout.ts';
import type { Vec2 } from './types.ts';

/**
 * Pure 32x22 tilemap geometry & AABB wall-sliding collision (zero DOM dependencies).
 * Maps world x in [-16, 16) -> tx in [0, 31], z in [-11, 11) -> tz in [0, 21].
 */

export const TILE_COLS = 32;
export const TILE_ROWS = 22;

export type TileKind =
  | 'wall_top'
  | 'wall_face'
  | 'floor_toilet'
  | 'floor_pantry_a'
  | 'floor_pantry_b'
  | 'floor_rug'
  | 'floor_server'
  | 'floor_cubicle_a'
  | 'floor_cubicle_b'
  | 'floor_lobby'
  | 'floor_hazard'
  | 'doorway';

export type RoomId = 'toilet' | 'pantry' | 'server' | 'cubicles' | 'elevator';

const GRID: TileKind[][] = buildTileGrid();

function buildTileGrid(): TileKind[][] {
  const grid: TileKind[][] = [];
  for (let tz = 0; tz < TILE_ROWS; tz++) {
    const row: TileKind[] = [];
    for (let tx = 0; tx < TILE_COLS; tx++) {
      // Top cutaway cap + back wall face
      if (tz === 0 || tz === 21 || tx === 0 || tx === 31) {
        row.push('wall_top');
        continue;
      }
      if (tz === 1) {
        row.push('wall_face');
        continue;
      }

      // Partition 1: tx === 11 separating Toilet (1..10) and Pantry (12..18) for tz 2..7
      if (tx === 11 && tz >= 2 && tz <= 7) {
        row.push(tz === 7 ? 'wall_top' : 'wall_face');
        continue;
      }

      // Partition 2: tx === 19 separating Left (Toilet/Pantry/Cubicles) and Right (Server/Elevator)
      if (tx === 19 && tz >= 2 && tz <= 20) {
        const isServerDoor = tz >= 8 && tz <= 9;
        const isLobbyDoor = tz >= 13 && tz <= 16;
        if (isServerDoor || isLobbyDoor) {
          row.push('doorway');
        } else {
          row.push(tz === 2 || tz === 10 || tz === 17 ? 'wall_top' : 'wall_face');
        }
        continue;
      }

      // Partition 3: tz === 7 separating Toilet/Pantry from Cubicles (tx 1..18)
      if (tz === 7 && tx >= 1 && tx <= 18) {
        const isToiletDoor = tx >= 7 && tx <= 9;
        const isPantryDoor = tx >= 14 && tx <= 16;
        row.push(isToiletDoor || isPantryDoor ? 'doorway' : 'wall_face');
        continue;
      }

      // Partition 4: tz === 10 separating Server from Elevator (tx 20..30)
      if (tz === 10 && tx >= 20 && tx <= 30) {
        const isDoor = tx >= 23 && tx <= 26;
        row.push(isDoor ? 'doorway' : 'wall_face');
        continue;
      }

      // Room Floor Assignments
      if (tz < 7 && tx < 11) {
        row.push('floor_toilet');
      } else if (tz < 7 && tx >= 12 && tx < 19) {
        const inRug = tx >= 14 && tx <= 16 && tz >= 4 && tz <= 5;
        if (inRug) {
          row.push('floor_rug');
        } else {
          row.push((tx + tz) % 2 === 0 ? 'floor_pantry_a' : 'floor_pantry_b');
        }
      } else if (tz < 10 && tx >= 20) {
        row.push('floor_server');
      } else if (tz >= 11 && tx >= 20) {
        const isHazard = tz === 14 && tx >= 24 && tx <= 26;
        row.push(isHazard ? 'floor_hazard' : 'floor_lobby');
      } else {
        row.push((tx + tz) % 2 === 0 ? 'floor_cubicle_a' : 'floor_cubicle_b');
      }
    }
    grid.push(row);
  }
  return grid;
}

export function getTileAt(tx: number, tz: number): TileKind {
  if (tx < 0 || tx >= TILE_COLS || tz < 0 || tz >= TILE_ROWS) {
    return 'wall_top';
  }
  return GRID[tz]![tx]!;
}

export function isSolidTile(tx: number, tz: number): boolean {
  const k = getTileAt(tx, tz);
  return k === 'wall_top' || k === 'wall_face';
}

export function worldToTile(pos: Vec2): { tx: number; tz: number } {
  const tx = Math.max(0, Math.min(TILE_COLS - 1, Math.floor(pos.x - OFFICE_BOUNDS.minX)));
  const tz = Math.max(0, Math.min(TILE_ROWS - 1, Math.floor(pos.z - OFFICE_BOUNDS.minZ)));
  return { tx, tz };
}

function collidesAt(x: number, z: number, radius: number): boolean {
  const minTx = Math.floor(x - radius - OFFICE_BOUNDS.minX);
  const maxTx = Math.floor(x + radius - OFFICE_BOUNDS.minX);
  const minTz = Math.floor(z - radius - OFFICE_BOUNDS.minZ);
  const maxTz = Math.floor(z + radius - OFFICE_BOUNDS.minZ);

  for (let tz = minTz; tz <= maxTz; tz++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      if (isSolidTile(tx, tz)) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Resolves circle-vs-tilemap movement with clean X/Z wall sliding and sub-stepping
 * so actors never tunnel through 1-tile partition walls on fast slips or large steps.
 */
export function resolveTileMovement(from: Vec2, to: Vec2, radius = 0.28): Vec2 {
  const targetX = Math.max(OFFICE_BOUNDS.minX + 1.0, Math.min(OFFICE_BOUNDS.maxX - 1.0, to.x));
  const targetZ = Math.max(OFFICE_BOUNDS.minZ + 1.8, Math.min(OFFICE_BOUNDS.maxZ - 1.0, to.z));

  const dx = targetX - from.x;
  const dz = targetZ - from.z;
  const dist = Math.hypot(dx, dz);
  const steps = Math.max(1, Math.ceil(dist / 0.35));

  let curX = from.x;
  let curZ = from.z;
  const stepX = dx / steps;
  const stepZ = dz / steps;

  for (let i = 0; i < steps; i++) {
    const tryX = curX + stepX;
    if (!collidesAt(tryX, curZ, radius)) {
      curX = tryX;
    }
    const tryZ = curZ + stepZ;
    if (!collidesAt(curX, tryZ, radius)) {
      curZ = tryZ;
    }
  }

  return { x: curX, z: curZ };
}

export function getRoomForPoint(p: Vec2): RoomId {
  const { tx, tz } = worldToTile(p);
  if (tz <= 7 && tx < 11) return 'toilet';
  if (tz <= 7 && tx >= 11 && tx < 19) return 'pantry';
  if (tx >= 19 && tz <= 10) return 'server';
  if (tx >= 19 && tz > 10) return 'elevator';
  return 'cubicles';
}

const ROOM_PORTALS: Record<RoomId, Array<{ to: RoomId; via: Vec2 }>> = {
  toilet: [{ to: 'cubicles', via: { x: -8.0, z: -3.5 } }],
  pantry: [{ to: 'cubicles', via: { x: -0.5, z: -3.5 } }],
  cubicles: [
    { to: 'toilet', via: { x: -8.0, z: -3.5 } },
    { to: 'pantry', via: { x: -0.5, z: -3.5 } },
    { to: 'server', via: { x: 3.5, z: -2.0 } },
    { to: 'elevator', via: { x: 3.5, z: 4.0 } },
  ],
  server: [
    { to: 'cubicles', via: { x: 3.5, z: -2.0 } },
    { to: 'elevator', via: { x: 9.0, z: -0.5 } },
  ],
  elevator: [
    { to: 'cubicles', via: { x: 3.5, z: 4.0 } },
    { to: 'server', via: { x: 9.0, z: -0.5 } },
  ],
};

/**
 * Returns the intermediate doorway waypoint when navigating between separate rooms,
 * or the target directly when already in the same room.
 */
export function steerAroundWalls(from: Vec2, target: Vec2): Vec2 {
  const fromRoom = getRoomForPoint(from);
  const toRoom = getRoomForPoint(target);
  if (fromRoom === toRoom) return target;

  // BFS on the 5-room portal graph
  const queue: Array<{ room: RoomId; firstPortal: Vec2 | null }> = [
    { room: fromRoom, firstPortal: null },
  ];
  const visited = new Set<RoomId>([fromRoom]);

  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const edge of ROOM_PORTALS[cur.room]) {
      const nextFirst = cur.firstPortal ?? edge.via;
      if (edge.to === toRoom) {
        // Once close to the doorway center, aim into the room slightly past doorway
        if (distance(from, nextFirst) < 0.9) {
          return target;
        }
        return nextFirst;
      }
      if (!visited.has(edge.to)) {
        visited.add(edge.to);
        queue.push({ room: edge.to, firstPortal: nextFirst });
      }
    }
  }

  return target;
}
