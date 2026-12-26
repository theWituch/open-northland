import { readFile } from 'node:fs/promises';
import { CLIP_SPRITES_DIR, figureLayerRef } from '@open-northland/data';
import { type Bmd, decodeBmd } from '@open-northland/formats/bmd/index';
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

/** A picture or bob set an atlas stage looks up. */
export interface SourceAsset {
  /** Its path in the pack; a figure's layer has no file there but stands for one per clip. */
  readonly rel: string;
  /** The file's bytes; throws for a figure's layer. */
  readonly read: () => Promise<Uint8Array>;
  readonly readBmd: () => Promise<Bmd>;
}

/** A normalized asset reference ({@link normalizeAssetPath}) → the source asset it names. */
export type SourceAssetIndex = ReadonlyMap<string, SourceAsset>;

/** The picture and bob containers the atlas stages look up; nothing else is ever resolved by reference. */
const ATLAS_SOURCE_RE = /\.(bmd|pcx)$/;

/**
 * Indexes every `.bmd`/`.pcx` under the mod root by its normalized reference, and every layer of a figure
 * kept as one file per clip as the bob set its clips make. The binding extractors
 * lower-case and forward-slash their references while the tree keeps its own spelling, so a direct
 * `join` would miss on a case-sensitive filesystem; this map bridges the two. Read the bytes
 * through the entry; a derived file's own path under `--out` comes from the served layout, not the
 * source spelling of `rel`. Walks the tree in full, so build it once and thread it through.
 */
export async function indexSourceAssets(roots: SourceRoots): Promise<SourceAssetIndex> {
  const index = new Map<string, SourceAsset>();
  const library = (rel: string) => ATLAS_SOURCE_RE.test(rel) && !rel.startsWith(`${CLIP_SPRITES_DIR}/`);
  for (const { rel, path } of await collectSourceFiles(roots, library)) {
    const read = () => readFile(path);
    index.set(normalizeAssetPath(rel), { rel, read, readBmd: async () => decodeBmd(await read()) });
  }
  for (const figure of await readFigures(roots)) {
    for (const layer of figure.layers) {
      const rel = figureLayerRef(figure.folder, layer);
      index.set(rel, {
        rel,
        read: () => Promise.reject(new Error(`${rel} is no single file`)),
        readBmd: async () => composeLayer(figure, layer),
      });
    }
  }
  return index;
}
