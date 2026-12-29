import type { TileKind } from '../core/tileCollision.ts';
import { PAL, compilePixelMatrix, type PixelLegend } from './palette.ts';

/**
 * Pre-compiled 16x16 pixel-art tilemap tiles and multi-frame pixel-art office furniture.
 * Enforces strictly uniform pixel density across walls, floors, and interactive props.
 */

const TILE_LEGEND: PixelLegend = {
  K: PAL.K,
  V: PAL.V,
  W: PAL.W,
  c: PAL.C1,
  C: PAL.C2,
  d: PAL.C3,
  b: PAL.B1,
  B: PAL.B2,
  D: PAL.B3,
  y: PAL.Y1,
  Y: PAL.Y2,
  g: PAL.Y3,
  o: PAL.O1,
  O: PAL.O2,
  m: PAL.O3,
  t: PAL.T1,
  T: PAL.T2,
  q: PAL.T3,
  Q: PAL.T4,
  e: PAL.G1,
  E: PAL.G2,
  f: PAL.G3,
  r: PAL.R1,
  R: PAL.R2,
  h: PAL.R3,
  s: PAL.S1,
  S: PAL.S2,
  n: PAL.S3,
  N: PAL.S4,
};

function makeSolidTileMatrix(fillA: string, fillB: string, accent?: string): string[] {
  const rows: string[] = [];
  for (let y = 0; y < 16; y++) {
    let line = '';
    for (let x = 0; x < 16; x++) {
      if (y === 0 || x === 0) {
        line += fillB;
      } else if (accent && x === 12 && y === 4) {
        line += accent;
      } else {
        line += fillA;
      }
    }
    rows.push(line);
  }
  return rows;
}

