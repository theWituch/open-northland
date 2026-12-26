import { copyFile, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  BOB_ATLASES_PATH,
  BobAtlasSet,
  bobAtlasSet,
  bobSetName,
  type ContentSet,
  GOODS_BMD,
  isFigureLayer,
  type ServedBobAtlas,
  SIGNS_BMD,
  servedBobAtlas,
} from '@open-northland/data';
import { statIfExists } from './files.js';
import { reportMissing } from './report.js';
import type { SourceRoots } from './roots.js';
import {
  convertBmdTree,
  convertEffectBmdTree,
  convertShadowBmdTree,
  domPictureStems,
  resolveGraphicsBindings,
} from './stages/bmd/index.js';
import { BOBS_DIR, BobAtlasCatalog, writeJsonFile } from './stages/content-tree.js';
import { convertGoodsStage } from './stages/goods/index.js';
import { convertGuiStage } from './stages/gui/index.js';
import { loadVehicleGraphicsBindings } from './stages/ir/vehicle-graphics.js';
import { BOBS_INDEX_FILE, bobsIndexEntries } from './stages/listings.js';
import {
  convertIndexedCharacterAtlases,
  convertPlayerPaletteAtlases,
  convertSignPlayerAtlases,
  ownerPaletteBmds,
} from './stages/player-colors.js';
import { indexSourceAssets } from './stages/source-files.js';
import { convertVehiclePaletteFamilies } from './stages/vehicle-colors.js';

/** The IR tables the atlas stages read. */
export type FigureIr = Pick<ContentSet, 'landscape' | 'landscapeGfx' | 'bobSequences'> &
  Parameters<typeof domPictureStems>[0];

/** The served stems of a figure's layer all start with its name and a dot. */
const stemPrefix = (layer: string): string => `${bobSetName(layer)}.`;

/**
 * The layers `names` pick among the asset references `known`: every layer of a figure (`people/frank/man`), or a
 * single one (`people/frank/man/body`). The end of a path is enough where one figure alone has it.
 */
export function pickLayers(names: readonly string[], known: Iterable<string>): string[] {
  const layers = [...known].filter(isFigureLayer);
  const picked = names.flatMap((name) => {
    const wanted = `/${name
      .replaceAll('\\', '/')
      .toLowerCase()
      .replace(/^\/+|\/+$|\.bmd$/g, '')}`;
    const figureOf = (layer: string): string => layer.slice(0, layer.lastIndexOf('/'));
    const matches = layers.filter((layer) =>
      [figureOf(layer), bobSetName(layer)].some((path) => `/${path}`.endsWith(wanted)),
    );
    const figures = [...new Set(matches.map(figureOf))];
    if (figures.length === 0) throw new Error(`the pack has no sprites of "${name}"`);
    if (figures.length > 1)
      throw new Error(`"${name}" names ${figures.join(' and ')}; give more of the path`);
    return matches;
  });
  return [...new Set(picked)];
}

/**
 * Converts the atlases of the named figures or layers alone into `outDir`, by the stages and in the order of a
 * full run, so a stem two stages write ends as the full run leaves it.
 */
export async function convertFigures(
  roots: SourceRoots,
  names: readonly string[],
  ir: FigureIr,
  outDir: string,
): Promise<ReadonlyMap<string, ServedBobAtlas>> {
  const assets = await indexSourceAssets(roots);
  const layers = new Set(pickLayers(names, assets.keys()));
  const graphics = await resolveGraphicsBindings(roots);
  const atlases = new BobAtlasCatalog(outDir);
  const bodies = { ...graphics, bindings: graphics.bindings.filter((b) => layers.has(b.bmd)) };
  const shadows = {
    ...graphics,
    bindings: graphics.bindings.filter((b) => b.shadowBmd !== undefined && layers.has(b.shadowBmd)),
  };
  await convertBmdTree(bodies, atlases, assets, domPictureStems(ir, graphics.bindings), ir.bobSequences);
  await convertShadowBmdTree(shadows, atlases, assets);
  await convertIndexedCharacterAtlases(bodies.bindings, atlases, assets, ir.bobSequences);
  const owned = ownerPaletteBmds(ir).filter((bmd) => layers.has(bmd));
  if (owned.length > 0) await convertPlayerPaletteAtlases(owned, atlases, assets);
  if (layers.has(SIGNS_BMD)) await convertSignPlayerAtlases(atlases, assets);
  const vehicles = await loadVehicleGraphicsBindings(roots);
  await convertVehiclePaletteFamilies(
    vehicles.filter((b) => layers.has(b.bmd)),
    graphics.palettes,
    atlases,
    assets,
  );
  const prefixes = [...layers].map(stemPrefix);
  // These two stages convert fixed lists of sheets; the stems of the unnamed ones are dropped below.
  if (prefixes.some((prefix) => prefix.startsWith('interface/')))
    await convertGuiStage(roots, outDir, atlases);
  if (layers.has(GOODS_BMD)) await convertGoodsStage(roots, outDir, atlases, assets);
  await convertEffectBmdTree(
    ir.landscapeGfx.filter((row) => row.bmd !== undefined && layers.has(row.bmd)),
    atlases,
    assets,
  );

  const set = atlases.document();
  const stems = new Map<string, ServedBobAtlas>();
  for (const stem of Object.keys(set.stems)) {
    const served = servedBobAtlas(set, stem);
    if (served !== undefined && prefixes.some((prefix) => stem.startsWith(prefix))) stems.set(stem, served);
  }
  for (const layer of layers) {
    if (![...stems.keys()].some((stem) => stem.startsWith(stemPrefix(layer)))) {
      reportMissing('sprites', layer, 'the game draws nothing from this layer');
    }
  }
  return stems;
}

