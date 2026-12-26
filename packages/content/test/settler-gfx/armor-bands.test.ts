import { describe, expect, it } from 'vitest';
import { armorLayout } from '../../src/settler-gfx/armor-bands.js';
import { weaponLayout } from '../../src/settler-gfx/weapon-bands.js';

/** Head palette band ids start past the body's 16 bands. */
const HEAD_BAND_BASE = 16;
const TURBAN = HEAD_BAND_BASE + 6;
const SWORD_TURBAN = 9;

describe('soldier armor layouts', () => {
  it('gives every soldier of a nation its garment and spear bands', () => {
    const soldier = (arms: string) => `people/byzantine/soldier_${arms}/body`;
    expect(armorLayout(soldier('broadsword'))?.bands.map((band) => band.band)).toEqual([10, 5]);
    expect(weaponLayout(soldier('spear'))?.bands).toEqual([14]);
    expect(armorLayout('people/byzantine/man/body')).toBeUndefined();
    expect(weaponLayout('people/egypt/soldier_sword/body')).toBeUndefined();
  });

  it('keeps a turban in the team colour, on the head or on the body that draws it', () => {
    expect(armorLayout('people/saracen/soldier_longbow/body')?.team).toEqual([TURBAN]);
    expect(armorLayout('people/saracen/soldier_hatschi/body')?.team).toEqual([SWORD_TURBAN]);
  });
});
