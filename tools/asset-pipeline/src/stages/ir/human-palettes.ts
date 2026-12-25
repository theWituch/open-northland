import { emptyHumanPalettes, type HumanPalettes, type JobGraphics } from '@open-northland/data';
import { buildHumanPalettes, type HumanPaletteSources } from '@open-northland/formats/human-palettes';
import { assertPaletteBytes } from '@open-northland/formats/image';
import { iniBytesToSections } from '@open-northland/formats/ini';
import type { JobChangeRecipes } from '@open-northland/formats/job-graphics';
import { decodePcx } from '@open-northland/formats/pcx';
import { extractRandomPalettes } from '@open-northland/formats/random-palette';
import { resolveSourceFile, type SourceRoots } from '../../roots.js';
import { readShippedSourceFile } from '../source-files.js';

const RANDOMPALETTE_INI = 'Data/engine2d/inis/humans/randompalette.ini';
const PALETTES_INI = 'Data/engine2d/inis/palettes/palettes.ini';

/**
 * The `humanPalettes` lane from the mod tree. A tree without `randompalette.ini` yields the empty lane,
 * the way an absent source contributes nothing elsewhere; a present one must resolve completely.
 */
export async function loadHumanPalettes(
  roots: SourceRoots,
  jobGraphics: readonly JobGraphics[],
  jobChanges: readonly JobChangeRecipes[],
  goods: HumanPaletteSources['goods'],
): Promise<HumanPalettes> {
  if ((await resolveSourceFile(roots, RANDOMPALETTE_INI)) === undefined) return emptyHumanPalettes;
  return buildHumanPalettes({
    recipes: extractRandomPalettes(iniBytesToSections(await readShippedSourceFile(roots, RANDOMPALETTE_INI))),
    paletteSections: iniBytesToSections(await readShippedSourceFile(roots, PALETTES_INI)),
    jobGraphics,
    jobChanges,
    goods,
    loadPalette: async (gfxFile) => {
      const palette = decodePcx(await readShippedSourceFile(roots, gfxFile)).palette;
      if (palette === undefined) throw new Error(`human palettes: ${gfxFile} has no palette trailer`);
      assertPaletteBytes(palette, 'human palettes', gfxFile);
      return palette;
    },
  });
}
