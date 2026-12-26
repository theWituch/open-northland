import { readFile } from 'node:fs/promises';
import { type BobSequenceSet, CLIP_SPRITES_DIR, figureLayerRef } from '@open-northland/data';
import { type Bmd, composeBmd, decodeBmd } from '@open-northland/formats/bmd/index';
import { makeSource } from '@open-northland/formats/ini';
import { collectSourceFiles, type SourceRoots } from '../roots.js';

/** How many folders below `sprites/` name a figure, by the first of them. The folders after them name a clip. */
const FIGURE_DEPTH: Readonly<Record<string, number>> = {
  animals: 2,
  buildings: 3,
  effects: 2,
  interface: 2,
  objects: 2,
  people: 3,
  vehicles: 2,
};

interface FigureClip {
  /** Below the figure's folder, as `baker/knead`. */
  readonly name: string;
  readonly length: number;
  readonly byLayer: ReadonlyMap<string, Bmd>;
}

/** The sprites of one folder of `sprites/`: the clips, each a few layers drawn frame by frame together. */
export interface Figure {
  /** Its folder, as `people/frank/man`. */
  readonly folder: string;
  readonly layers: readonly string[];
  readonly clips: readonly FigureClip[];
}

const SPRITE_FILE = /^(.+)\/([a-z0-9_]+)\.bmd$/;

/** Every figure of the pack, or those below the folders `kinds` names, kept as one file per clip and layer. Throws on a file outside a clip's folder and on
 *  layers of one clip that differ in length. */
export async function readFigures(
  roots: SourceRoots,
  kinds: readonly string[] = Object.keys(FIGURE_DEPTH),
): Promise<Figure[]> {
  const root = `${CLIP_SPRITES_DIR}/`;
  const wanted = (rel: string) =>
    rel.startsWith(root) && kinds.includes(rel.slice(root.length, rel.indexOf('/', root.length)));
  const files = await collectSourceFiles(roots, wanted);
  const figures = new Map<string, Map<string, Map<string, Bmd>>>();
  for (const { rel, path } of files) {
    const [, folder = '', layer = ''] = SPRITE_FILE.exec(rel.slice(root.length)) ?? [];
    const parts = folder.split('/');
    const depth = FIGURE_DEPTH[parts[0] ?? ''];
    if (depth === undefined || parts.length <= depth)
      throw new Error(`sprites: ${rel} lies in no clip's folder`);
    const figure = parts.slice(0, depth).join('/');
    const clip = parts.slice(depth).join('/');
    const clips = figures.get(figure) ?? new Map<string, Map<string, Bmd>>();
    figures.set(figure, clips);
    const byLayer = clips.get(clip) ?? new Map<string, Bmd>();
    clips.set(clip, byLayer);
    byLayer.set(layer, decodeBmd(await readFile(path)));
  }
  return [...figures].map(([folder, clips]) => ({
    folder,
    layers: [...new Set([...clips.values()].flatMap((byLayer) => [...byLayer.keys()]))].sort(),
    clips: [...clips]
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([name, byLayer]) => {
        const lengths = new Set([...byLayer.values()].map((bmd) => bmd.bobs.length));
        const [length = 0] = lengths;
        if (lengths.size !== 1) throw new Error(`sprites: the layers of ${folder}/${name} differ in length`);
        return { name, length, byLayer };
      }),
  }));
}

/** One layer of a figure as a single bob set. Every layer has the same ids: the clips follow each other by name. */
export function composeLayer(figure: Figure, layer: string): Bmd {
  return composeBmd(
    figure.clips.map(({ length, byLayer }) => {
      const bmd = byLayer.get(layer);
      return bmd === undefined ? { length } : { bmd, length };
    }),
  );
}

/** Where each clip lies in the figure's bob sets. A rule names a clip by the kind of figure and its own name
 *  (`man/baker/knead`). The kind is the figure's folder up to the first `_`, so that `soldier_spear` and
 *  `soldier_sword` play the clips of the same records. */
export function figureSequences(figure: Figure): BobSequenceSet {
  const [kind = ''] = figure.folder.slice(figure.folder.lastIndexOf('/') + 1).split('_');
  let start = 0;
  return {
    imagelib: figureLayerRef(figure.folder, 'body'),
    ...(figure.layers.includes('shadow') ? { shadowlib: figureLayerRef(figure.folder, 'shadow') } : {}),
    sequences: figure.clips.map(({ name, length }) => {
      const sequence = { name: `${kind}/${name}`, start, length };
      start += length;
      return sequence;
    }),
    source: makeSource({ file: `${CLIP_SPRITES_DIR}/${figure.folder}`, layer: 'mod' }, 'clips'),
  };
}