const TILE_MATRICES: Record<TileKind, string[]> = {
  wall_top: [
    'KKKKKKKKKKKKKKKK',
    'KnnnnnnnnnnnnnnK',
    'KnNNNNNNNNNNNNnK',
    'KnNNNNNNNNNNNNnK',
    'KnNNNNNNNNNNNNnK',
    'KnNNNNNNNNNNNNnK',
    'KnNNNNNNNNNNNNnK',
    'KnNNNNNNNNNNNNnK',
    'KnNNNNNNNNNNNNnK',
    'KnNNNNNNNNNNNNnK',
    'KnNNNNNNNNNNNNnK',
    'KnNNNNNNNNNNNNnK',
    'KnNNNNNNNNNNNNnK',
    'KnNNNNNNNNNNNNnK',
    'KSSSSSSSSSSSSSSK',
    'KKKKKKKKKKKKKKKK',
  ],
  wall_face: [
    'KKKKKKKKKKKKKKKK',
    'cccccccccccccccc',
    'cccccccccccccccc',
    'cccccccccccccccc',
    'CCCCCCCCCCCCCCCC',
    'CCCCCCCCCCCCCCCC',
    'CCCCCCCCCCCCCCCC',
    'CCCCCCCCCCCCCCCC',
    'CCCCCCCCCCCCCCCC',
    'dddddddddddddddd',
    'dddddddddddddddd',
    'dddddddddddddddd',
    'KKKKKKKKKKKKKKKK',
    'oooooooooooooooo',
    'OOOOOOOOOOOOOOOO',
    'KKKKKKKKKKKKKKKK',
  ],
  floor_toilet: [
    'BBBBBBBBBBBBBBBB',
    'BbbbbbbBBbbbbbbB',
    'BbbWbbbBBbbbbbbB',
    'BbbbbbbBBbbbbbbB',
    'BbbbbbbBBbbbbbbB',
    'BbbbbbbBBbbbbbbB',
    'BbbbbbbBBbbbbbbB',
    'BBBBBBBBBBBBBBBB',
    'BBBBBBBBBBBBBBBB',
    'BbbbbbbBBbbbbbbB',
    'BbbbbbbBBbbWbbbB',
    'BbbbbbbBBbbbbbbB',
    'BbbbbbbBBbbbbbbB',
    'BbbbbbbBBbbbbbbB',
    'BbbbbbbBBbbbbbbB',
    'BBBBBBBBBBBBBBBB',
  ],
  floor_pantry_a: makeSolidTileMatrix('y', 'Y', 'W'),
  floor_pantry_b: makeSolidTileMatrix('W', 'C'),
  floor_rug: [
    'OOOOOOOOOOOOOOOO',
    'OooooooooooooooO',
    'OoYYYYYYYYYYYYoO',
    'OoYmmmmmmmmmmYoO',
    'OoYmOOOOOOOOmYoO',
    'OoYmOooooooOmYoO',
    'OoYmOoYYYYoOmYoO',
    'OoYmOoYYYYoOmYoO',
    'OoYmOoYYYYoOmYoO',
    'OoYmOoYYYYoOmYoO',
    'OoYmOooooooOmYoO',
    'OoYmOOOOOOOOmYoO',
    'OoYmmmmmmmmmmYoO',
    'OoYYYYYYYYYYYYoO',
    'OooooooooooooooO',
    'OOOOOOOOOOOOOOOO',
  ],
  floor_server: [
    'KKKKKKKKKKKKKKKK',
    'KQQQQQQQQQQQQQQK',
    'KQqqqqqqqqqqqqQK',
    'KQqQQQQQQQQQQqQK',
    'KQqQQQtQQQQQQqQK',
    'KQqQQQQQQQQQQqQK',
    'KQqQQQQQQQQQQqQK',
    'KQqQQQQQQQQQQqQK',
    'KQqQQQQQQQQQQqQK',
    'KQqQQQQQQQQQQqQK',
    'KQqQQQQQQQQqQqQK',
    'KQqQQQQQQQQQQqQK',
    'KQqQQQQQQQQQQqQK',
    'KQqqqqqqqqqqqqQK',
    'KQQQQQQQQQQQQQQK',
    'KKKKKKKKKKKKKKKK',
  ],
  floor_cubicle_a: makeSolidTileMatrix('c', 'C'),
  floor_cubicle_b: makeSolidTileMatrix('C', 'd', 'c'),
  floor_lobby: [
    'SSSSSSSSSSSSSSSS',
    'SsssssssSssssssS',
    'SssWssssSssssssS',
    'SsssssssSssssssS',
    'SsssssssSssssssS',
    'SsssssssSssssssS',
    'SsssssssSssssssS',
    'SSSSSSSSSSSSSSSS',
    'SSSSSSSSSSSSSSSS',
    'SsssssssSssssssS',
    'SsssssssSssWsssS',
    'SsssssssSssssssS',
    'SsssssssSssssssS',
    'SsssssssSssssssS',
    'SsssssssSssssssS',
    'SSSSSSSSSSSSSSSS',
  ],
  floor_hazard: [
    'KKKKKKKKKKKKKKKK',
    'KYYKKKYYYKKKYYYK',
    'KYKKKYYYKKKYYYKK',
    'KKKKYYYKKKYYYKKK',
    'KKKYYYKKKYYYKKKY',
    'KKYYYKKKYYYKKKYY',
    'KYYYKKKYYYKKKYYY',
    'YYYKKKYYYKKKYYYK',
    'YYKKKYYYKKKYYYKK',
    'YKKKYYYKKKYYYKKK',
    'KKKYYYKKKYYYKKKY',
    'KKYYYKKKYYYKKKYY',
    'KYYYKKKYYYKKKYYY',
    'KYYKKKYYYKKKYYYK',
    'KYKKKYYYKKKYYYKK',
    'KKKKKKKKKKKKKKKK',
  ],
  doorway: makeSolidTileMatrix('C', 'd'),
};

export function getTileSprite(kind: TileKind): HTMLCanvasElement | null {
  return compilePixelMatrix(TILE_MATRICES[kind], TILE_LEGEND, 1, `tile_${kind}`);
}

// ---- PIXEL FURNITURE SPRITES ----

