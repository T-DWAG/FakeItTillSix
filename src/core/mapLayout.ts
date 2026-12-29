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
  minX: -16,
  maxX: 16,
  minZ: -11,
  maxZ: 11
} as const;

export const OFFICE_ZONES: readonly MapZoneBounds[] = [
  {
    id: 'zone_toilet',
    name: '双隔间摸鱼厕所',
    minX: -16,
    maxX: -4.5,
    minZ: -11,
    maxZ: -2.8,
    floorColor: '#bae6fd'
  },
  {
    id: 'zone_pantry',
    name: '茶水间与饮水机',
    minX: -4.5,
    maxX: 3.5,
    minZ: -11,
    maxZ: -2.4,
    floorColor: '#fef3c7'
  },
  {
    id: 'zone_server',
    name: '共享算力机房',
    minX: 3.5,
    maxX: 16,
    minZ: -11,
    maxZ: 0.4,
    floorColor: '#dcfce7'
  },
  {
    id: 'zone_cubicles',
    name: '开放工位赶工区',
    minX: -16,
    maxX: 3.5,
    minZ: -2.8,
    maxZ: 11,
    floorColor: '#e2e8f0'
  },
  {
    id: 'zone_elevator',
    name: '18:00 电梯大堂',
    minX: 3.5,
    maxX: 16,
    minZ: 0.4,
    maxZ: 11,
    floorColor: '#fee2e2'
  }
];

export const SCENE_OBJECT_BLUEPRINTS: readonly SceneObjectBlueprint[] = [
  { id: 'desk_1', kind: 'workstation', label: 'A1 工位', position: { x: -11.8, z: 1.8 }, radius: 1.9, initialState: 'idle' },
  { id: 'desk_2', kind: 'workstation', label: 'A2 工位', position: { x: -12.2, z: 6.8 }, radius: 1.9, initialState: 'idle' },
  { id: 'desk_3', kind: 'workstation', label: 'B1 工位', position: { x: -4.8, z: 6.6 }, radius: 1.9, initialState: 'idle' },
  { id: 'desk_4', kind: 'workstation', label: 'B2 工位', position: { x: -0.4, z: 6.6 }, radius: 1.9, initialState: 'idle' },
  { id: 'toilet_1', kind: 'toilet_stall', label: '1 号摸鱼隔间', position: { x: -11.0, z: -7.2 }, radius: 2.1, initialState: 'open' },
  { id: 'toilet_2', kind: 'toilet_stall', label: '2 号带薪隔间', position: { x: -6.4, z: -7.2 }, radius: 2.1, initialState: 'open' },
  { id: 'coffee_1', kind: 'coffee_machine', label: '茶水间咖啡机', position: { x: -1.8, z: -7.8 }, radius: 1.9, initialState: 'ready' },
  { id: 'water_cooler_1', kind: 'water_cooler', label: '八卦饮水机', position: { x: -2.6, z: -2.6 }, radius: 2.0, initialState: 'ready' },
  { id: 'printer_1', kind: 'printer', label: '卡纸打印机', position: { x: -8.4, z: -0.6 }, radius: 2.0, initialState: 'ready' },
  { id: 'pro_desk_1', kind: 'pro_desk', label: 'Pro 黄金算力位', position: { x: 11.2, z: -4.8 }, radius: 2.1, initialState: 'available' },
  { id: 'breaker_1', kind: 'power_breaker', label: '机房总电闸', position: { x: 13.6, z: -2.6 }, radius: 2.1, initialState: 'ready' },
  { id: 'meeting_board_1', kind: 'meeting_board', label: 'KPI 画大饼白板', position: { x: 6.0, z: 3.4 }, radius: 2.1, initialState: 'ready' },
  { id: 'elevator_1', kind: 'elevator', label: '下班电梯', position: { x: 9.2, z: 4.6 }, radius: 2.8, initialState: 'closed', capacity: 3 }
];

export const WORKER_SPAWN_POINTS: readonly Vec2[] = [
  { x: -9.6, z: 4.0 },
  { x: -4.8, z: 3.4 },
  { x: -2.0, z: 2.6 },
  { x: 6.8, z: 6.8 }
];

export const BOSS_PATROL_WAYPOINTS: readonly Vec2[] = [
  { x: -1.4, z: -6.8 },
  { x: -9.0, z: -4.2 },
  { x: -9.2, z: 2.8 },
  { x: 8.6, z: 6.0 },
  { x: 8.6, z: -4.4 }
];

export const ITEM_SPAWN_PADS: readonly Vec2[] = [
  { x: -8.8, z: -4.4 },
  { x: 0.4, z: -6.0 },
  { x: 7.4, z: -4.4 },
  { x: 11.4, z: -1.2 },
  { x: -12.6, z: 0.2 },
  { x: -6.8, z: 8.4 },
  { x: 1.6, z: 8.4 },
  { x: 11.4, z: 7.6 }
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