function sheetNames({ sheet }: ServedBobAtlas): string[] {
  return [sheet.image, sheet.buildImage, sheet.picture].filter((name) => name !== undefined);
}

/** What {@link replaceStems} changed in the content. */
export interface ReplacedStems {
  readonly changed: readonly string[];
  readonly unchanged: readonly string[];
}

/** Throws unless the content has just the `stems` for their layers: else other rules built it. */
export async function assertStemsFit(
  content: string,
  stems: ReadonlyMap<string, ServedBobAtlas>,
): Promise<BobAtlasSet> {
  const live = BobAtlasSet.parse(JSON.parse(await readFile(join(content, BOB_ATLASES_PATH), 'utf8')));
  const prefixes = new Set([...stems.keys()].map((stem) => stem.slice(0, stem.indexOf('.') + 1)));
  const lost = Object.keys(live.stems).filter(
    (stem) => prefixes.has(stem.slice(0, stem.indexOf('.') + 1)) && !stems.has(stem),
  );
  const added = [...stems.keys()].filter((stem) => !Object.hasOwn(live.stems, stem));
  if (lost.length + added.length > 0) {
    throw new Error(`the content has other atlases of these layers: ${[...lost, ...added].join(', ')}`);
  }
  return live;
}

/**
 * Puts `stems`, whose sheets lie in `from`, in the place of the same stems of the content at `content`.
 * New sheets land before the document that names them and old ones leave after it, so a stop midway leaves content
 * the app can draw.
 */
export async function replaceStems(
  content: string,
  from: string,
  stems: ReadonlyMap<string, ServedBobAtlas>,
): Promise<ReplacedStems> {
  const document = join(content, BOB_ATLASES_PATH);
  const live = await assertStemsFit(content, stems);
  const merged = new Map<string, ServedBobAtlas>();
  const changed: string[] = [];
  const unchanged: string[] = [];
  for (const stem of Object.keys(live.stems)) {
    const before = servedBobAtlas(live, stem);
    if (before === undefined) throw new Error(`${BOB_ATLASES_PATH}: ${stem} has no geometry`);
    const after = stems.get(stem);
    merged.set(stem, after ?? before);
    if (after !== undefined) {
      (JSON.stringify(after) === JSON.stringify(before) ? unchanged : changed).push(stem);
    }
  }
  const bobs = join(content, BOBS_DIR);
  for (const name of new Set([...stems.values()].flatMap(sheetNames))) {
    if ((await statIfExists(join(bobs, name))) !== undefined) continue;
    await copyFile(join(from, BOBS_DIR, name), join(bobs, `${name}.part`));
    await rename(join(bobs, `${name}.part`), join(bobs, name));
  }
  await writeFile(`${document}.part`, JSON.stringify(bobAtlasSet(merged)));
  await rename(`${document}.part`, document);
  await writeJsonFile(content, BOBS_INDEX_FILE, await bobsIndexEntries(content));

  const named = new Set([...merged.values()].flatMap(sheetNames));
  const replaced = new Set(
    changed.flatMap((stem) => {
      const before = servedBobAtlas(live, stem);
      return before === undefined ? [] : sheetNames(before);
    }),
  );
  for (const name of replaced) if (!named.has(name)) await rm(join(bobs, name), { force: true });
  return { changed, unchanged };
}
