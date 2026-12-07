import type { GalleryClip } from '@open-northland/render';

/**
 * What the sprite editor shows: a tribe's look, its head, a clip, a facing and a frame of that facing's
 * strip. Kept in the URL, so a reload returns to the same frame.
 */
export interface SpriteSelection {
  readonly tribe: number;
  /** The look's first job, which keys it among the tribe's looks. */
  readonly look: number;
  /** Index into the look's heads. */
  readonly head: number;
  /** Index into the body's clips. */
  readonly clip: number;
  /** `CR_Hum_Body` block index, 0..dirs-1. */
  readonly dir: number;
  /** Frame within the facing's strip. */
  readonly frame: number;
}

/** The URL's selection; an absent tribe or look reads as `defaults`. */
export function parseSelection(
  params: URLSearchParams,
  defaults: { readonly tribe: number; readonly look: number },
): SpriteSelection {
  return {
    tribe: params.has('tribe') ? nonNegative(params.get('tribe')) : defaults.tribe,
    look: params.has('look') ? nonNegative(params.get('look')) : defaults.look,
    head: nonNegative(params.get('head')),
    clip: nonNegative(params.get('clip')),
    dir: nonNegative(params.get('dir')),
    frame: nonNegative(params.get('frame')),
  };
}

export function writeSelection(params: URLSearchParams, selection: SpriteSelection): void {
  params.set('tribe', String(selection.tribe));
  params.set('look', String(selection.look));
  params.set('head', String(selection.head));
  params.set('clip', String(selection.clip));
  params.set('dir', String(selection.dir));
  params.set('frame', String(selection.frame));
}

/** `selection` with every index brought into the ranges of what is loaded. */
export function clampSelection(
  selection: SpriteSelection,
  headCount: number,
  clips: readonly GalleryClip[],
): SpriteSelection {
  const clipIndex = Math.min(selection.clip, Math.max(0, clips.length - 1));
  const clip = clips[clipIndex];
  return {
    ...selection,
    head: Math.min(selection.head, Math.max(0, headCount - 1)),
    clip: clipIndex,
    dir: clip === undefined ? 0 : Math.min(selection.dir, clip.dirs - 1),
    frame: clip === undefined ? 0 : Math.min(selection.frame, stripLength(clip) - 1),
  };
}

/** Frames in one facing's strip. */
export function stripLength(clip: GalleryClip): number {
  return Math.max(1, Math.floor(clip.length / Math.max(1, clip.dirs)));
}

/** The body and head bob ids of frame `frame` (wrapping) of facing `dir`'s strip. */
export function frameBobs(
  clip: GalleryClip,
  dir: number,
  frame: number,
): { readonly body: number; readonly head: number } {
  const stride = stripLength(clip);
  const offset = (dir % Math.max(1, clip.dirs)) * stride + (((frame % stride) + stride) % stride);
  return { body: clip.start + offset, head: (clip.headStart ?? clip.start) + offset };
}

/** Every body and head bob of `clip`, all facings and frames. */
export function clipBobs(clip: GalleryClip): { readonly body: number[]; readonly head: number[] } {
  const body: number[] = [];
  const head: number[] = [];
  for (let dir = 0; dir < Math.max(1, clip.dirs); dir++) {
    for (let frame = 0; frame < stripLength(clip); frame++) {
      const bobs = frameBobs(clip, dir, frame);
      body.push(bobs.body);
      head.push(bobs.head);
    }
  }
  return { body, head };
}

function nonNegative(raw: string | null): number {
  const n = raw === null ? Number.NaN : Number.parseInt(raw, 10);
  return Number.isInteger(n) && n >= 0 ? n : 0;
}
