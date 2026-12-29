import type { BossKind, RoleId } from '../core/types.ts';
import { PAL, compilePixelMatrix, renderPixelMatrixToDataUrl, type PixelLegend } from './palette.ts';

/**
 * Hand-crafted 16-bit pixel-art character sprites (18x24 logical pixels, 2 walk/idle frames),
 * wearable socket attachments, and 14x14 icons for all 24 items. Node-safe.
 */

const SPRITE_LEGEND: PixelLegend = {
  K: PAL.K,
  W: PAL.W,
  S: PAL.S1,
  M: PAL.S2,
  D: PAL.S3,
  N: PAL.S4,
  F: PAL.F1,
  P: PAL.F2,
  H: PAL.H1,
  Y: PAL.Y2,
  y: PAL.Y1,
  G: PAL.G2,
  g: PAL.G1,
  f: PAL.G3,
  R: PAL.R2,
  r: PAL.R1,
  h: PAL.R3,
  B: PAL.B2,
  b: PAL.B1,
  Z: PAL.B3,
  T: PAL.T2,
  t: PAL.T1,
  O: PAL.O2,
  o: PAL.O1,
  P2: PAL.P2,
  p: PAL.P1,
};

// Shared 18x24 chibi pixel template helper: head + body + legs across 2 frames
function makeWorkerFrames(opts: {
  hair: string[];
  faceTop: string;
  shirt: string;
  shirtShade: string;
  tieOrBadge: string;
  pants: string;
  overheated?: boolean;
}): [string[], string[]] {
  const f = opts.overheated ? 'r' : 'F';
  const baseBody = (legRow1: string, legRow2: string): string[] => [
    '....KKKKKKKKKK....',
    `...K${opts.hair[0]}K...`,
    `..K${opts.hair[1]}K..`,
    `..K${opts.hair[2]}K..`,
    `..K${f}${f}${opts.faceTop}${f}${f}K..`,
    `..K${f}WK${f}${f}${f}${f}WK${f}K..`,
    `..K${f}KK${f}${f}${f}${f}KK${f}K..`,
    `..K${f}${f}${f}${f}P${f}${f}${f}${f}${f}K..`,
    `...K${f}${f}KKKK${f}${f}K...`,
    '....KKKKKKKKKK....',
    `...K${opts.shirt}${opts.shirt}${opts.tieOrBadge}${opts.shirt}${opts.shirt}K...`,
    `..KF${opts.shirt}${opts.shirt}${opts.tieOrBadge}${opts.shirt}${opts.shirt}FK..`,
    `..KF${opts.shirtShade}${opts.shirt}${opts.tieOrBadge}${opts.shirt}${opts.shirtShade}FK..`,
    `..KK${opts.shirtShade}${opts.shirt}${opts.shirt}${opts.shirt}${opts.shirt}${opts.shirtShade}KK..`,
    `....KKKKKKKKKK....`,
    `....K${opts.pants}KK${opts.pants}K....`,
    legRow1,
    legRow2,
  ];

  // Pad to crisp 18 width rows safely
  const f0 = baseBody(
    `....K${opts.pants}KK${opts.pants}K....`,
    '....KKKK..KKKK....'
  );
  const f1 = baseBody(
    `...K${opts.pants}K..K${opts.pants}K...`,
    '...KKKK....KKKK...'
  );
  return [f0, f1];
}

