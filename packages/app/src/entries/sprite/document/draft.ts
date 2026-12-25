import { BOB_TYPE_DOUBLE8BIT } from '@open-northland/formats/bmd/index';
import { DRAWN, type Picture, type SecondByte, shows, texelOf } from './picture.js';

/** How far outside a frame's box a stroke may start new pixels, so a stray click cannot blow it up. */
export const REACH_PX = 32;
/** The same for a frame without a box, counted from the anchor. */
export const FIRST_REACH_PX = 256;
/** The largest side a frame may grow to; the widest shipped one is 897 px. */
export const MAX_SIDE_PX = 1024;
/** Spare room taken when a stroke leaves the planes, so growing pixel by pixel copies them rarely. */
const GROWTH_PX = 16;

/**
 * A picture while a stroke paints it, addressed from the anchor. Painting outside its box enlarges it;
 * {@link finish} gives the smallest box that holds the old one and every drawn pixel.
 */
export class PictureDraft {
  private planes: Required<Picture>;
  /** What the finished box must hold besides the old one. */
  private grown: { x0: number; y0: number; x1: number; y1: number };
  /** The picture as painted so far, until the next change. */
  private finished: Picture | null;

  constructor(
    private readonly source: Picture,
    readonly meaning: SecondByte,
  ) {
    this.finished = source;
    this.planes = {
      ...source,
      pixels: source.pixels.slice(),
      drawn: source.drawn.slice(),
      second: source.second?.slice() ?? new Uint8Array(source.pixels.length),
    };
    this.grown = {
      x0: source.x,
      y0: source.y,
      x1: source.x + source.width,
      y1: source.y + source.height,
    };
  }

  get type(): number {
    return this.source.type;
  }

  get hasSecond(): boolean {
    return this.source.type === BOB_TYPE_DOUBLE8BIT;
  }

  /** Whether a pixel shows at `(x, y)`; one stored with alpha 0 does not. */
  visible(x: number, y: number): boolean {
    // The planes hold zeros for the second byte of a frame without one, which are no alpha.
    return shows(this.planes, texelOf(this.planes, x, y), this.hasSecond ? this.meaning : 'time');
  }

  index(x: number, y: number): number {
    return this.planes.pixels[texelOf(this.planes, x, y)] ?? 0;
  }

  second(x: number, y: number): number {
    return this.planes.second[texelOf(this.planes, x, y)] ?? 0;
  }

  /** Draw a pixel; false when it already was so or lies out of {@link REACH_PX}. */
  set(x: number, y: number, index: number, second: number): boolean {
    const held = texelOf(this.planes, x, y);
    if (held >= 0 && this.planes.pixels[held] === index && this.planes.second[held] === second) return false;
    if (!this.reach(x, y)) return false;
    const at = (y - this.planes.y) * this.planes.width + x - this.planes.x;
    this.planes.pixels[at] = index;
    this.planes.drawn[at] = DRAWN;
    this.planes.second[at] = second;
    this.finished = null;
    return true;
  }

  erase(x: number, y: number): boolean {
    const at = texelOf(this.planes, x, y);
    if (at < 0) return false;
    this.planes.pixels[at] = 0;
    this.planes.drawn[at] = 0;
    this.planes.second[at] = 0;
    this.finished = null;
    return true;
  }

  /** The box of the pixels drawn so far. */
  get box(): { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number } {
    return this.grown;
  }

  /** The picture as painted so far; the source itself when nothing changed. */
  finish(): Picture {
    if (this.finished !== null) return this.finished;
    const { x0, y0, x1, y1 } = this.grown;
    const cut = resized(this.planes, x0, y0, x1 - x0, y1 - y0);
    const { type, x, y, width, height, pixels, drawn, second } = cut;
    const picture = { type, x, y, width, height, pixels, drawn };
    this.finished = this.source.second === undefined ? picture : { ...picture, second };
    return this.finished;
  }

  private reach(x: number, y: number): boolean {
    const { x0, y0, x1, y1 } = this.grown;
    if (x >= x0 && y >= y0 && x < x1 && y < y1) return true;
    const { source } = this;
    const beyond = Math.max(
      source.x - x,
      source.y - y,
      x - (source.x + source.width - 1),
      y - (source.y + source.height - 1),
    );
    if (beyond > (source.width === 0 ? FIRST_REACH_PX : REACH_PX)) return false;
    const next =
      x0 === x1
        ? { x0: x, y0: y, x1: x + 1, y1: y + 1 }
        : { x0: Math.min(x0, x), y0: Math.min(y0, y), x1: Math.max(x1, x + 1), y1: Math.max(y1, y + 1) };
    if (next.x1 - next.x0 > MAX_SIDE_PX || next.y1 - next.y0 > MAX_SIDE_PX) return false;
    this.grown = next;
    const { planes } = this;
    if (x < planes.x || y < planes.y || x >= planes.x + planes.width || y >= planes.y + planes.height) {
      const left = next.x0 - GROWTH_PX;
      const top = next.y0 - GROWTH_PX;
      this.planes = resized(planes, left, top, next.x1 + GROWTH_PX - left, next.y1 + GROWTH_PX - top);
    }
    return true;
  }
}

/** The planes cut or padded to another box. */
function resized(
  from: Required<Picture>,
  x: number,
  y: number,
  width: number,
  height: number,
): Required<Picture> {
  const move = (plane: Uint8Array): Uint8Array => {
    const out = new Uint8Array(width * height);
    const left = Math.max(x, from.x);
    const right = Math.min(x + width, from.x + from.width);
    if (right <= left) return out;
    for (let row = Math.max(y, from.y); row < Math.min(y + height, from.y + from.height); row++) {
      const start = (row - from.y) * from.width - from.x;
      out.set(plane.subarray(start + left, start + right), (row - y) * width + left - x);
    }
    return out;
  };
  return {
    type: from.type,
    x,
    y,
    width,
    height,
    pixels: move(from.pixels),
    drawn: move(from.drawn),
    second: move(from.second),
  };
}
