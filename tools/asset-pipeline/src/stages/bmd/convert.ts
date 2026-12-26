import type { BobSequenceSet, LandscapeGfx } from '@open-northland/data';
import {
  type BobAtlas,
  type PackBobAtlasOptions,
  packBobAtlas,
  packDisplacementBobAtlas,
  packIndexedBobAtlas,
  packShadowBobAtlas,
} from '@open-northland/formats/atlas/index';
import type { Bmd } from '@open-northland/formats/bmd/index';
import { bindingKey, type GraphicsBindingSet } from '@open-northland/formats/graphics-bindings';
import { paletteAliasMap } from '@open-northland/formats/ini';
import { decodePcx } from '@open-northland/formats/pcx';
import { errorMessage } from '../../errors.js';
import { reportMissing } from '../../report.js';
import {
  type BobAtlasCatalog,
  bobAtlasStem,
  INDEXED_ATLAS_SUFFIX,
  type PalettedBobAtlas,
  writeSourceBobAtlas,
} from '../content-tree.js';
import { isCharacterBmd } from '../player-colors.js';
import type { SourceAssetIndex } from '../source-files.js';
import { carriedLoadBakePalette, carriedLoadBandEdit } from './load-band.js';

/** One emitted bob atlas: the binding it came from, its served stem and its sheet's path. */
export interface BmdConversion {
  /** The body `.bmd`'s path under `outDir`, normalized (forward slashes, lower-case) - the binding key. */
  readonly bmd: string;
  /** The palette `editname` this atlas was recoloured with - the per-creature differentiator. */
  readonly paletteName: string;
  /** The atlas sheet's path relative to `outDir`, shared by stems with identical sheets. */
  readonly image: string;
  /** The stem the app loads it by, a key of `bobs/atlases.json`. */
  readonly stem: string;
}

/**
 * Filesystem-safe slug of an already lower-cased palette `editname`: every non-`[a-z0-9_]` run collapses
 * to a single `_`, so a stray space or punctuation cannot leak into an output path.
 */
export function paletteSlug(name: string): string {
  return name.replace(/[^a-z0-9_]+/g, '_');
}

/** One binding whose palette and body `.bmd` were found, waiting for its bob set to be packed. */
interface ResolvedBinding {
  readonly paletteName: string;
  readonly palette: Uint8Array;
}

/**
 * Converts the body `.bmd` of every binding into a packed atlas at its served flat stem, colouring
 * the bob frames through the palette its `editname` resolves to. Duplicate `(bmd, palette)` bindings
 * convert once, since the binding legs deliberately overlap.
 *
 * Each atlas is named `<bmd-basename>.<palette>` because many bindings share one body `.bmd` recoloured
 * per creature; naming on the `.bmd` alone would collapse them onto one last-palette-wins file. A bob
 * set served in more than one colouring (several palettes, or a character body the app also draws
 * indexed) is written once as an indexed sheet that every stem names with its own palette
 * ({@link PalettedBobAtlas}); a bob set with one colouring, and a stem in `domPictures` (the stems the
 * app's DOM shows as they are, `domPictureStems`), keeps its RGB sheet. A house's bob set is always
 * indexed, since its stage shadows are palette indices read as build thresholds; a house stem the DOM
 * shows carries its RGB sheet beside as its picture. Shadow `.bmd`s convert separately
 * ({@link convertShadowBmdTree}).
 *
 * Per-binding boundary failures are warned and skipped.
 *
 * `buildTimeBmds` (the `.bmd` paths a `[GfxHouse]` record claims) bake `'build-time'` alpha. It is keyed
 * on the `.bmd` path alone, not `(bmd, palette)`, because the build-time bytes live in the bob geometry
 * the recolours share; only the bobs a landscape record draws (`coverageBobs`) keep their coverage.
 * Required with no default, since an accidentally-empty set silently ghosts every building.
 *
 * `sequenceSets` (the IR's `bobSequences`) pair a woman's carry walks with her plain walk for
 * {@link carriedLoadBandEdit}.
 */