// Hand-crafted distinct 18x22 pixel matrices for all 4 roles & 2 bosses
export const PIXEL_ROLE_MATRICES: Record<RoleId, [readonly string[], readonly string[]]> = {
  intern: [
    [
      '....KKKKKKKKKK....',
      '...KHHHHHHHHHHK...',
      '..KHHHHHHHHHHHHK..',
      '..KHKKKKKKKKKKHK..',
      '..KFFFFFFFFFFFFK..',
      '..KFWKFFFFFFKWFK..',
      '..KFKKFFFFFFKKFK..',
      '..KFFFFPFFPFFFFK..',
      '...KFFKKKKKKFFK...',
      '....KKKKKKKKKK....',
      '...KWWbWWWWbWWK...',
      '..KFWWBBBBBBWWFK..',
      '..KFSSWWWWWWSSFK..',
      '..KKSSSSSSSSSSKK..',
      '....KKKKKKKKKK....',
      '....KDDDDDDDDK....',
      '....KDDK..KDDK....',
      '....KKK....KKK....',
    ],
    [
      '....KKKKKKKKKK....',
      '...KHHHHHHHHHHK...',
      '..KHHHHHHHHHHHHK..',
      '..KHKKKKKKKKKKHK..',
      '..KFFFFFFFFFFFFK..',
      '..KFWKFFFFFFKWFK..',
      '..KFKKFFFFFFKKFK..',
      '..KFFFFPFFPFFFFK..',
      '...KFFKKKKKKFFK...',
      '....KKKKKKKKKK....',
      '...KWWbWWWWbWWK...',
      '..KFWWBBBBBBWWFK..',
      '..KFSSWWWWWWSSFK..',
      '..KKSSSSSSSSSSKK..',
      '....KKKKKKKKKK....',
      '...KDDDK..KDDDK...',
      '...KDDK....KDDK...',
      '...KKK......KKK...',
    ],
  ],
  veteran: [
    [
      '....KKKKKKKKKK....',
      '...KMMKKKKKKMMK...',
      '..KMMFFFFFFFFMMK..',
      '..KMKKKKKKKKKKMK..',
      '..KFFKKKKKKKKFFK..',
      '..KFKbWKFFKWbKFK..',
      '..KFFKKKFFKKKFFK..',
      '..KFFFFPPPPFFFFK..',
      '...KFFKKKKKKFFK...',
      '....KKKKKKKKKK....',
      '...KDDYYYYYYDDK...',
      '..KFDDWWYYWWDDK...',
      '..KFDDWWYYWWDDK...',
      '..KKDDDDDDDDDDKK..',
      '....KKKKKKKKKK....',
      '....KHHHHHHHHK....',
      '....KHHK..KHHK....',
      '....KKK....KKK....',
    ],
    [
      '....KKKKKKKKKK....',
      '...KMMKKKKKKMMK...',
      '..KMMFFFFFFFFMMK..',
      '..KMKKKKKKKKKKMK..',
      '..KFFKKKKKKKKFFK..',
      '..KFKbWKFFKWbKFK..',
      '..KFFKKKFFKKKFFK..',
      '..KFFFFPPPPFFFFK..',
      '...KFFKKKKKKFFK...',
      '....KKKKKKKKKK....',
      '...KDDYYYYYYDDK...',
      '..KFDDWWYYWWDDK...',
      '..KFDDWWYYWWDDK...',
      '..KKDDDDDDDDDDKK..',
      '....KKKKKKKKKK....',
      '...KHHHK..KHHHK...',
      '...KHHK....KHHK...',
      '...KKK......KKK...',
    ],
  ],
  workaholic: [
    [
      '....KK..KK..KK....',
      '...KhhKKhhKKhhK...',
      '..KRRRRRRRRRRRRK..',
      '..KrrrrrrrrrrrrK..',
      '..KrKKrrrrrrKKrK..',
      '..KrWKrrrrrrKWrK..',
      '..KrKKrrrrrrKKrK..',
      '..KrrrWWWWWWrrrK..',
      '...KrrKKKKKKrrK...',
      '....KKKKKKKKKK....',
      '...KRRRRWWWRRRK...',
      '..KFRRRRRRRRRRFK..',
      '..KFhhRRRRRRhhFK..',
      '..KKhhhhhhhhhhKK..',
      '....KKKKKKKKKK....',
      '....KNNNNNNNNK....',
      '....KNNK..KNNK....',
      '....KKK....KKK....',
    ],
    [
      '....KK..KK..KK....',
      '...KhhKKhhKKhhK...',
      '..KRRRRRRRRRRRRK..',
      '..KrrrrrrrrrrrrK..',
      '..KrKKrrrrrrKKrK..',
      '..KrWKrrrrrrKWrK..',
      '..KrKKrrrrrrKKrK..',
      '..KrrrWWWWWWrrrK..',
      '...KrrKKKKKKrrK...',
      '....KKKKKKKKKK....',
      '...KRRRRWWWRRRK...',
      '..KFRRRRRRRRRRFK..',
      '..KFhhRRRRRRhhFK..',
      '..KKhhhhhhhhhhKK..',
      '....KKKKKKKKKK....',
      '...KNNNK..KNNNK...',
      '...KNNK....KNNK...',
      '...KKK......KKK...',
    ],
  ],
  prompter: [
    [
      '....KKKKKKKKKK....',
      '...KNNNNNNNNNNK...',
      '..KNNKKKKKKKKNNK..',
      '..KNNFFFFFFFFNNK..',
      '..KFKttttttttKFK..',
      '..KFKtBBBBBBtKFK..',
      '..KFFKKKKKKKKFFK..',
      '..KFFFFPWWPFFFFK..',
      '...KFFKKKKKKFFK...',
      '....KKKKKKKKKK....',
      '...KTTDDDDDDTTK...',
      '..KFTTtTTTTtTTFK..',
      '..KFDDtTTTTtDDFK..',
      '..KKDDDDDDDDDDKK..',
      '....KKKKKKKKKK....',
      '....KNNNNNNNNK....',
      '....KNNK..KNNK....',
      '....KKK....KKK....',
    ],
    [
      '....KKKKKKKKKK....',
      '...KNNNNNNNNNNK...',
      '..KNNKKKKKKKKNNK..',
      '..KNNFFFFFFFFNNK..',
      '..KFKttttttttKFK..',
      '..KFKtBBBBBBtKFK..',
      '..KFFKKKKKKKKFFK..',
      '..KFFFFPWWPFFFFK..',
      '...KFFKKKKKKFFK...',
      '....KKKKKKKKKK....',
      '...KTTDDDDDDTTK...',
      '..KFTTtTTTTtTTFK..',
      '..KFDDtTTTTtDDFK..',
      '..KKDDDDDDDDDDKK..',
      '....KKKKKKKKKK....',
      '...KNNNK..KNNNK...',
      '...KNNK....KNNK...',
      '...KKK......KKK...',
    ],
  ],
};

