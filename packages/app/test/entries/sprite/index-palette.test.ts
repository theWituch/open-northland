import { describe, expect, it } from 'vitest';
import { BANDS, indexViewPalette, paletteIndex, SHADES } from '../../../src/entries/sprite/index-palette.js';

const RGB = 3;
const colourOf = (palette: Uint8Array, index: number): readonly number[] =>
  Array.from(palette.subarray(index * RGB, index * RGB + RGB));
const brightness = (rgb: readonly number[]): number => Math.max(...rgb);

describe('indexViewPalette', () => {
  it('gives every band its own colour and brightens each band with its shade', () => {
    const palette = indexViewPalette();
    const brightest = new Set<string>();
    for (let band = 0; band < BANDS; band++) {
      brightest.add(colourOf(palette, paletteIndex(band, SHADES - 1)).join(','));
      for (let shade = 1; shade < SHADES; shade++) {
        expect(brightness(colourOf(palette, paletteIndex(band, shade)))).toBeGreaterThan(
          brightness(colourOf(palette, paletteIndex(band, shade - 1))),
        );
      }
    }
    expect(brightest.size).toBe(BANDS);
  });
});