const WORKSTATION_FRAMES: readonly string[][] = [
  [
    '....KKKKKKKK....',
    '...KNNNNNNNNK...',
    '...KNtTTTTtNK...',
    '...KNTttttTNK...',
    '...KNNNNNNNNK...',
    '....KKKKKKKK....',
    'KKKKKKKKKKKKKKKK',
    'KoooooooooooooOK',
    'KoWsssssKooooORK',
    'KoKnnnnnKooooOmK',
    'KOOOOOOOOOOOOOOK',
    'KmmmmmmmmmmmmmmK',
    'KKKK.KKKKKK.KKKK',
    '....KNNNNNNK....',
    '....KNNNNNNK....',
    '.....KKKKKK.....',
  ],
  [
    '....KKKKKKKK....',
    '...KNNNNNNNNK...',
    '...KNTTTTttNK...',
    '...KNtGGGGtNK...',
    '...KNNNNNNNNK...',
    '....KKKKKKKK....',
    'KKKKKKKKKKKKKKKK',
    'KoooooooooooooOK',
    'KoWsssssKooooORK',
    'KoKnnnnnKooooOmK',
    'KOOOOOOOOOOOOOOK',
    'KmmmmmmmmmmmmmmK',
    'KKKK.KKKKKK.KKKK',
    '....KNNNNNNK....',
    '....KNNNNNNK....',
    '.....KKKKKK.....',
  ],
];

const TOILET_MATRICES = {
  open: [
    'KKKKKKKKKKKKKKKK',
    'KTttttttttttttTK',
    'KTtWWWWWWWWWWtTK',
    'KTtWKWWWWWWKWtTK',
    'KTtWKWWbbWWKWtTK',
    'KTtWKWWBBWWKWtTK',
    'KTtWKWWWWWWKWtTK',
    'KTtWKKKKKKKKWtTK',
    'KTtKKKKKKKKKKtTK',
    'KTttttttttttttTK',
    'KTTTTTTTTTTTTTTK',
    'KTTK........KTTK',
    'KKKK........KKKK',
  ],
  occupied: [
    'KKKKKKKKKKKKKKKK',
    'KTTTTTTTTTTTTTTK',
    'KTttttttttttttTK',
    'KTtRRRRRRRRRRtTK',
    'KTtRWWWWWWWWWRTK',
    'KTttttttttttttTK',
    'KTttttttttttttTK',
    'KTttttttttttYTK.',
    'KTTTTTTTTTTTTTTK',
    'KTTTTTTTTTTTTTTK',
    'KTTTTTTTTTTTTTTK',
    'KKKKKKKKKKKKKKKK',
    '................',
  ],
  locked: [
    'KKKKKKKKKKKKKKKK',
    'KTTTTTTTTTTTTTTK',
    'KTttKKKKKKKKttTK',
    'KTtKRRRRRRRRKtTK',
    'KTtKRKKKKKKRKtTK',
    'KTtKRRRRRRRRKtTK',
    'KTtKKKKKKKKKKtTK',
    'KTTTTTTTTTTTTTTK',
    'KTTTTTTTTTTTTTTK',
    'KKKKKKKKKKKKKKKK',
  ],
  fake_broken: [
    'KKKKKKKKKKKKKKKK',
    'KYYYYYYYYYYYYYYK',
    'KYyRRRRyyRRRRYyK',
    'KYyyRRRyyRRRyyYK',
    'KYyyyRRRRRRyyyYK',
    'KYyyyRRRRRRyyyYK',
    'KYyyRRRyyRRRyyYK',
    'KYyRRRRyyRRRRYyK',
    'KYYYYYYYYYYYYYYK',
    'KKKKKKKKKKKKKKKK',
  ],
} as const;

const COFFEE_FRAMES: readonly string[][] = [
  [
    '....WW....W.....',
    '.....WW..WW.....',
    '..KKKKKKKKKKKK..',
    '..KmmmmmmmmmmK..',
    '..KmSSSSSSSSmK..',
    '..KmSGGGGGGSmK..',
    '..KmSnnnnnnSmK..',
    '..KmmKKKKKKmmK..',
    '..KmmKWWWWKmmK..',
    '..KmmKmmmmKmmK..',
    '..KmmKKKKKKmmK..',
    '..KKKKKKKKKKKK..',
  ],
  [
    '...WW....WW.....',
    '....WW..W.......',
    '..KKKKKKKKKKKK..',
    '..KmmmmmmmmmmK..',
    '..KmSSSSSSSSmK..',
    '..KmSYYYYYYSmK..',
    '..KmSnnnnnnSmK..',
    '..KmmKKKKKKmmK..',
    '..KmmKWWWWKmmK..',
    '..KmmKmmmmKmmK..',
    '..KmmKKKKKKmmK..',
    '..KKKKKKKKKKKK..',
  ],
];

