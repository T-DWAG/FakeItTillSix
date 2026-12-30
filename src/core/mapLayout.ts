import type { SceneObjectKind, Vec2 } from './types.ts';

export interface MapZoneBounds {
  id:
    | 'zone_boss'
    | 'zone_meeting'
    | 'zone_pantry'
    | 'zone_restroom'
    | 'zone_corridor'
    | 'zone_cubicles'
    | 'zone_tech'
    | 'zone_elevator';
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
  variant?: string;
  position: Vec2;
  radius: number;
  initialState: string;
  capacity?: number;
}

/**
 * 40x21 realistic 6-zone corporate floorplan (tx = floor(x + 20), tz = floor(z + 10.5)).
 * Central corridor sits along z in [-2.5, 0.5] so { x: 0, z: 0 } is cleanly walkable.
 */
export const OFFICE_BOUNDS = {
  minX: -20,
  maxX: 20,
  minZ: -10.5,
  maxZ: 10.5,
} as const;

export const OFFICE_ZONES: readonly MapZoneBounds[] = [
  {
    id: 'zone_boss',
    name: '老板独立办公室',
    minX: -19,
    maxX: -10,
    minZ: -9.5,
    maxZ: -3.5,
    floorColor: '#7c5338',
  },
  {
    id: 'zone_meeting',
    name: '1 · 会议室',
    minX: -9,
    maxX: 1,
    minZ: -9.5,
    maxZ: -3.5,
    floorColor: '#3b5169',
  },
  {
    id: 'zone_pantry',
    name: '6 · 茶水间',
    minX: 2,
    maxX: 12,
    minZ: -9.5,
    maxZ: -3.5,
    floorColor: '#d9a066',
  },
  {
    id: 'zone_restroom',
    name: '洗手间',
    minX: 13,
    maxX: 19,
    minZ: -9.5,
    maxZ: -3.5,
    floorColor: '#a5e3eb',
  },
  {
    id: 'zone_corridor',
    name: '5 · 楼道 → 通往电梯',
    minX: -19,
    maxX: 19,
    minZ: -2.5,
    maxZ: 0.5,
    floorColor: '#cbd5e1',
  },
  {
    id: 'zone_cubicles',
    name: '4 · 员工成排工位区',
    minX: -19,
    maxX: 1,
    minZ: 0.5,
    maxZ: 9.5,
    floorColor: '#d8c5a8',
  },
  {
    id: 'zone_tech',
    name: '2 · 办公区（AI 算力 & 协作）',
    minX: 2,
    maxX: 11,
    minZ: 0.5,
    maxZ: 9.5,
    floorColor: '#264653',
  },
  {
    id: 'zone_elevator',
    name: '18:00 电梯大堂',
    minX: 12,
    maxX: 19,
    minZ: 0.5,
    maxZ: 9.5,
    floorColor: '#e2e8f0',
  },
];

