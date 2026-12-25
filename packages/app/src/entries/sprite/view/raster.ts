import { type Picture, type SecondByte, shows } from '../document/picture.js';

/** A rectangle in native pixels from the entity's anchor. */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Straight-alpha RGBA pixels over a {@link Box}. */
export interface Raster extends Box {
  readonly rgba: Uint8ClampedArray<ArrayBuffer>;
}

export interface PaintStyle {
  /** 256 RGB triples, looked up by the pixel's index or, for `second`, by its second byte. */
  readonly palette: Uint8Array;
  readonly by: 'index' | 'second';
  readonly meaning: SecondByte;
  /** Pixels whose build time lies past this do not show yet; 255 shows all. */
  readonly time: number;
  readonly opacity: number;
  /** Also draw, faintly, the pixels that do not show. */
  readonly ghosts: boolean;
}

export const LATEST_TIME = 255;
const OPAQUE = 255;
const RGBA = 4;
const RGB = 3;
const GHOST_OPACITY = 0.3;

export function emptyRaster({ x, y, width, height }: Box): Raster {
  return { x, y, width, height, rgba: new Uint8ClampedArray(width * height * RGBA) };
}

/** The smallest box holding every one of `boxes` that has pixels, or null. */
export function boundsOf(boxes: readonly Box[]): Box | null {
  const real = boxes.filter(({ width, height }) => width > 0 && height > 0);
  if (real.length === 0) return null;
  const x = Math.min(...real.map((box) => box.x));
  const y = Math.min(...real.map((box) => box.y));
  const right = Math.max(...real.map((box) => box.x + box.width));
  const bottom = Math.max(...real.map((box) => box.y + box.height));
  return { x, y, width: right - x, height: bottom - y };
}

/** Draw `picture` over what `raster` holds, cut to its box. */
export function paintPicture(raster: Raster, picture: Picture, style: PaintStyle): void {
  const { palette, by, meaning, time, opacity, ghosts } = style;
  const { pixels, second, width } = picture;
  const left = Math.max(raster.x, picture.x);
  const right = Math.min(raster.x + raster.width, picture.x + width);
  const bottom = Math.min(raster.y + raster.height, picture.y + picture.height);
  for (let y = Math.max(raster.y, picture.y); y < bottom; y++) {
    let at = (y - picture.y) * width + left - picture.x;
    let to = ((y - raster.y) * raster.width + left - raster.x) * RGBA;
    for (let x = left; x < right; x++, at++, to += RGBA) {
      if (picture.drawn[at] === 0) continue;
      const value = second?.[at] ?? OPAQUE;
      const there = shows(picture, at, meaning) && (meaning === 'alpha' || value <= time);
      if (!there && !ghosts) continue;
      const cover = there && meaning === 'alpha' && by === 'index' ? value / OPAQUE : 1;
      const colour = (by === 'index' ? (pixels[at] ?? 0) : value) * RGB;
      blend(raster.rgba, to, palette, colour, cover * (there ? opacity : opacity * GHOST_OPACITY));
    }
  }
}

function blend(
  rgba: Uint8ClampedArray,
  to: number,
  palette: Uint8Array,
  colour: number,
  alpha: number,
): void {
  const under = (rgba[to + 3] ?? 0) / OPAQUE;
  const out = alpha + under * (1 - alpha);
  if (out === 0) return;
  const over = alpha / out;
  for (let channel = 0; channel < RGB; channel++) {
    rgba[to + channel] = (palette[colour + channel] ?? 0) * over + (rgba[to + channel] ?? 0) * (1 - over);
  }
  rgba[to + 3] = out * OPAQUE;
}

/** A one-bit shadow's colour in the game. */
export const SHADOW_PALETTE = new Uint8Array(256 * RGB);
/** The same in the raw view, where black would drown. */
export const RAW_SHADOW_PALETTE = new Uint8Array(256 * RGB).fill(200);

/** A second byte's colour in the raw view: 0 blue, through green, 255 yellow-white. */
export function secondBytePalette(): Uint8Array {
  const out = new Uint8Array(256 * RGB);
  for (let value = 0; value < 256; value++) {
    const share = value / OPAQUE;
    out.set([40 + 215 * share ** 1.5, 50 + 195 * share, 170 - 60 * share], value * RGB);
  }
  return out;
}