const WATER_COOLER_FRAMES: readonly string[][] = [
  [
    '.....KKKKKK.....',
    '....KBBBBBBK....',
    '....KBbWWbBK....',
    '....KBbbbbBK....',
    '....KBBBBBBK....',
    '...KKKKKKKKKK...',
    '...KWWWWWWWWK...',
    '...KWBBBBBBWK...',
    '...KWRWKKWBWK...',
    '...KWWWWWWWWK...',
    '...KSSSSSSSSK...',
    '...KKKKKKKKKK...',
  ],
  [
    '.....KKKKKK.....',
    '....KBBBBBBK....',
    '....KBBbWWBK....',
    '....KBbbbbBK....',
    '....KBBBBBBK....',
    '...KKKKKKKKKK...',
    '...KWWWWWWWWK...',
    '...KWbbbbbbWK...',
    '...KWRWKKWBWK...',
    '...KWWWWWWWWK...',
    '...KSSSSSSSSK...',
    '...KKKKKKKKKK...',
  ],
];

const PRINTER_FRAMES: readonly string[][] = [
  [
    '....KKKKKKKK....',
    '...KWWWWWWWWK...',
    '..KKKKKKKKKKKK..',
    '..KSSSSSSSSSSK..',
    '..KSGGSSSSSSSK..',
    '.KKKKKKKKKKKKKK.',
    '.KccccccccccKK.',
    '.KcKKKKKKKKcSK.',
    '.KSSSSSSSSSSSK.',
    '.KnnnKKKKnnnSK.',
    '.KKKKKKKKKKKKK.',
  ],
  [
    '....KKKKKKKK....',
    '...KWWWWWWWWK...',
    '..KKKKKKKKKKKK..',
    '..KSSSSSSSSSSK..',
    '..KSYYSSSSSSSK..',
    '.KKKKKKKKKKKKKK.',
    '.KccccccccccKK.',
    '.KcKWWWWWWKcSK.',
    '.KSSSSSSSSSSSK.',
    '.KnnnKKKKnnnSK.',
    '.KKKKKKKKKKKKK.',
  ],
];

const PRO_DESK_FRAMES: readonly string[][] = [
  [
    '..KKKKKKKKKKKKKK..',
    '.KYYYYYYYYYYYYYYK.',
    '.KYNNtGGGGtNNNNYK.',
    '.KYNNtGGGgtNNNNYK.',
    '.KYYYYYYYYYYYYYYK.',
    'KKKKKKKKKKKKKKKKKK',
    'KYYYYYYYYYYYYYYYYK',
    'KooooooooooooooooK',
    'KoWsssssKoooooooOK',
    'KOOOOOOOOOOOOOOOOO',
    'KKKKKKKKKKKKKKKKKK',
  ],
  [
    '..KKKKKKKKKKKKKK..',
    '.KRRRRRRRRRRRRRRK.',
    '.KRNNRRRRRRNNNNRK.',
    '.KRNNRRRRRRNNNNRK.',
    '.KRRRRRRRRRRRRRRK.',
    'KKKKKKKKKKKKKKKKKK',
    'KnnnnnnnnnnnnnnnnK',
    'KnSSSSSSSSSSSSSSnK',
    'KNNNNNNNNNNNNNNNNK',
    'KKKKKKKKKKKKKKKKKK',
  ],
];

const BREAKER_FRAMES: readonly string[][] = [
  [
    '..KKKKKKKKKK..',
    '.KYYYYYYYYYYK.',
    '.KYKKKKKKKKYK.',
    '.KYKSSSSSSKYK.',
    '.KYKSGGGGSKYK.',
    '.KYKSGKKGSKYK.',
    '.KYKSSSSSSKYK.',
    '.KYKKKKKKKKYK.',
    '.KSSSSSSSSSSK.',
    '..KKKKKKKKKK..',
  ],
  [
    '..KKKKKKKKKK..',
    '.KRRRRRRRRRRK.',
    '.KRKKKKKKKKRK.',
    '.KRKSSSSSSKRK.',
    '.KRKSRRRRSKRK.',
    '.KRKSRKKRSKRK.',
    '.KRKSSSSSSKRK.',
    '.KRKKKKKKKKRK.',
    '.KSSSSSSSSSSK.',
    '..KKKKKKKKKK..',
  ],
];

