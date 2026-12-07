import { type HumanPalettes, PLAYER_COLOR_NAMES, type RandomPaletteRecipe } from '@open-northland/data';
import { headPaletteBand } from '@open-northland/render';
import { SHADES } from '../../index-palette.js';

/**
 * The demo figure's palettes: colours this project chose, composed by the game's own palette book.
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

/** A colour per player slot, in {@link PLAYER_COLOR_NAMES} order. */
const TEAM_COLOURS: Readonly<Record<(typeof PLAYER_COLOR_NAMES)[number], string>> = {
  blue: '2f5fd0',
  red: 'c83232',
  yellow: 'e0c030',
  cyan: '30c0d0',
  green: '3a9a3a',
  purple: '8a3ac0',
  grey: '8a8a8a',
  orange: 'e07a20',
  neon: 'b0f030',
  black: '2a2a2a',
  spring: '60e090',
  teal: '208080',
  azure: '4090e0',
  indigo: '4a3a9a',
  magenta: 'd040b0',
  pink: 'f090b0',
  maroon: '7a2030',
  navy: '203a6a',
  khaki: 'b0a070',
  brown: '7a5030',
  forest: '2a5a2a',
  plum: '7a3a6a',
  white: 'e8e8e8',
  lavender: 'b0a0e0',
};

const RAMPS: Readonly<Record<string, string>> = {
  demo_hair_blond: 'e0c060',
  demo_hair_black: '2a2420',
  demo_hair_red: 'b04a20',
  demo_cloth_brown: '6a4a2a',
  demo_iron: '7a8088',
  demo_steel: 'b8c0c8',
};

/** The `gfxpaletterandom` recipes the demo looks roll from. */
export const DEMO_RANDOM = ['demo_blond', 'demo_dark', 'demo_red'] as const;
const ARMOR_RECIPES = ['demo_armor_iron', 'demo_armor_steel'];

/** Where a shade's colour stops darkening the mid colour and starts lightening it. */
const MID_SHADE_SHARE = 0.7;
const DARKEST = 0.2;
const MAX_HIGHLIGHT = 0.6;
const WOMAN_LIGHTEN = 0.25;

export function demoHumanPalettes(): HumanPalettes {
  const ramps: Record<string, string> = {};
  for (const [name, mid] of Object.entries(RAMPS)) ramps[name] = rampHex(mid);
  const recipes: RandomPaletteRecipe[] = [
    recipe('demo_blond', [headPaletteBand(DEMO_BAND.hair), 'demo_hair_blond']),
    recipe(
      'demo_dark',
      [headPaletteBand(DEMO_BAND.hair), 'demo_hair_black'],
      [DEMO_BAND.trousers, 'demo_cloth_brown'],
    ),
    recipe('demo_red', [headPaletteBand(DEMO_BAND.hair), 'demo_hair_red']),
    recipe('demo_armor_iron', [DEMO_BAND.belt, 'demo_iron']),
    recipe('demo_armor_steel', [DEMO_BAND.belt, 'demo_steel'], [DEMO_BAND.boots, 'demo_steel']),
  ];
  const players = PLAYER_COLOR_NAMES.map((name, player) => {
    const male = `demo_player_${player}`;
    const female = `demo_woman_${player}`;
    ramps[male] = rampHex(TEAM_COLOURS[name]);
    ramps[female] = rampHex(lighten(TEAM_COLOURS[name], WOMAN_LIGHTEN));
    recipes.push(recipe(male, [DEMO_BAND.team, male]), recipe(female, [DEMO_BAND.team, female]));
    return { player, male, female };
  });
  const bases: Record<string, string> = {};
  for (const base of DEMO_BASES) bases[base] = BASE_BANDS[base].map(rampHex).join('');
  return {
    bases,
    ramps,
    recipes,
    players,
    armorRecipes: ARMOR_RECIPES,
    cartRecipes: { handcart: '', oxcart: '' },
    jobChanges: [],
    goodRecipes: [],
  };
}

/** A recipe of one weighted ramp patch per listed band. */
function recipe(name: string, ...patches: readonly (readonly [number, string])[]): RandomPaletteRecipe {
  return {
    name,
    patches: patches.map(([band, ramp]) => ({ band, source: { kind: 'ramp', ramp }, weight: 1 })),
  };
}

/** 16 shades of `mid`, darkest first: darker up to the mid shade, then towards white. */
function rampHex(mid: string): string {
  const [r, g, b] = rgbOf(mid);
  let out = '';
  for (let shade = 0; shade < SHADES; shade++) {
    const t = shade / (SHADES - 1);
    const scale = t <= MID_SHADE_SHARE ? DARKEST + (1 - DARKEST) * (t / MID_SHADE_SHARE) : 1;
    const toWhite =
      t <= MID_SHADE_SHARE ? 0 : MAX_HIGHLIGHT * ((t - MID_SHADE_SHARE) / (1 - MID_SHADE_SHARE));
    for (const channel of [r, g, b]) {
      const value = channel * scale + (255 - channel * scale) * toWhite;
      out += Math.round(value).toString(16).padStart(2, '0');
    }
  }
  return out;
}

function lighten(hex: string, share: number): string {
  return rgbOf(hex)
    .map((c) =>
      Math.round(c + (255 - c) * share)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');
}

function rgbOf(hex: string): readonly [number, number, number] {
  const n = Number.parseInt(hex, 16);
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}
