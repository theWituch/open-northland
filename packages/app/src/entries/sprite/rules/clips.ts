import type { BobSeqRow } from '@open-northland/content/ir/rows';
import { clipRanges, type Figure } from '@open-northland/formats/figures';
import type { GalleryClip, SpriteAtlas } from '@open-northland/render';
import { buildGalleryClips } from '../../anim/cells.js';
import type { LayerPictures } from '../document/layer-pictures.js';

/** One picture of a house under construction, drawn while its progress lies in the window. */
export interface BuildStage {
  readonly bob: number;
  /** The stage's shadow, a bob of the house's own figure. */
  readonly shadowBob?: number;
  readonly fromPct: number;
  readonly toPct: number;
}

/** What one step of a clip draws. */
export interface ClipFrame {
  readonly bob: number;
  /** The head's bob, where the look has a head apart. */
  readonly head?: number;
  readonly stages?: readonly BuildStage[];
}

/** A named strip of frames for each facing; one without facings has a single strip. */
export interface SpriteClip {
  readonly label: string;
  readonly strips: readonly (readonly ClipFrame[])[];
}

/** The bobs of `lists` as a clip, or none when no list names a frame of the figure `body` belongs to. */
export function clipOf(
  label: string,
  lists: readonly (readonly number[])[],
  body: LayerPictures,
): SpriteClip[] {
  const strips = lists.map((bobs) =>
    bobs.filter((bob) => body.placeOf(bob) !== null).map((bob) => ({ bob })),
  );
  return strips.some((strip) => strip.length > 0) ? [{ label, strips }] : [];
}

/** The figure's own clips frame by frame, empty slots included, then all of them in one strip. */
export function everyClip(figure: Pick<Figure, 'clips'>): SpriteClip[] {
  // A head shares its body's bob id.
  const clips = [...clipRanges(figure)].map(([label, { start, length }]) => ({
    label,
    strips: [Array.from({ length }, (_, at): ClipFrame => ({ bob: start + at, head: start + at }))],
  }));
  if (clips.length < 2) return clips;
  return [...clips, { label: 'every clip in turn', strips: [clips.flatMap(({ strips }) => strips.flat())] }];
}

/** `[bobseq]` rows as clips cut into their facings, a head drawn beside the body where there is one. */
export function sequenceClips(rows: readonly BobSeqRow[], head: LayerPictures | null): SpriteClip[] {
  return buildGalleryClips(rows, head === null ? undefined : atlasOf(head)).map((clip) => ({
    label: clip.label,
    strips: stripsOf(clip, head !== null),
  }));
}

function stripsOf(clip: GalleryClip, headed: boolean): ClipFrame[][] {
  const facings = Math.max(1, clip.dirs);
  const stride = Math.floor(clip.length / facings);
  const headStart = clip.headStart ?? clip.start;
  return Array.from({ length: facings }, (_, facing) =>
    Array.from({ length: stride }, (_, step) => {
      const at = facing * stride + step;
      return { bob: clip.start + at, ...(headed ? { head: headStart + at } : {}) };
    }),
  );
}

/** The layer's frame boxes in the shape the game's own clip joins read. */
function atlasOf(layer: LayerPictures): SpriteAtlas {
  const frames = new Map<
    number,
    { x: number; y: number; width: number; height: number; offsetX: number; offsetY: number }
  >();
  for (let bob = 0; bob < layer.length; bob++) {
    const box = layer.boxOf(bob);
    if (box === undefined) continue;
    frames.set(bob, { x: 0, y: 0, width: box.width, height: box.height, offsetX: box.x, offsetY: box.y });
  }
  return { width: 0, height: 0, frames };
}