// Keep helper call used or remove warning cleanly
void makeWorkerFrames;

export const PIXEL_BOSS_MATRICES: Record<BossKind, [readonly string[], readonly string[]]> = {
  boss_human: [
    [
      '....KKKKKKKKKK....',
      '...KMMMMMMMMMMK...',
      '..KMDDDDDDDDDDMK..',
      '..KFFKKKKKKKKFFK..',
      '..KFKKFFFFFFKKFK..',
      '..KFKWKFFFFKWKFK..',
      '..KFFKKKKKKKFFFK..',
      '..KFFFFKKKKFFFFK..',
      '...KFFPPPPPPFFK...',
      '....KKKKKKKKKK....',
      '..KNNNWWWRWWWNK...',
      '.KFNNNNWRRWRNNNFK.',
      '.KFNNNNNRRRNNNNFK.',
      '.KKNNNNNNNNNNNNKK.',
      '...KKKKKKKKKKKK...',
      '...KNNNNKKNNNNK...',
      '...KNNNK..KNNNK...',
      '...KKKK....KKKK...',
    ],
    [
      '....KKKKKKKKKK....',
      '...KMMMMMMMMMMK...',
      '..KMDDDDDDDDDDMK..',
      '..KFFKKKKKKKKFFK..',
      '..KFKKFFFFFFKKFK..',
      '..KFKWKFFFFKWKFK..',
      '..KFFKKKKKKKFFFK..',
      '..KFFFFKKKKFFFFK..',
      '...KFFPPPPPPFFK...',
      '....KKKKKKKKKK....',
      '..KNNNWWWRWWWNK...',
      '.KFNNNNWRRWRNNNFK.',
      '.KFNNNNNRRRNNNNFK.',
      '.KKNNNNNNNNNNNNKK.',
      '...KKKKKKKKKKKK...',
      '..KNNNNK..KNNNNK..',
      '..KNNK......KNNK..',
      '..KKK........KKK..',
    ],
  ],
  boss_ai: [
    [
      '........KK........',
      '.......KRRK.......',
      '........KK........',
      '..KKKKKKKKKKKKKK..',
      '.KTTTTTTTTTTTTTTK.',
      '.KTNNNNNNNNNNNNTK.',
      '.KTNRRKNNNNKRRNTK.',
      '.KTNtttNNNNtttNTK.',
      '.KTNNNNNNNNNNNNTK.',
      '.KTNNRRRRRRRRNNTK.',
      '.KTNNNNNNNNNNNNTK.',
      '.KTTTTTTTTTTTTTTK.',
      '..KKKKKKKKKKKKKK..',
      '...KTTTKKKKTTTK...',
      '..KTTK......KTTK..',
      '.KTTK........KTTK.',
      '.KKK..........KKK.',
      '..................',
    ],
    [
      '........KK........',
      '.......KttK.......',
      '........KK........',
      '..KKKKKKKKKKKKKK..',
      '.KTTTTTTTTTTTTTTK.',
      '.KTNNNNNNNNNNNNTK.',
      '.KTNRRKNNNNKRRNTK.',
      '.KTNRRRNNNNRRRNTK.',
      '.KTNNNNNNNNNNNNTK.',
      '.KTNNttttttttNNTK.',
      '.KTNNNNNNNNNNNNTK.',
      '.KTTTTTTTTTTTTTTK.',
      '..KKKKKKKKKKKKKK..',
      '..KTTK.KKKK.KTTK..',
      '.KTTK........KTTK.',
      '.KKK..........KKK.',
      '..................',
      '..................',
    ],
  ],
};