const BOARD_MATRIX: readonly string[] = [
  'KKKKKKKKKKKKKKKK',
  'KSSSSSSSSSSSSSSK',
  'KSWWWWWWWWWWWWKS',
  'KSWWKKKWWYYYWWKS',
  'KSWWRRRWYGGGYWKS',
  'KSWWKKKWYBBBYWKS',
  'KSWWWWWWWYYYWWSK',
  'KSWWWWWWWWWWWWKS',
  'KSSSSSSSSSSSSSSK',
  'KKKKKKKKKKKKKKKK',
  '..K..........K..',
  '.KKK........KKK.',
];

export function getFurnitureSprite(
  kind: string,
  state: string,
  frameIdx: number
): HTMLCanvasElement | null {
  const f = frameIdx % 2;
  switch (kind) {
    case 'workstation':
      return compilePixelMatrix(WORKSTATION_FRAMES[f]!, TILE_LEGEND, 1, `furn_desk_${f}`);
    case 'toilet_stall': {
      const key =
        state === 'locked'
          ? 'locked'
          : state === 'fake_broken'
            ? 'fake_broken'
            : state === 'occupied'
              ? 'occupied'
              : 'open';
      return compilePixelMatrix(TOILET_MATRICES[key], TILE_LEGEND, 1, `furn_toilet_${key}`);
    }
    case 'coffee_machine':
      return compilePixelMatrix(COFFEE_FRAMES[f]!, TILE_LEGEND, 1, `furn_coffee_${f}`);
    case 'water_cooler':
      return compilePixelMatrix(WATER_COOLER_FRAMES[f]!, TILE_LEGEND, 1, `furn_cooler_${f}`);
    case 'printer':
      return compilePixelMatrix(PRINTER_FRAMES[f]!, TILE_LEGEND, 1, `furn_printer_${f}`);
    case 'pro_desk': {
      const idx = state === 'cut_offline' ? 1 : 0;
      return compilePixelMatrix(PRO_DESK_FRAMES[idx]!, TILE_LEGEND, 1, `furn_pro_${idx}`);
    }
    case 'power_breaker': {
      const idx = state === 'ready' ? 0 : 1;
      return compilePixelMatrix(BREAKER_FRAMES[idx]!, TILE_LEGEND, 1, `furn_breaker_${idx}`);
    }
    case 'meeting_board':
      return compilePixelMatrix(BOARD_MATRIX, TILE_LEGEND, 1, 'furn_board');
    default:
      return null;
  }
}

export const DECOR_MATRICES = {
  server_rack: [
    'KKKKKKKKKKKK',
    'KNNNNNNNNNNK',
    'KNTTTTTTTTNK',
    'KNNNNNNNNNNK',
    'KNEEGGGGGGNK',
    'KNNNNNNNNNNK',
    'KNYRGGGGGGNK',
    'KNNNNNNNNNNK',
    'KSSSSSSSSSSK',
    'KKKKKKKKKKKK',
  ],
  fridge: [
    '.KKKKKKKK.',
    'KWWWWWWWWK',
    'KWWWWWWSWK',
    'KWWWWWWWWK',
    'KKKKKKKKKK',
    'KWWWWWWWWK',
    'KWWWWWWSWK',
    'KWWWWWWWWK',
    'KWWWWWWWWK',
    'KSSSSSSSSK',
    'KKKKKKKKKK',
  ],
  plant: [
    '...KKKK...',
    '..KeEEeK..',
    '.KeEfffEK.',
    '.KeEfffeK.',
    '..KKKKKK..',
    '..KOOOOOK.',
    '..KmmmmK..',
    '...KKKK...',
  ],
  extinguisher: [
    '..KKKK.',
    '.KKRRKK',
    '.KRRRRK',
    '.KRWWRK',
    '.KRRRRK',
    '.KRRRRK',
    '.KKKKKK',
  ],
  clock: [
    '..KKKK..',
    '.KWWWWK.',
    'KWWKKWWK',
    'KWWKKRWK',
    'KWWWWWWK',
    '.KWWWWK.',
    '..KKKK..',
  ],
} as const;

export function getDecorSprite(key: keyof typeof DECOR_MATRICES): HTMLCanvasElement | null {
  return compilePixelMatrix(DECOR_MATRICES[key], TILE_LEGEND, 1, `decor_${key}`);
}