export async function convertBmdTree(
  graphics: GraphicsBindingSet,
  atlases: BobAtlasCatalog,
  tree: SourceAssetIndex,
  domPictures: ReadonlySet<string>,
  sequenceSets: readonly BobSequenceSet[],
): Promise<BmdConversion[]> {
  const { bindings, palettes, buildTimeBmds, coverageBobs } = graphics;
  const paletteByName = paletteAliasMap(palettes);
  const seen = new Set<string>();
  const byBmd = new Map<string, ResolvedBinding[]>();
  for (const binding of bindings) {
    const key = bindingKey(binding);
    if (seen.has(key)) continue;
    seen.add(key);
    const pcxRel = paletteByName.get(binding.paletteName);
    if (pcxRel === undefined) {
      reportMissing('bmd', binding.bmd, `unknown palette "${binding.paletteName}"`);
      continue;
    }
    const readPicture = tree.pictures.get(pcxRel);
    if (readPicture === undefined || !tree.bobSets.has(binding.bmd)) {
      const missing = readPicture === undefined ? `palette ${pcxRel}` : `bmd ${binding.bmd}`;
      reportMissing('bmd', binding.bmd, `${missing} not found in any source layer`);
      continue;
    }
    let palette: Uint8Array | undefined;
    try {
      palette = decodePcx(await readPicture()).palette;
    } catch (err) {
      reportMissing('bmd', binding.bmd, errorMessage(err));
      continue;
    }
    if (palette === undefined) {
      reportMissing('bmd', binding.bmd, `palette ${pcxRel} has no trailer`);
      continue;
    }
    const group = byBmd.get(binding.bmd) ?? [];
    group.push({ paletteName: binding.paletteName, palette });
    byBmd.set(binding.bmd, group);
  }
  const done: BmdConversion[] = [];
  for (const [bmd, group] of byBmd) {
    const compose = tree.bobSets.get(bmd);
    if (compose === undefined) continue;
    const coverage = coverageBobs.get(bmd);
    const stems = group.map((binding) => {
      const slug = paletteSlug(binding.paletteName);
      return { ...binding, slug, inColour: domPictures.has(bobAtlasStem(bmd, slug)) };
    });
    const sharing = stems.filter((stem) => !stem.inColour).length;
    const house = buildTimeBmds.has(bmd);
    const shared = house || sharing > 1 || (sharing === 1 && isCharacterBmd(bmd));
    let decoded: Bmd;
    try {
      decoded = compose();
    } catch (err) {
      reportMissing('bmd', bmd, errorMessage(err));
      continue;
    }
    // Outside the per-binding guard: a sheet that no longer pairs its carry walks fails the run.
    const editFrame = carriedLoadBandEdit(bmd, decoded, sequenceSets);
    const options: PackBobAtlasOptions = {
      alpha: buildTimeBmds.has(bmd) ? 'build-time' : 'per-pixel',
      ...(coverage === undefined ? {} : { coverageBobs: coverage }),
      ...(editFrame === undefined ? {} : { editFrame }),
    };
    let indexed: BobAtlas | undefined;
    try {
      if (shared) indexed = packIndexedBobAtlas(decoded, options);
    } catch (err) {
      reportMissing('bmd', bmd, errorMessage(err));
      continue;
    }
    for (const { paletteName, palette: source, slug, inColour } of stems) {
      const palette = carriedLoadBakePalette(bmd, source);
      try {
        const atlas: BobAtlas | PalettedBobAtlas =
          indexed === undefined || (inColour && !house)
            ? packBobAtlas(decoded, palette, options)
            : { indexed, palette, ...(inColour ? { picture: packBobAtlas(decoded, palette, options) } : {}) };
        const { image } = await writeSourceBobAtlas(atlases, bmd, slug, atlas);
        done.push({ bmd, paletteName, image, stem: bobAtlasStem(bmd, slug) });
      } catch (err) {
        reportMissing('bmd', bmd, errorMessage(err));
      }
    }
  }
  return done;
}

/** The stem suffix of a converted shadow `.bmd` (`<shadow-basename>.shadow`) -
 *  the palette slug's slot, fixed because a shadow atlas is palette-less. */
const SHADOW_ATLAS_SUFFIX = 'shadow';

/**
 * Converts the shadow `.bmd` of every binding that names one (`GfxBobLibs`/`shadowlib` second value)
 * into a packed shadow atlas at `<shadow-basename>.shadow`. A shadow bob set parallels
 * its body's bob ids (a figure's layers have the same ids), so a consumer
 * looks a caster's shadow up by the body's own bob id. One atlas per shadow `.bmd`, since a shadow has
 * no palette for recolours to differ by.
 */
export async function convertShadowBmdTree(
  graphics: GraphicsBindingSet,
  atlases: BobAtlasCatalog,
  tree: SourceAssetIndex,
): Promise<string[]> {
  const seen = new Set<string>();
  const done: string[] = [];
  for (const binding of graphics.bindings) {
    const shadowBmd = binding.shadowBmd;
    if (shadowBmd === undefined || seen.has(shadowBmd)) continue;
    seen.add(shadowBmd);
    const compose = tree.bobSets.get(shadowBmd);
    // A record names its figure alone, and a figure need not cast a shadow.
    if (compose === undefined) continue;
    try {
      const atlas = packShadowBobAtlas(compose());
      const { image } = await writeSourceBobAtlas(atlases, shadowBmd, SHADOW_ATLAS_SUFFIX, atlas);
      done.push(image);
    } catch (err) {
      reportMissing('shadow bmd', shadowBmd, errorMessage(err));
    }
  }
  return done;
}

/**
 * Converts every `.bmd` a `GfxUserFXMatrix` landscape record draws from into a displacement atlas at
 * `<bmd-basename>.indexed`: a bob's raw value in red and its written mask in alpha, which the app loads
 * straight, since a palette or premultiplication would destroy the value. Deduped per `.bmd`.
 */
export async function convertEffectBmdTree(
  records: readonly Pick<LandscapeGfx, 'bmd' | 'userFxMatrix'>[],
  atlases: BobAtlasCatalog,
  tree: SourceAssetIndex,
): Promise<string[]> {
  const effectBmds = new Set<string>();
  for (const r of records) if (r.userFxMatrix && r.bmd !== undefined) effectBmds.add(r.bmd);
  const done: string[] = [];
  for (const bmdRef of effectBmds) {
    const compose = tree.bobSets.get(bmdRef);
    if (compose === undefined) {
      reportMissing('effect bmd', bmdRef, 'no such figure in the pack');
      continue;
    }
    try {
      const atlas = packDisplacementBobAtlas(compose());
      const { image } = await writeSourceBobAtlas(
        atlases,
        bmdRef,
        INDEXED_ATLAS_SUFFIX,
        atlas,
        'displacement',
      );
      done.push(image);
    } catch (err) {
      reportMissing('effect bmd', bmdRef, errorMessage(err));
    }
  }
  return done;
}
