import { PLAYER_COLOR_COUNT } from '@open-northland/content/catalog/roster';
import { HumanPalettes } from '@open-northland/data';
import { HumanPaletteBook } from '@open-northland/render';
import { describe, expect, it } from 'vitest';
import { composePaletteSetup, defaultPaletteSetup } from '../../../../../src/entries/sprite/palette-setup.js';
import {
  DEMO_BAND,
  DEMO_BASES,
  DEMO_RANDOM,
  demoHumanPalettes,
} from '../../../../../src/entries/sprite/source/synthetic/palettes.js';

const RGB = 3;
const look = { body: DEMO_BASES[0], head: DEMO_BASES[0], random: [...DEMO_RANDOM] };
const bandBytes = (palette: Uint8Array, band: number): number[] => [
  ...palette.subarray(band * 16 * RGB, (band + 1) * 16 * RGB),
];

describe('demoHumanPalettes', () => {
  const lane = demoHumanPalettes();
  const book = new HumanPaletteBook(lane, DEMO_BASES[0]);

  it('is a valid lane with a recipe for every player colour', () => {
    expect(HumanPalettes.safeParse(lane).success).toBe(true);
    expect(book.composable).toBe(true);
    expect(lane.players).toHaveLength(PLAYER_COLOR_COUNT);
  });

  it('gives every player a team band of its own', () => {
    const setup = defaultPaletteSetup(look, false);
    const teams = Array.from({ length: PLAYER_COLOR_COUNT }, (_, player) =>
      bandBytes(composePaletteSetup(book, look, { ...setup, player }).body, DEMO_BAND.team).join(),
    );
    expect(new Set(teams).size).toBe(PLAYER_COLOR_COUNT);
  });

  it('recolours the hair by random recipe and the belt by armor tier', () => {
    const setup = defaultPaletteSetup(look, false);
    const hairOf = (random: string) =>
      bandBytes(composePaletteSetup(book, look, { ...setup, random }).head, DEMO_BAND.hair).join();
    expect(new Set(DEMO_RANDOM.map(hairOf)).size).toBe(DEMO_RANDOM.length);
    const beltOf = (armorTier: number | null) =>
      bandBytes(composePaletteSetup(book, look, { ...setup, armorTier }).body, DEMO_BAND.belt).join();
    expect(new Set([null, 0, 1].map(beltOf)).size).toBe(3);
  });
});
