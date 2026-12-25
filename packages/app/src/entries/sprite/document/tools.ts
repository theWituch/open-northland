import { BOB_MASK_INDEX, BOB_TYPE_1BIT } from '@open-northland/formats/bmd/index';
import { BANDS, bandOf, paletteIndex, SHADES, shadeOf } from '../index-palette.js';
import type { PictureDraft } from './draft.js';

/** The tools address band and shade, never a raw index. */
export type ToolId = 'pencil' | 'eraser' | 'recolour' | 'lighten' | 'darken' | 'eyedropper';

/** What the tools paint: the colour, or the second byte of a double-byte frame. */
export type Channel = 'colour' | 'second';

export interface Brush {
  readonly band: number;
  readonly shade: number;
  /** The alpha or build time a new pixel gets, and the one the second channel paints. */
  readonly second: number;
}

const MAX_SECOND = 255;
/** An alpha of 0 would hide the pixel, which is the eraser's work. */
const MIN_ALPHA = 1;
/** How much lighten and darken move a second byte in one stroke. */
const SECOND_STEP = 8;

/**
 * Apply a brush tool to one pixel; false when nothing changed. A colour tool keeps the second byte of a
 * pixel that shows, and only the pencil touches one that does not. A one-bit shadow has no colours: the
 * pencil and the eraser are its tools.
 */
export function applyTool(
  draft: PictureDraft,
  tool: ToolId,
  channel: Channel,
  x: number,
  y: number,
  brush: Brush,
): boolean {
  if (tool === 'eyedropper') return false;
  if (tool === 'eraser') return draft.erase(x, y);
  const visible = draft.visible(x, y);
  if (draft.type === BOB_TYPE_1BIT) return tool === 'pencil' && draft.set(x, y, BOB_MASK_INDEX, 0);
  if (channel === 'second' && draft.hasSecond) {
    if (!visible || tool === 'recolour') return false;
    const step = tool === 'lighten' ? SECOND_STEP : -SECOND_STEP;
    const next = tool === 'pencil' ? brush.second : draft.second(x, y) + step;
    return draft.set(x, y, draft.index(x, y), clampSecond(draft, next));
  }
  if (!visible) {
    const second = draft.hasSecond ? clampSecond(draft, brush.second) : 0;
    return tool === 'pencil' && draft.set(x, y, paletteIndex(brush.band, brush.shade), second);
  }
  return draft.set(x, y, recoloured(draft.index(x, y), tool, brush), draft.second(x, y));
}

function clampSecond(draft: PictureDraft, value: number): number {
  return Math.min(MAX_SECOND, Math.max(draft.meaning === 'alpha' ? MIN_ALPHA : 0, value));
}

function recoloured(index: number, tool: 'pencil' | 'recolour' | 'lighten' | 'darken', brush: Brush): number {
  switch (tool) {
    case 'pencil':
      return paletteIndex(brush.band, brush.shade);
    case 'recolour':
      return paletteIndex(brush.band, shadeOf(index));
    case 'lighten':
      return paletteIndex(bandOf(index), Math.min(SHADES - 1, shadeOf(index) + 1));
    case 'darken':
      return paletteIndex(bandOf(index), Math.max(0, shadeOf(index) - 1));
  }
}

/** Move every visible pixel of band `from` to band `to`, keeping shades and second bytes. */
export function recolourBand(draft: PictureDraft, from: number, to: number): void {
  if (from === to || to < 0 || to >= BANDS) return;
  const { x0, y0, x1, y1 } = draft.box;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const index = draft.index(x, y);
      if (bandOf(index) !== from || !draft.visible(x, y)) continue;
      draft.set(x, y, paletteIndex(to, shadeOf(index)), draft.second(x, y));
    }
  }
}

/** Visit every pixel of the line from `(x0, y0)` to `(x1, y1)`, both ends included, so a fast drag
 *  leaves no gaps. */
export function lineTexels(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  visit: (x: number, y: number) => void,
): void {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (;;) {
    visit(x, y);
    if (x === x1 && y === y1) return;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}