// Attachments drawn directly onto pixel worker sprites
export const PIXEL_SMILE_MASK: readonly string[] = [
  '....KK....',
  '.KKKKKKKK.',
  'KyyyyyyyyK',
  'KyKKyyKKyK',
  'KyKyyyyKyK',
  'KyKyyyyKyK',
  'KyKKKKKKyK',
  'KyyyyyyyyK',
  '.KKKKKKKK.',
];

export const PIXEL_BACK_POT: readonly string[] = [
  '..KKKKKK..',
  '.KDDDDDDK.',
  'KDDRRRRDOK',
  'KDDWWWWDOK',
  'KDDDDDDDDK',
  '.KKKKKKKK.',
  '..KOOK....',
  '..KooK....',
  '..KKKK....',
];

export const PIXEL_CRAZY_KEYBOARD: readonly string[] = [
  '.KKKKKKKKKKKKKK.',
  'KSSWKWKWKWKWKSSK',
  'KSWKWKWKWKWKWKSK',
  '.KKKKKKKKKKKKKK.',
];

// All 24 crisp 14x14 pixel item matrices
export const PIXEL_ITEM_MATRICES: Record<string, readonly string[]> = {
  // HEAL (5)
  token_std: [
    '....KKKKKK....',
    '...KSSSSSSK...',
    '...KKKKKKKK...',
    '...KGgGGGGK...',
    '...KGWWGGGK...',
    '...KGGGGGGK...',
    '...KGffffGK...',
    '...KGGGGGGK...',
    '...KKKKKKKK...',
    '...KSSSSSSK...',
    '....KKKKKK....',
  ],
  token_pirate: [
    '....KKKKKK....',
    '...KYYYYYYK...',
    '...KKKKKKKK...',
    '...KRRRRRRK...',
    '...KRKKRKKK...',
    '...KRRRRRRK...',
    '...KRWWWWRK...',
    '...KRRRRRRK...',
    '...KKKKKKKK...',
    '...KYYYYYYK...',
    '....KKKKKK....',
  ],
  local_llm_usb: [
    '....KKKKKK....',
    '....KSKKSK....',
    '...KKKKKKKK...',
    '..KTTTTTTTTK..',
    '..KTtWWWWtTK..',
    '..KTtTTTTtTK..',
    '..KTTYYYYTTK..',
    '..KTTTTTTTTK..',
    '..KTTTTTTTTK..',
    '...KKKKKKKK...',
  ],
  pro_key: [
    '..KKKKK.......',
    '.KYYYYYK......',
    'KYYKKYYKKKKKK.',
    'KYYKKYYYYYYYYK',
    '.KYYYYYKKYYKYK',
    '..KKKKK..KK.KK',
  ],
  auto_reply_bot: [
    '......KK......',
    '.....KBBK.....',
    '..KKKKKKKKKK..',
    '.KBBBBBBBBBBK.',
    '.KBNNNNNNNNBK.',
    '.KBNtNNNNtNBK.',
    '.KBNNNNNNNNBK.',
    '.KBBBBBBBBBBK.',
    '..KKKKKKKKKK..',
  ],

  // SHIELD (5)
  smile_mask: [
    '....KKK.......',
    '.KKKKKKKKKK...',
    'KyyyyyyyyyyK..',
    'KyKKyyyyKKyK..',
    'KyKyyyyyyKyK..',
    'KyKyyyyyyKyK..',
    'KyKKKKKKKKyK..',
    'KyyyyyyyyyyK..',
    '.KKKKKKKKKK...',
  ],
  alt_account: [
    '.KKKKKK.......',
    'KSSSSSSKKKKK..',
    'KSBBBBSSSWWWK.',
    'KSSSSSSWBBBBWK',
    'KSSSSSSWWWWWWK',
    '.KKKKKKWBBBBWK',
    '.......KKKKKK.',
  ],
  anti_pot: [
    '..KKKKKKKKKK..',
    '.KBBBBBBBBBBK.',
    'KBWWWWWWWWWWBK',
    'KBWWDDDDDDWWBK',
    'KBWDRRRRRRDWBK',
    '.KBWDDDDDDWBK.',
    '..KBWWWWWWBK..',
    '...KBBBBBBK...',
    '....KKKKKK....',
  ],
  anc_headset: [
    '...KKKKKKKK...',
    '..KSSSSSSSSK..',
    '.KSK......KSK.',
    'KKPK......KPKK',
    'KPPK......KPPK',
    'KPPK......KPPK',
    'KKKK......KKKK',
  ],
  best_employee: [
    '....KKKKKK....',
    '..KKYYYYYYKK..',
    '.KYYWWYYWWYYK.',
    '.KYYYYYYYYYYK.',
    '..KKYYYYYYKK..',
    '...KRKKKKRK...',
    '..KRRK..KRRK..',
    '..KKK....KKK..',
  ],

  // SABOTAGE (6)
  pot_v18: [
    '....KKKKKKKK..',
    '..KKDDDDDDDDK.',
    '.KDDDRRRRRDDDK',
    '.KDDRWWRRWRDDK',
    '.KDDDRRRRRDDDK',
    '..KKDDDDDDDDK.',
    '..KOKKKKKKKK..',
    '.KOOK.........',
    'KKKK..........',
  ],
  deep_think_remote: [
    '....KKKKKK....',
    '...KDDDDDDK...',
    '...KDRRRRDK...',
    '...KDRWWRDK...',
    '...KDRRRRDK...',
    '...KDSSDDDK...',
    '...KDSSDDDK...',
    '...KDDDDDDK...',
    '....KKKKKK....',
  ],
  at_all_horn: [
    '.......KKKK...',
    '.....KKOOOK...',
    '..KKKOOOOOK...',
    '.KOOOOOOOOOK..',
    '.KOOOKKKKKKK..',
    '..KKK..KDDK...',
    '.......KDDK...',
    '.......KKKK...',
  ],
  meeting_lasso: [
    '...KKKKKKKK...',
    '.KKYYYYYYYYKK.',
    'KYYKKKKKKKKYYK',
    'KYYK......KYYK',
    '.KKYYYYYYYYKK.',
    '.....KYYK.....',
    '....KYYK......',
    '....KKKK......',
  ],
  cable_cutter: [
    '..KK......KK..',
    '.KSSK....KSSK.',
    '..KSSK..KSSK..',
    '...KKKKKKKK...',
    '..KRRK..KRRK..',
    '.KRRK....KRRK.',
    '.KKK......KKK.',
  ],
  forward_hallucination: [
    '.KKKKKKKKKKKK.',
    'KWWWWWWWWWWWWK',
    'KWWKKWWWWKKWWK',
    'KWWWWKKKKWWWWK',
    'KWWWWWWWWWWWWK',
    '.KKKKKKKKKKKK.',
    '...KKKP2P2KK..',
  ],

  // TRAP (4)
  toilet_lock: [
    '...KKKKKKKK...',
    '..KSSKKKKSSK..',
    '..KSK....KSK..',
    '.KKKKKKKKKKKK.',
    '.KRRRRRRRRRRK.',
    '.KRRRRKKRRRRK.',
    '.KRRRRKKRRRRK.',
    '.KRRRRRRRRRRK.',
    '.KKKKKKKKKKKK.',
  ],
  fake_iced_coffee: [
    '......KK......',
    '.....KGGK.....',
    '..KKKKKKKKKK..',
    '.KWWWWWWWWWWK.',
    '..KHHHHHHHHK..',
    '..KHHGGGHHHK..',
    '..KHHHHHHHHK..',
    '...KKKKKKKK...',
  ],
  wet_floor_sign: [
    '.....KKKK.....',
    '....KYYYYK....',
    '...KYKKKKYK...',
    '..KYYKKKKYYK..',
    '..KYYYKKYYYK..',
    '.KYYYYKKYYYYK.',
    '.KYYYYYYYYYYK.',
    'KKKKKKKKKKKKKK',
  ],
  fake_broken_note: [
    '..KKKKKKKKKK..',
    '.KyyyyyyyyyyK.',
    '.KyRRyyyyRRyK.',
    '.KyyRRyyRRyyK.',
    '.KyyyRRRRyyyK.',
    '.KyyRRyyRRyyK.',
    '.KyRRyyyyRRyK.',
    '.KyyyyyyyyyyK.',
    '..KKKKKKKKKK..',
  ],

  // TEAM (4)
  milk_tea: [
    '.......KK.....',
    '......KRRK....',
    '..KKKKKKKKKK..',
    '.KWWWWWWWWWWK.',
    '..KppppppppK..',
    '..KpKKKKKKpK..',
    '..KpKooooKpK..',
    '...KKKKKKKK...',
  ],
  undo_key: [
    '.KKKKKKKKKKKK.',
    'KWWWWWWWWWWWWK',
    'KWWBBKKKKKKWWK',
    'KWBWWWWWWWWBWK',
    'KWWBBWWWWWWWWK',
    'KWWWWWWWWWWWWK',
    '.KKKKKKKKKKKK.',
  ],
  group_buy_coupon: [
    '.KKKKKKKKKKKK.',
    'KRRWWRRRRRRRRK',
    'KRWWWRWYYWYYRK',
    'KRRWWRYYYYYYRK',
    'KRRWWRRRRRRRRK',
    '.KKKKKKKKKKKK.',
  ],
  elevator_close_btn: [
    '..KKKKKKKKKK..',
    '.KSSSSSSSSSSK.',
    'KSKRRRRRRRRKSK',
    'KSKRWKWWKWRKSK',
    'KSKRWKWWKWRKSK',
    'KSKRRRRRRRRKSK',
    '.KSSSSSSSSSSK.',
    '..KKKKKKKKKK..',
  ],
};

