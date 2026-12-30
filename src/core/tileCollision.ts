import { OFFICE_BOUNDS, distance } from './mapLayout.ts';
import type { Vec2 } from './types.ts';

/**
 * Pure 40x21 6-zone realistic office tilemap geometry & AABB wall-sliding collision.
 * Maps world x in [-20, 20) -> tx in [0, 39], z in [-10.5, 10.5) -> tz in [0, 20].
 */

export const TILE_COLS = 40;
export const TILE_ROWS = 21;

export type TileKind =
  | 'wall_cap'
  | 'wall_drywall'
  | 'wall_restroom'
  | 'wall_server'
  | 'walnut_boss'
  | 'carpet_meeting'
  | 'parquet_pantry'
  | 'woven_rug'
  | 'bath_floor'
  | 'marble_lobby'
  | 'hazard_stripe'
  | 'server_floor'
  | 'carpet_main'
  | 'carpet_walk'
  | 'doorway';

export type RoomId =
  | 'boss_office'
  | 'meeting_room'
  | 'pantry'
  | 'restroom'
  | 'corridor'
  | 'cubicles'
  | 'tech_office'
  | 'elevator';

const GRID: TileKind[][] = buildTileGrid();

function buildTileGrid(): TileKind[][] {
  const grid: TileKind[][] = [];
  for (let tz = 0; tz < TILE_ROWS; tz++) {
    const row: TileKind[] = [];
    for (let tx = 0; tx < TILE_COLS; tx++) {
      if (tz === 0 || tz === TILE_ROWS - 1 || tx === 0 || tx === TILE_COLS - 1) {
        row.push('wall_cap');
        continue;
      }

      if (tz === 1) {
        if (tx === 10 || tx === 21 || tx === 32) {
          row.push('wall_cap');
        } else if (tx >= 33) {
          row.push('wall_restroom');
        } else {
          row.push('wall_drywall');
        }
        continue;
      }

      if ((tx === 10 || tx === 21 || tx === 32) && tz <= 7) {
        row.push('wall_cap');
        continue;
      }

      if (tz === 7) {
        const isBossDoor = tx === 7;
        const isMeetingDoor = tx === 14 || tx === 15;
        const isPantryDoor = tx === 25 || tx === 26;
        const isRestroomDoor = tx === 36 || tx === 37;
        if (isBossDoor || isMeetingDoor || isPantryDoor || isRestroomDoor) {
          row.push('doorway');
        } else {
          row.push(tx >= 33 ? 'wall_cap' : 'wall_drywall');
        }
        continue;
      }

      if ((tx === 21 || tx === 31) && tz >= 11) {
        if (tz >= 14 && tz <= 16) {
          row.push('doorway');
        } else {
          row.push('wall_cap');
        }
        continue;
      }

      if (tz >= 2 && tz <= 6 && tx >= 1 && tx <= 9) {
        row.push(tx >= 2 && tx <= 3 && tz >= 5 && tz <= 6 ? 'woven_rug' : 'walnut_boss');
      } else if (tz >= 2 && tz <= 6 && tx >= 11 && tx <= 20) {
        row.push('carpet_meeting');
      } else if (tz >= 2 && tz <= 6 && tx >= 22 && tx <= 31) {
        row.push(tx >= 28 && tx <= 30 && tz >= 4 && tz <= 5 ? 'woven_rug' : 'parquet_pantry');
      } else if (tz >= 2 && tz <= 6 && tx >= 33 && tx <= 38) {
        row.push('bath_floor');
      } else if (tz >= 8 && tz <= 10) {
        row.push('marble_lobby');
      } else if (tx >= 32 && tz >= 11) {
        const isHazard = tx >= 34 && tx <= 36 && (tz === 12 || tz === 13);
        row.push(isHazard ? 'hazard_stripe' : 'marble_lobby');
      } else if (tx >= 22 && tx <= 30 && tz >= 11) {
        row.push(tz <= 14 ? 'server_floor' : 'carpet_walk');
      } else {
        const isAisle = tz === 11 || tz === 15 || tz === 19 || tx === 1 || tx === 4 || tx === 5 || tx >= 19;
        row.push(isAisle ? 'carpet_walk' : 'carpet_main');
      }
    }
    grid.push(row);
  }
  return grid;
}

export function getTileAt(tx: number, tz: number): TileKind {
  if (tx < 0 || tx >= TILE_COLS || tz < 0 || tz >= TILE_ROWS) {
    return 'wall_cap';
  }
  return GRID[tz]![tx]!;
}

export function isSolidTile(tx: number, tz: number): boolean {
  const k = getTileAt(tx, tz);
  return k === 'wall_cap' || k === 'wall_drywall' || k === 'wall_restroom' || k === 'wall_server';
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
  if (tz <= 7) {
    if (tx <= 10) return 'boss_office';
    if (tx <= 21) return 'meeting_room';
    if (tx <= 32) return 'pantry';
    return 'restroom';
  }
  if (tz <= 10) return 'corridor';
  if (tx <= 21) return 'cubicles';
  if (tx <= 31) return 'tech_office';
  return 'elevator';
}

const ROOM_PORTALS: Record<RoomId, Array<{ to: RoomId; via: Vec2 }>> = {
  boss_office: [{ to: 'corridor', via: { x: -12.5, z: -3.0 } }],
  meeting_room: [{ to: 'corridor', via: { x: -5.0, z: -3.0 } }],
  pantry: [{ to: 'corridor', via: { x: 6.0, z: -3.0 } }],
  restroom: [{ to: 'corridor', via: { x: 17.0, z: -3.0 } }],
  corridor: [
    { to: 'boss_office', via: { x: -12.5, z: -3.0 } },
    { to: 'meeting_room', via: { x: -5.0, z: -3.0 } },
    { to: 'pantry', via: { x: 6.0, z: -3.0 } },
    { to: 'restroom', via: { x: 17.0, z: -3.0 } },
    { to: 'cubicles', via: { x: -9.5, z: 0.2 } },
    { to: 'tech_office', via: { x: 6.0, z: 0.2 } },
    { to: 'elevator', via: { x: 15.5, z: 0.2 } },
  ],
  cubicles: [
    { to: 'corridor', via: { x: -9.5, z: -0.6 } },
    { to: 'tech_office', via: { x: 1.5, z: 5.0 } },
  ],
  tech_office: [
    { to: 'corridor', via: { x: 6.0, z: -0.6 } },
    { to: 'cubicles', via: { x: 1.5, z: 5.0 } },
    { to: 'elevator', via: { x: 11.5, z: 5.0 } },
  ],
  elevator: [
    { to: 'corridor', via: { x: 15.5, z: -0.6 } },
    { to: 'tech_office', via: { x: 11.5, z: 5.0 } },
  ],
};

export function steerAroundWalls(from: Vec2, target: Vec2): Vec2 {
  const fromRoom = getRoomForPoint(from);
  const toRoom = getRoomForPoint(target);
  if (fromRoom === toRoom) return target;

  const queue: Array<{ room: RoomId; firstPortal: Vec2 | null }> = [
    { room: fromRoom, firstPortal: null },
  ];
  const visited = new Set<RoomId>([fromRoom]);

  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const edge of ROOM_PORTALS[cur.room]) {
      const nextFirst = cur.firstPortal ?? edge.via;
      if (edge.to === toRoom) {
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
