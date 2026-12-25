import { BOB_TYPE_DOUBLE8BIT } from '@open-northland/formats/bmd/index';
import type { Picture } from '../../../../../src/entries/sprite/document/picture.js';
import { paletteIndex, SHADES } from '../../../../../src/entries/sprite/index-palette.js';
import { type Cell, picture } from '../library.js';
import { DEMO_BAND } from './colours.js';

const OPAQUE = 255;
/** An outline texel's coverage: the silhouette's anti-aliased edge. */
const EDGE_COVERAGE = 140;
const OUTLINE_SHADE = 3;

/** One frame's texels, palette index and coverage, drawn by code. */
export class FramePainter {
  readonly index: Uint8Array;
  /** Alpha, or the build time of a house's pixel. */
  readonly coverage: Uint8Array;
  readonly drawn: Uint8Array;

  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.index = new Uint8Array(width * height);
    this.coverage = new Uint8Array(width * height);
    this.drawn = new Uint8Array(width * height);
  }

  set(x: number, y: number, band: number, shade: number, coverage = OPAQUE): void {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const at = y * this.width + x;
    this.index[at] = paletteIndex(band, Math.min(SHADES - 1, Math.max(0, Math.round(shade))));
    this.coverage[at] = coverage;
    this.drawn[at] = 1;
  }

  covered(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return false;
    return this.drawn[y * this.width + x] === 1;
  }

  /** A box lit from the upper left: brightest at its left top, darkest at its right bottom. */
  box(x0: number, y0: number, x1: number, y1: number, band: number, coverage = OPAQUE): void {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) this.set(x, y, band, litShade(x0, y0, x1, y1, x, y), coverage);
    }
  }

  /** The painted frame with its top left corner at `(x, y)` from the anchor. */
  picture(x: number, y: number): Picture {
    const cells = Array.from(
      this.index,
      (index, at): Cell => (this.drawn[at] === 1 ? [index, this.coverage[at] ?? 0] : null),
    );
    return picture(BOB_TYPE_DOUBLE8BIT, x, y, this.width, cells);
  }

  /** Every transparent texel touching the silhouette becomes its soft dark edge. */
  outline(): void {
    const edge: number[] = [];
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if (this.covered(x, y)) continue;
        if (
          this.covered(x - 1, y) ||
          this.covered(x + 1, y) ||
          this.covered(x, y - 1) ||
          this.covered(x, y + 1)
        )
          edge.push(x, y);
      }
    }
    for (let i = 0; i < edge.length; i += 2)
      this.set(edge[i] ?? 0, edge[i + 1] ?? 0, DEMO_BAND.outline, OUTLINE_SHADE, EDGE_COVERAGE);
  }
}

function litShade(x0: number, y0: number, x1: number, y1: number, x: number, y: number): number {
  const u = x1 === x0 ? 0 : (x - x0) / (x1 - x0);
  const v = y1 === y0 ? 0 : (y - y0) / (y1 - y0);
  return 13 - 6 * u - 3 * v;
}
