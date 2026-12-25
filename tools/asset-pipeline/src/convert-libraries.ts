import { copyFile, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import {
  BOB_ATLASES_PATH,
  BobAtlasSet,
  bobAtlasSet,
  type ContentSet,
  type ServedBobAtlas,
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
  SIGN_BMD,
} from './stages/player-colors.js';
import { indexSourceAssets } from './stages/source-files.js';
import { convertVehiclePaletteFamilies } from './stages/vehicle-colors.js';

/** The IR tables the atlas stages read. */
export type LibraryIr = Pick<ContentSet, 'landscape' | 'landscapeGfx' | 'bobSequences'> &
  Parameters<typeof domPictureStems>[0];

const BMD_RE = /\.bmd$/i;

/** The served stems of a library all start with its lower-cased basename and a dot. */
function stemPrefix(bmd: string): string {
  return `${basename(bmd).replace(BMD_RE, '').toLowerCase()}.`;
}

/**
 * The normalized references `names` pick among `known`: a library's file name, with or without `.bmd`,
 * or a longer end of its path where two folders hold the same name.
 */
export function pickLibraries(names: readonly string[], known: Iterable<string>): string[] {
  const libraries = [...known].filter((ref) => BMD_RE.test(ref));
  const picked = names.map((name) => {
    const wanted = `/${name.replaceAll('\\', '/').toLowerCase().replace(BMD_RE, '')}.bmd`;
    const matches = libraries.filter((ref) => `/${ref}`.endsWith(wanted));
    const [match] = matches;
    if (match === undefined) throw new Error(`the pack has no sprite library "${name}"`);
    if (matches.length > 1)
      throw new Error(`"${name}" names ${matches.join(' and ')}; give more of the path`);
    return match;
  });
  return [...new Set(picked)];
}

/**
 * Converts the atlases of the named libraries alone into `outDir`, by the stages and in the order of a
 * full run, so a stem two stages write ends as the full run leaves it.
 */
export async function convertLibraries(
  roots: SourceRoots,
  names: readonly string[],
  ir: LibraryIr,
  outDir: string,
): Promise<ReadonlyMap<string, ServedBobAtlas>> {
  const assets = await indexSourceAssets(roots);
  const libraries = new Set(pickLibraries(names, assets.keys()));
  const graphics = await resolveGraphicsBindings(roots);
  const atlases = new BobAtlasCatalog(outDir);
  const bodies = { ...graphics, bindings: graphics.bindings.filter((b) => libraries.has(b.bmd)) };
  const shadows = {
    ...graphics,
    bindings: graphics.bindings.filter((b) => b.shadowBmd !== undefined && libraries.has(b.shadowBmd)),
  };
  await convertBmdTree(bodies, atlases, assets, domPictureStems(ir, graphics.bindings), ir.bobSequences);
  await convertShadowBmdTree(shadows, atlases, assets);
  await convertIndexedCharacterAtlases(bodies.bindings, atlases, assets, ir.bobSequences);
  const owned = ownerPaletteBmds(ir).filter((bmd) => libraries.has(bmd));
  if (owned.length > 0) await convertPlayerPaletteAtlases(owned, atlases, assets);
  if (libraries.has(SIGN_BMD)) await convertSignPlayerAtlases(atlases, assets);
  const vehicles = (await loadVehicleGraphicsBindings(roots)).map((row) => row.binding);
  await convertVehiclePaletteFamilies(
    vehicles.filter((b) => libraries.has(b.bmd)),
    graphics.palettes,
    atlases,
    assets,
  );
  const prefixes = [...libraries].map(stemPrefix);
  // These two stages convert fixed lists of sheets; the stems of the unnamed ones are dropped below.
  if (prefixes.some((prefix) => prefix.startsWith('ls_gui_'))) await convertGuiStage(roots, outDir, atlases);
  if (prefixes.includes('ls_goods.')) await convertGoodsStage(roots, outDir, atlases);
  await convertEffectBmdTree(
    ir.landscapeGfx.filter((row) => row.bmd !== undefined && libraries.has(row.bmd)),
    atlases,
    assets,
  );

  const set = atlases.document();
  const stems = new Map<string, ServedBobAtlas>();
  for (const stem of Object.keys(set.stems)) {
    const served = servedBobAtlas(set, stem);
    if (served !== undefined && prefixes.some((prefix) => stem.startsWith(prefix))) stems.set(stem, served);
  }
  for (const library of libraries) {
    if (![...stems.keys()].some((stem) => stem.startsWith(stemPrefix(library)))) {
      reportMissing('sprites', library, 'the game draws nothing from this library');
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

/** Throws unless the content has just the `stems` for their libraries: else other rules built it. */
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
    throw new Error(`the content has other atlases of these libraries: ${[...lost, ...added].join(', ')}`);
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
