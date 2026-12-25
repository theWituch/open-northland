import { encodePcx } from '@open-northland/formats/pcx';
import { headPaletteBand } from '@open-northland/render';
import { SHADES } from '../../../../../src/entries/sprite/index-palette.js';

/**
 * The demo figure's palettes: colours this project chose, in the files the rules name them by.
 * Band roles (body and head alike): 0 outline and eyes, 1 skin, 2 hair, 3 trousers, 4 belt, 5 boots,
 * 10 the team colour; the rest are spare hues to paint with.
 */
export const DEMO_BAND = { outline: 0, skin: 1, hair: 2, trousers: 3, belt: 4, boots: 5, team: 10 } as const;

export const DEMO_BASES = ['demo_warm', 'demo_cool'] as const;
export type DemoBase = (typeof DEMO_BASES)[number];

/** Mid colour of each band, as `rrggbb`, per base. */
const BASE_BANDS: Readonly<Record<DemoBase, readonly string[]>> = {
  demo_warm: [
    '4a4038',
    'd9a066',
    '8a5a2b',
    '4f6b3a',
    '7a4a24',
    '4a3020',
    'b84a4a',
    'c08a30',
    '6aa040',
    '30a0a0',
    '9a9a9a',
    '4060c0',
    '8050b0',
    'c060a0',
    'a0a0a0',
    'e0d0b0',
  ],
  demo_cool: [
    '3a3a48',
    'e8c4a0',
    '3a2a1a',
    '3a4f7a',
    '5a4a40',
    '2e2a30',
    'a04060',
    'b0a040',
    '409070',
    '3080b0',
    '8a909a',
    '5050a0',
    '7040a0',
    'b05090',
    '9098a8',
    'd0d8e0',
  ],
};

/** The colours the recipes paint, sixteen ramps of a palette of their own. */
const RAMPS: readonly (readonly [string, string])[] = [
  ['demo team 0', '2f5fd0'],
  ['demo team 1', 'c83232'],
  ['demo team 2', 'e0c030'],
  ['demo team 3', '30c0d0'],
  ['demo team 4', '3a9a3a'],
  ['demo team 5', '8a3ac0'],
  ['demo team 6', '8a8a8a'],
  ['demo team 7', 'e07a20'],
  ['demo team 8', 'b0f030'],
  ['demo team 9', '2a2a2a'],
  ['demo hair blond', 'e0c060'],
  ['demo hair black', '2a2420'],
  ['demo hair red', 'b04a20'],
  ['demo cloth brown', '6a4a2a'],
  ['demo iron', '7a8088'],
  ['demo steel', 'b8c0c8'],
];
const RAMP_PALETTE = 'demo_ramps';
const PLAYERS = 10;

/** Patches of a recipe: the band, 16 up for a head's, and the ramp it takes. */
type RecipePatch = readonly [number, string];

const RECIPES: readonly (readonly [string, ...RecipePatch[]])[] = [
  ['demo_blond', [headPaletteBand(DEMO_BAND.hair), 'demo hair blond']],
  [
    'demo_dark',
    [headPaletteBand(DEMO_BAND.hair), 'demo hair black'],
    [DEMO_BAND.trousers, 'demo cloth brown'],
  ],
  ['demo_red', [headPaletteBand(DEMO_BAND.hair), 'demo hair red']],
  ['good_handcart'],
  ['good_oxcart'],
  ['human_armor_000'],
  ['human_armor_001', [DEMO_BAND.belt, 'demo cloth brown']],
  ['human_armor_002', [DEMO_BAND.belt, 'demo iron']],
  ['human_armor_003', [DEMO_BAND.belt, 'demo steel']],
  ['human_armor_004', [DEMO_BAND.belt, 'demo steel'], [DEMO_BAND.boots, 'demo steel']],
  ...Array.from({ length: PLAYERS }, (_, player) => `0${player}`).flatMap(
    (slot, player): [string, RecipePatch][] => [
      [`player_${slot}`, [DEMO_BAND.team, `demo team ${player}`]],
      [`woman_${slot}`, [DEMO_BAND.team, `demo team ${player}`]],
    ],
  ),
];

const paletteFile = (name: string): string => `Data/engine2d/bin/palettes/${name}.pcx`;

/** The palette files, the table naming them and the recipes of a settler's colours, by pack path. */
export function demoColourFiles(): Map<string, Uint8Array> {
  const palettes: readonly (readonly [string, readonly string[]])[] = [
    ...DEMO_BASES.map((base) => [base, BASE_BANDS[base]] as const),
    [RAMP_PALETTE, RAMPS.map(([, mid]) => mid)],
  ];
  const table = [
    ...palettes.map(([name]) => `[GfxPalette256]\neditname "${name}"\ngfxfile "${paletteFile(name)}"`),
    ...RAMPS.map(
      ([name], range) => `[GfxPalette16]\neditname "${name}"\ngfxcolorrange "${RAMP_PALETTE}" ${range}`,
    ),
  ];
  const recipes = RECIPES.map(([name, ...patches]) =>
    [
      '[RandomPalette]',
      `Name "${name}"`,
      ...patches.map(([band, ramp]) => `Patch ${band} "${ramp}" 10`),
    ].join('\n'),
  );
  const text = new TextEncoder();
  return new Map([
    ...palettes.map(([name, bands]) => [paletteFile(name), palettePcx(bands)] as const),
    ['Data/engine2d/inis/palettes/palettes.ini', text.encode(table.join('\n'))],
    ['Data/engine2d/inis/humans/randompalette.ini', text.encode(recipes.join('\n'))],
  ]);
}

function palettePcx(bands: readonly string[]): Uint8Array {
  return encodePcx({
    width: 2,
    height: 2,
    pixels: new Uint8Array(4),
    palette: Uint8Array.from(bands.flatMap(ramp)),
  });
}

/** Where a shade's colour stops darkening the mid colour and starts lightening it. */
const MID_SHADE_SHARE = 0.7;
const DARKEST = 0.2;
const MAX_HIGHLIGHT = 0.6;

/** 16 shades of `mid`, darkest first: darker up to the mid shade, then towards white. */
function ramp(mid: string): number[] {
  const [r, g, b] = rgbOf(mid);
  const out: number[] = [];
  for (let shade = 0; shade < SHADES; shade++) {
    const t = shade / (SHADES - 1);
    const scale = t <= MID_SHADE_SHARE ? DARKEST + (1 - DARKEST) * (t / MID_SHADE_SHARE) : 1;
    const toWhite =
      t <= MID_SHADE_SHARE ? 0 : MAX_HIGHLIGHT * ((t - MID_SHADE_SHARE) / (1 - MID_SHADE_SHARE));
    for (const channel of [r, g, b]) {
      const value = channel * scale + (255 - channel * scale) * toWhite;
      out.push(Math.round(value));
    }
  }
  return out;
}

function rgbOf(hex: string): readonly [number, number, number] {
  const n = Number.parseInt(hex, 16);
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}
