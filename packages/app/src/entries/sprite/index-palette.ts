/**
 * Palette-index addressing of a human bob: 16 bands of 16 shades
 * (`render/src/data/palettes/human-palettes.ts`). In the composed human palettes shade 0 is the
 * darkest and shade 15 the brightest of a band (observed on the `test_human_00` base).
 */

export const BANDS = 16;
export const SHADES = 16;
export const PALETTE_COLOURS = BANDS * SHADES;
const RGB = 3;

export const bandOf = (index: number): number => Math.floor(index / SHADES);
export const shadeOf = (index: number): number => index % SHADES;
export const paletteIndex = (band: number, shade: number): number => band * SHADES + shade;

/** The darkest a shade draws in the index view, so shade 0 still shows its band's hue. */
const MIN_BRIGHTNESS = 0.22;
/** The hue step between neighbouring bands, a coprime of the band count so adjacent bands differ. */
const HUE_STEP = 7;
const HUE_DEGREES = 360;

/**
 * The index view's false-colour palette, 256 RGB triples: each band takes a hue of its own, each
 * shade a brightness rising with the shade.
 */
export function indexViewPalette(): Uint8Array {
  const out = new Uint8Array(PALETTE_COLOURS * RGB);
  for (let band = 0; band < BANDS; band++) {
    const hue = ((band * HUE_STEP) % BANDS) * (HUE_DEGREES / BANDS);
    for (let shade = 0; shade < SHADES; shade++) {
      const value = MIN_BRIGHTNESS + (1 - MIN_BRIGHTNESS) * (shade / (SHADES - 1));
      const [r, g, b] = hsvToRgb(hue, 0.85, value);
      out.set([r, g, b], paletteIndex(band, shade) * RGB);
    }
  }
  return out;
}

function hsvToRgb(hue: number, saturation: number, value: number): readonly [number, number, number] {
  const chroma = value * saturation;
  const sector = hue / 60;
  const x = chroma * (1 - Math.abs((sector % 2) - 1));
  const [r, g, b] =
    sector < 1
      ? [chroma, x, 0]
      : sector < 2
        ? [x, chroma, 0]
        : sector < 3
          ? [0, chroma, x]
          : sector < 4
            ? [0, x, chroma]
            : sector < 5
              ? [x, 0, chroma]
              : [chroma, 0, x];
  const m = value - chroma;
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}