export const SCENE_OBJECT_BLUEPRINTS: readonly SceneObjectBlueprint[] = [
  // ---- 4. 员工成排工位区: 2 tight rows x 5 varied desks = 10 workstations ----
  { id: 'desk_1', kind: 'workstation', variant: 'desk_coder', label: 'A1 双屏码农工位', position: { x: -13.0, z: 3.1 }, radius: 1.55, initialState: 'idle' },
  { id: 'desk_2', kind: 'workstation', variant: 'desk_overworked', label: 'A2 加班纸山工位', position: { x: -11.15, z: 3.1 }, radius: 1.55, initialState: 'idle' },
  { id: 'desk_3', kind: 'workstation', variant: 'desk_cozy', label: 'A3 多肉摸鱼工位', position: { x: -9.3, z: 3.1 }, radius: 1.55, initialState: 'idle' },
  { id: 'desk_4', kind: 'workstation', variant: 'desk_coder', label: 'A4 运维工位', position: { x: -7.45, z: 3.1 }, radius: 1.55, initialState: 'idle' },
  { id: 'desk_5', kind: 'workstation', variant: 'desk_overworked', label: 'A5 需求文档工位', position: { x: -5.6, z: 3.1 }, radius: 1.55, initialState: 'idle' },

  { id: 'desk_6', kind: 'workstation', variant: 'desk_cozy', label: 'B1 摸鱼工位', position: { x: -13.0, z: 7.2 }, radius: 1.55, initialState: 'idle' },
  { id: 'desk_7', kind: 'workstation', variant: 'desk_coder', label: 'B2 前端工位', position: { x: -11.15, z: 7.2 }, radius: 1.55, initialState: 'idle' },
  { id: 'desk_8', kind: 'workstation', variant: 'desk_overworked', label: 'B3 救急改Bug位', position: { x: -9.3, z: 7.2 }, radius: 1.55, initialState: 'idle' },
  { id: 'desk_9', kind: 'workstation', variant: 'desk_cozy', label: 'B4 策划工位', position: { x: -7.45, z: 7.2 }, radius: 1.55, initialState: 'idle' },
  { id: 'desk_10', kind: 'workstation', variant: 'desk_coder', label: 'B5 测试工位', position: { x: -5.6, z: 7.2 }, radius: 1.55, initialState: 'idle' },

  { id: 'printer_1', kind: 'printer', label: '卡纸打印机', position: { x: -17.6, z: 4.6 }, radius: 1.9, initialState: 'ready' },
  { id: 'trash_cubicle', kind: 'trash_bin', label: '工位废纸篓', position: { x: -3.8, z: 3.3 }, radius: 1.7, initialState: 'ready' },

  // ---- 3. 老板独立办公室 ----
  { id: 'boss_desk_1', kind: 'boss_desk', label: '老板大班台', position: { x: -14.6, z: -5.7 }, radius: 2.0, initialState: 'ready' },
  { id: 'sofa_boss', kind: 'sofa', variant: 'leather_sofa', label: '老板真皮沙发', position: { x: -17.4, z: -4.6 }, radius: 1.9, initialState: 'idle' },

  // ---- 1. 会议室 ----
  { id: 'conference_1', kind: 'conference_table', label: '会议室 6 人长桌', position: { x: -4.4, z: -5.3 }, radius: 2.3, initialState: 'ready' },
  { id: 'meeting_board_1', kind: 'meeting_board', label: 'KPI 画大饼白板', position: { x: -0.8, z: -7.0 }, radius: 2.0, initialState: 'ready' },

  // ---- 6. 茶水间 ----
  { id: 'fridge_1', kind: 'fridge', label: '茶水间复古冰箱', position: { x: 3.2, z: -7.3 }, radius: 1.8, initialState: 'ready' },
  { id: 'coffee_1', kind: 'coffee_machine', label: '茶水间咖啡吧台', position: { x: 5.0, z: -7.3 }, radius: 1.9, initialState: 'ready' },
  { id: 'microwave_1', kind: 'microwave', label: '螺蛳粉微波炉', position: { x: 7.3, z: -7.3 }, radius: 1.9, initialState: 'ready' },
  { id: 'water_cooler_1', kind: 'water_cooler', label: '八卦饮水机', position: { x: 3.0, z: -4.3 }, radius: 1.9, initialState: 'ready' },
  { id: 'trash_pantry', kind: 'trash_bin', label: '茶水间废纸篓', position: { x: 4.2, z: -4.3 }, radius: 1.7, initialState: 'ready' },

  // ---- 洗手间 ----
  { id: 'toilet_1', kind: 'toilet_stall', label: '1 号摸鱼隔间', position: { x: 13.9, z: -7.2 }, radius: 1.9, initialState: 'open' },
  { id: 'toilet_2', kind: 'toilet_stall', label: '2 号带薪隔间', position: { x: 15.5, z: -7.2 }, radius: 1.9, initialState: 'open' },

  // ---- 2. 办公区（AI 算力 & 协作） ----
  { id: 'breaker_1', kind: 'power_breaker', label: '机房总电闸', position: { x: 7.6, z: 1.6 }, radius: 2.0, initialState: 'ready' },
  { id: 'pro_desk_1', kind: 'pro_desk', label: 'Pro 黄金算力位', position: { x: 9.3, z: 3.0 }, radius: 2.0, initialState: 'available' },
  { id: 'sofa_tech', kind: 'sofa', variant: 'fabric_sofa', label: '协作区摸鱼沙发', position: { x: 4.0, z: 8.2 }, radius: 1.9, initialState: 'idle' },

  // ---- 5. 楼道 → 电梯大堂 ----
  { id: 'extinguisher_1', kind: 'fire_extinguisher', label: '楼道干粉灭火器', position: { x: 11.2, z: -1.6 }, radius: 2.0, initialState: 'ready' },
  { id: 'elevator_1', kind: 'elevator', label: '下班电梯', position: { x: 15.5, z: 1.0 }, radius: 2.8, initialState: 'closed', capacity: 3 },
  { id: 'sofa_lobby', kind: 'sofa', variant: 'fabric_sofa', label: '电梯厅候梯沙发', position: { x: 15.6, z: 7.5 }, radius: 1.9, initialState: 'idle' },
];

export const WORKER_SPAWN_POINTS: readonly Vec2[] = [
  { x: -9.3, z: 4.9 },
  { x: -14.8, z: 4.9 },
  { x: -4.2, z: 5.2 },
  { x: 6.2, z: 5.6 },
];

export const BOSS_PATROL_WAYPOINTS: readonly Vec2[] = [
  { x: -13.0, z: -5.0 },
  { x: -12.5, z: -1.0 },
  { x: 10.5, z: -1.0 },
  { x: -9.3, z: 5.0 },
  { x: 6.8, z: -5.0 },
  { x: 15.2, z: 4.4 },
];

export const ITEM_SPAWN_PADS: readonly Vec2[] = [
  { x: -15.8, z: 1.2 },
  { x: -7.5, z: 5.2 },
  { x: -12.8, z: -4.8 },
  { x: -3.2, z: -4.6 },
  { x: 6.2, z: -4.6 },
  { x: 16.5, z: -5.2 },
  { x: 6.0, z: 3.4 },
  { x: 14.2, z: 5.2 },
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
    z: Math.max(OFFICE_BOUNDS.minZ + margin, Math.min(OFFICE_BOUNDS.maxZ - margin, p.z)),
  };
}