export const PIXEL_ACTION_INTERACT: readonly string[] = [
  '......KKK.....',
  '.....KKKKK....',
  '......KKK.....',
  '..KKKKKKKK....',
  '.KK..KKKK..KK.',
  '.....KK.KK....',
  '....KK...KK...',
  '..KKK.....KKK.',
];

export function getWorkerSprite(roleId: RoleId, frameIdx: number): HTMLCanvasElement | null {
  const f = frameIdx % 2;
  return compilePixelMatrix(PIXEL_ROLE_MATRICES[roleId][f]!, SPRITE_LEGEND, 1, `worker_${roleId}_${f}`);
}

export function getBossSprite(kind: BossKind, frameIdx: number): HTMLCanvasElement | null {
  const f = frameIdx % 2;
  return compilePixelMatrix(PIXEL_BOSS_MATRICES[kind][f]!, SPRITE_LEGEND, 1, `boss_${kind}_${f}`);
}

export function getItemPixelSprite(itemId: string): HTMLCanvasElement | null {
  const rows = PIXEL_ITEM_MATRICES[itemId] ?? PIXEL_ITEM_MATRICES['token_std']!;
  return compilePixelMatrix(rows, SPRITE_LEGEND, 1, `item_${itemId}`);
}

export function getAttachmentPixelSprite(
  kind: 'smile_mask' | 'back_pot' | 'crazy_keyboard'
): HTMLCanvasElement | null {
  const rows =
    kind === 'smile_mask'
      ? PIXEL_SMILE_MASK
      : kind === 'back_pot'
        ? PIXEL_BACK_POT
        : PIXEL_CRAZY_KEYBOARD;
  return compilePixelMatrix(rows, SPRITE_LEGEND, 1, `att_${kind}`);
}

export function getItemPixelDataUrl(itemId: string, scale = 3): string {
  const rows = PIXEL_ITEM_MATRICES[itemId] ?? PIXEL_ITEM_MATRICES['token_std']!;
  return renderPixelMatrixToDataUrl(rows, SPRITE_LEGEND, scale, `item_url_${itemId}`);
}

export function getRolePixelDataUrl(roleId: RoleId, frameIdx = 0, scale = 6): string {
  const f = frameIdx % 2;
  return renderPixelMatrixToDataUrl(
    PIXEL_ROLE_MATRICES[roleId][f]!,
    SPRITE_LEGEND,
    scale,
    `role_url_${roleId}_${f}`
  );
}

export function getInteractPixelDataUrl(scale = 3): string {
  return renderPixelMatrixToDataUrl(PIXEL_ACTION_INTERACT, SPRITE_LEGEND, scale, 'act_interact_url');
}
