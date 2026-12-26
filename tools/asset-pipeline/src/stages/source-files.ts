import { readFile } from 'node:fs/promises';
import { figureLayerRef } from '@open-northland/data';
import type { Bmd } from '@open-northland/formats/bmd/index';
import { normalizeAssetPath } from '@open-northland/formats/ini';
import { collectSourceFiles, resolveSourceFile, type SourceRoots } from '../roots.js';
import { composeLayer, readFigures } from './clip-sprites.js';

/** The on-disk path of `relPath` through the pipeline's one source-path rule ({@link resolveSourceFile});
 *  throws when absent. */
async function requireSourceFile(roots: SourceRoots, relPath: string): Promise<string> {
  const path = await resolveSourceFile(roots, relPath);
  if (path === undefined) {
    throw new Error(`${relPath} not found under ${roots.data}`);
  }
  return path;
}

/** Reads a source file by its data-relative path; throws when absent. */
export async function readShippedSourceFile(roots: SourceRoots, relPath: string): Promise<Uint8Array> {
  return readFile(await requireSourceFile(roots, relPath));
}

/** What the atlas stages look up, by normalized reference ({@link normalizeAssetPath}). */
export interface SourceAssetIndex {
  /** The bytes of each `.pcx`. */
  readonly pictures: ReadonlyMap<string, () => Promise<Uint8Array>>;
  /** Each layer of each figure ({@link figureLayerRef}) as the one bob set its clips make. */
  readonly bobSets: ReadonlyMap<string, () => Bmd>;
}

const PICTURE_RE = /\.pcx$/;

/**
 * Indexes every picture and figure of the pack. The extractors lower-case and forward-slash their
 * references while the tree keeps its own spelling, so a direct `join` would miss on a case-sensitive
 * filesystem; this index bridges the two. Walks the tree in full, so build it once and thread it through.
 */
export async function indexSourceAssets(roots: SourceRoots): Promise<SourceAssetIndex> {
  const pictures = new Map<string, () => Promise<Uint8Array>>();
  for (const { rel, path } of await collectSourceFiles(roots, (file) => PICTURE_RE.test(file)))
    pictures.set(normalizeAssetPath(rel), () => readFile(path));
  const bobSets = new Map<string, () => Bmd>();
  for (const figure of await readFigures(roots))
    for (const layer of figure.layers)
      bobSets.set(figureLayerRef(figure.folder, layer), () => composeLayer(figure, layer));
  return { pictures, bobSets };
}
