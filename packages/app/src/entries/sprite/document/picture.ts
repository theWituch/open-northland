import {
  type Bmd,
  BOB_ALPHA_OPAQUE,
  BOB_TYPE_EMPTY,
  type BobReplacement,
  decodeBobFrame,
} from '@open-northland/formats/bmd/index';

/**
 * One frame of a sprite library as it is stored, never written once made. Its box lies relative to the
 * entity's anchor. A drawn pixel may still show nothing: `second` can be an alpha of 0, whose index the
 * file keeps, so {@link drawn} and not the alpha says what exists.
 */
export interface Picture {
  /** The stored bob type (`BOB_TYPE_*`); an empty slot has no pixels. */
  readonly type: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** Row-major palette indices, 0 where nothing is drawn. */
  readonly pixels: Uint8Array;
  /** Row-major, nonzero where a pixel is drawn. */
  readonly drawn: Uint8Array;
  /** Row-major second bytes, alpha or build time; only double-byte and time-mask frames have them. */
  readonly second?: Uint8Array;
}

/** What a library's second byte means where it is drawn. */
export type SecondByte = 'alpha' | 'time';

export function readPicture(bmd: Bmd, slot: number): Picture {
  const bob = bmd.bobs[slot];
  // The 'alpha' reading would drop the pixels stored with alpha 0.
  const { width, height, pixels, mask, time } = decodeBobFrame(bmd, slot, 'time');
  return {
    type: bob?.type ?? BOB_TYPE_EMPTY,
    x: bob?.area.x ?? 0,
    y: bob?.area.y ?? 0,
    width,
    height,
    pixels,
    drawn: mask,
    ...(time === undefined ? {} : { second: time }),
  };
}

export function replacementOf(picture: Picture): BobReplacement {
  const { type, x, y, width, height, pixels, drawn, second } = picture;
  return {
    type,
    x,
    y,
    frame: { width, height, pixels, mask: drawn, ...(second === undefined ? {} : { time: second }) },
  };
}

/** Whether both draw the same pixels at the same places; how far their boxes reach does not matter. */
export function samePicture(a: Picture, b: Picture): boolean {
  if (a === b) return true;
  if (a.type !== b.type) return false;
  const x0 = Math.min(a.x, b.x);
  const y0 = Math.min(a.y, b.y);
  const x1 = Math.max(a.x + a.width, b.x + b.width);
  const y1 = Math.max(a.y + a.height, b.y + b.height);
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const at = texelOf(a, x, y);
      const bt = texelOf(b, x, y);
      if (at < 0 || bt < 0) {
        if (at !== bt) return false;
        continue;
      }
      if (a.pixels[at] !== b.pixels[bt] || a.second?.[at] !== b.second?.[bt]) return false;
    }
  }
  return true;
}

/** The place in the planes of the pixel drawn at `(x, y)` from the anchor, or -1 where none is. */
export function texelOf(picture: Picture, x: number, y: number): number {
  const column = x - picture.x;
  const row = y - picture.y;
  if (column < 0 || row < 0 || column >= picture.width || row >= picture.height) return -1;
  const at = row * picture.width + column;
  return picture.drawn[at] === 0 ? -1 : at;
}

/** Whether the pixel at `at` shows once the thing it draws stands finished. */
export function shows(picture: Picture, at: number, meaning: SecondByte): boolean {
  return at >= 0 && (meaning === 'time' || picture.second?.[at] !== 0);
}

export function movedPicture(picture: Picture, dx: number, dy: number): Picture {
  return { ...picture, x: picture.x + dx, y: picture.y + dy };
}

/** The bytes a picture's planes hold, for budgets. */
export function pictureBytes(picture: Picture): number {
  return picture.pixels.length + picture.drawn.length + (picture.second?.length ?? 0);
}

export const DRAWN = BOB_ALPHA_OPAQUE;
