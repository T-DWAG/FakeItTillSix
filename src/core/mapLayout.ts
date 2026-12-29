import type { SceneObjectKind, Vec2 } from './types.ts';

export interface MapZoneBounds {
  id: 'zone_cubicles' | 'zone_toilet' | 'zone_pantry' | 'zone_server' | 'zone_elevator';
  name: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  floorColor: string;
}

export interface SceneObjectBlueprint {
  id: string;
  kind: SceneObjectKind;
  label: string;
  position: Vec2;
  radius: number;
  initialState: string;
  capacity?: number;
}

export const OFFICE_BOUNDS = {
  minX: -10,
  maxX: 10,
  minZ: -7,
  maxZ: 7
} as const;

export const OFFICE_ZONES: readonly MapZoneBounds[] = [
  {
    id: 'zone_toilet',
    name: '1 号摸鱼厕所',
    minX: -10,
    maxX: -3.2,
    minZ: -7,
    maxZ: -1.8,
    floorColor: '#bae6fd'
  },
  {
    id: 'zone_pantry',
    name: '茶水间',
    minX: -3.2,
    maxX: 2.2,
    minZ: -7,
    maxZ: -1.5,
    floorColor: '#fef3c7'
  },
  {
    id: 'zone_server',
    name: '共享算力机房',
    minX: 2.2,
    maxX: 10,
    minZ: -7,
    maxZ: 0.2,
    floorColor: '#dcfce7'
  },
  {
    id: 'zone_cubicles',
    name: '工位赶工区',
    minX: -10,
    maxX: 2.2,
    minZ: -1.8,
    maxZ: 7,
    floorColor: '#e2e8f0'
  },
  {
    id: 'zone_elevator',
    name: '18:00 电梯大堂',
    minX: 2.2,
    maxX: 10,
    minZ: 0.2,
    maxZ: 7,
    floorColor: '#fee2e2'
  }
];

export const SCENE_OBJECT_BLUEPRINTS: readonly SceneObjectBlueprint[] = [
  { id: 'desk_1', kind: 'workstation', label: 'A1 工位', position: { x: -7.2, z: 0.8 }, radius: 1.6, initialState: 'idle' },
  { id: 'desk_2', kind: 'workstation', label: 'A2 工位', position: { x: -7.6, z: 4.4 }, radius: 1.6, initialState: 'idle' },
  { id: 'desk_3', kind: 'workstation', label: 'B1 工位', position: { x: -3.0, z: 4.2 }, radius: 1.6, initialState: 'idle' },
  { id: 'desk_4', kind: 'workstation', label: 'B2 工位', position: { x: -0.2, z: 4.2 }, radius: 1.6, initialState: 'idle' },
  { id: 'toilet_1', kind: 'toilet_stall', label: '1 号摸鱼隔间', position: { x: -5.2, z: -4.4 }, radius: 1.8, initialState: 'open' },
  { id: 'coffee_1', kind: 'coffee_machine', label: '茶水间咖啡机', position: { x: -1.4, z: -4.8 }, radius: 1.6, initialState: 'ready' },
  { id: 'pro_desk_1', kind: 'pro_desk', label: 'Pro 黄金算力位', position: { x: 6.4, z: -2.6 }, radius: 1.8, initialState: 'available' },
  { id: 'elevator_1', kind: 'elevator', label: '下班电梯', position: { x: 5.6, z: 2.6 }, radius: 2.3, initialState: 'closed', capacity: 3 }
];

export const WORKER_SPAWN_POINTS: readonly Vec2[] = [
  { x: -7.4, z: 2.6 },
  { x: -4.2, z: 2.6 },
  { x: -1.4, z: 1.8 },
  { x: 4.2, z: 4.4 }
];

export const BOSS_PATROL_WAYPOINTS: readonly Vec2[] = [
  { x: -0.8, z: -4.2 },
  { x: -5.4, z: -2.8 },
  { x: -5.6, z: 1.6 },
  { x: 4.8, z: 3.8 },
  { x: 5.2, z: -2.6 }
];

export const ITEM_SPAWN_PADS: readonly Vec2[] = [
  { x: -5.2, z: -2.8 },
  { x: 0.0, z: -3.6 },
  { x: 4.4, z: -2.8 },
  { x: 7.6, z: -0.8 },
  { x: -8.2, z: 0.2 },
  { x: -4.6, z: 5.4 },
  { x: 0.8, z: 5.4 },
  { x: 7.4, z: 4.8 }
];

export function distanceSq(a: Vec2, b: Vec2): number {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return dx * dx + dz * dz;
}

export function distance(a: Vec2, b: Vec2): number {
  return Math.sqrt(distanceSq(a, b));
}

export function clampToOffice(p: Vec2, margin = 0.6): Vec2 {
  return {
    x: Math.max(OFFICE_BOUNDS.minX + margin, Math.min(OFFICE_BOUNDS.maxX - margin, p.x)),
    z: Math.max(OFFICE_BOUNDS.minZ + margin, Math.min(OFFICE_BOUNDS.maxZ - margin, p.z))
  };
}
