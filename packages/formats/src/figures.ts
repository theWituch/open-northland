/**
 * The figures of a data pack: folders of `sprites/` whose clips are kept as one `.bmd` per layer. The
 * converter and the sprite editor both number their frames through this module.
 */

import { type BobSequenceSet, CLIP_SPRITES_DIR, figureLayerRef } from '@open-northland/data';
import { makeSource } from './ini.js';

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

/** The first folders below `sprites/`. */
export const FIGURE_KINDS: readonly string[] = Object.keys(FIGURE_DEPTH);

/** One layer of one clip, `Content` what the caller holds of its file. */
export interface ClipLayer<Content> {
  /** The file's path below the data root. */
  readonly path: string;
  /** The number of its frames. */
  readonly length: number;
  readonly content: Content;
}

export interface FigureClip<Content = unknown> {
  /** Below the figure's folder, as `baker/knead`. */
  readonly name: string;
  readonly length: number;
  readonly byLayer: ReadonlyMap<string, Content>;
}

/** The sprites of one folder: the clips, each a few layers drawn frame by frame together. */
export interface Figure<Content = unknown> {
  /** Its folder below `sprites/`, as `people/frank/man`. */
  readonly folder: string;
  readonly layers: readonly string[];
  /** By name, which is also the order their frames are numbered in. */
  readonly clips: readonly FigureClip<Content>[];
}

const SPRITE_FILE = new RegExp(`^${CLIP_SPRITES_DIR}/(.+)/([a-z0-9_]+)\\.bmd$`);

/** The figures `files` make. Throws on a file outside a clip's folder and on layers of one clip that differ in length. */
export function figuresOf<Content>(files: Iterable<ClipLayer<Content>>): Figure<Content>[] {
  const figures = new Map<string, Map<string, Map<string, ClipLayer<Content>>>>();
  for (const file of files) {
    const [, folder = '', layer = ''] = SPRITE_FILE.exec(file.path) ?? [];
    const parts = folder.split('/');
    const depth = FIGURE_DEPTH[parts[0] ?? ''];
    if (depth === undefined || parts.length <= depth)
      throw new Error(`sprites: ${file.path} lies in no clip's folder`);
    const figure = parts.slice(0, depth).join('/');
    const clip = parts.slice(depth).join('/');
    const clips = figures.get(figure) ?? new Map<string, Map<string, ClipLayer<Content>>>();
    figures.set(figure, clips);
    const byLayer = clips.get(clip) ?? new Map<string, ClipLayer<Content>>();
    clips.set(clip, byLayer);
    byLayer.set(layer, file);
  }
  return [...figures].map(([folder, clips]) => ({
    folder,
    layers: [...new Set([...clips.values()].flatMap((byLayer) => [...byLayer.keys()]))].sort(),
    clips: [...clips]
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([name, byLayer]) => {
        const lengths = new Set([...byLayer.values()].map(({ length }) => length));
        const [length = 0] = lengths;
        if (lengths.size !== 1) throw new Error(`sprites: the layers of ${folder}/${name} differ in length`);
        return {
          name,
          length,
          byLayer: new Map([...byLayer].map(([layer, { content }]) => [layer, content])),
        };
      }),
  }));
}

/** The frames of one clip among those of its figure's bob sets. */
export interface ClipRange {
  readonly start: number;
  readonly length: number;
}

/** Where each clip of a figure lies in its bob sets, by name. */
export function clipRanges({ clips }: Pick<Figure, 'clips'>): Map<string, ClipRange> {
  const ranges = new Map<string, ClipRange>();
  let start = 0;
  for (const { name, length } of clips) {
    ranges.set(name, { start, length });
    start += length;
  }
  return ranges;
}

/** Where each clip lies in the figure's bob sets. A rule names a clip by the kind of figure and its own name
 *  (`man/baker/knead`). The kind is the figure's folder up to the first `_`, so that `soldier_spear` and
 *  `soldier_sword` play the clips of the same records. */
export function figureSequences(figure: Figure): BobSequenceSet {
  const [kind = ''] = figure.folder.slice(figure.folder.lastIndexOf('/') + 1).split('_');
  return {
    imagelib: figureLayerRef(figure.folder, 'body'),
    ...(figure.layers.includes('shadow') ? { shadowlib: figureLayerRef(figure.folder, 'shadow') } : {}),
    sequences: [...clipRanges(figure)].map(([name, range]) => ({ name: `${kind}/${name}`, ...range })),
    source: makeSource({ file: `${CLIP_SPRITES_DIR}/${figure.folder}`, layer: 'mod' }, 'clips'),
  };
}
