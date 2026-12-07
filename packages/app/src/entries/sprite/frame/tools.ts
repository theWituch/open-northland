import { BANDS, bandOf, paletteIndex, SHADES, shadeOf } from '../index-palette.js';
import { type FrameBuffer, FULL_COVERAGE } from './buffer.js';

/** The tools address band and shade, never a raw index. */
export type ToolId = 'pencil' | 'eraser' | 'recolour' | 'lighten' | 'darken' | 'eyedropper';

export interface BandShade {
  readonly band: number;
  readonly shade: number;
}

/**
 * Apply a brush tool to one frame-local texel; false when nothing changed. Pencil paints the brush's
 * band and shade; recolour moves a covered texel to the brush's band keeping its shade; lighten and
 * darken step a covered texel's shade within its band; the eyedropper writes nothing ({@link pick}).
 */
export function applyTool(
  buffer: FrameBuffer,
  tool: ToolId,
  x: number,
  y: number,
  brush: BandShade,
): boolean {
  if (!buffer.contains(x, y)) return false;
  const coverage = buffer.coverage(x, y);
  const index = buffer.index(x, y);
  switch (tool) {
    case 'pencil':
      return buffer.set(x, y, paletteIndex(brush.band, brush.shade), FULL_COVERAGE);
    case 'eraser':
      return buffer.set(x, y, 0, 0);
    case 'recolour':
      return coverage > 0 && buffer.set(x, y, paletteIndex(brush.band, shadeOf(index)), coverage);
    case 'lighten':
    case 'darken': {
      if (coverage === 0) return false;
      const step = tool === 'lighten' ? 1 : -1;
      const shade = Math.min(SHADES - 1, Math.max(0, shadeOf(index) + step));
      return buffer.set(x, y, paletteIndex(bandOf(index), shade), coverage);
    }
    case 'eyedropper':
      return false;
  }
}

/** The band and shade of a covered texel, or null for a transparent or outside one. */
export function pick(buffer: FrameBuffer, x: number, y: number): BandShade | null {
  if (!buffer.contains(x, y) || buffer.coverage(x, y) === 0) return null;
  const index = buffer.index(x, y);
  return { band: bandOf(index), shade: shadeOf(index) };
}

/** Move every covered texel of band `from` to band `to`, keeping shades; false when none moved. */
export function recolourBand(buffer: FrameBuffer, from: number, to: number): boolean {
  if (from === to || to < 0 || to >= BANDS) return false;
  let changed = false;
  for (let y = 0; y < buffer.height; y++) {
    for (let x = 0; x < buffer.width; x++) {
      const coverage = buffer.coverage(x, y);
      const index = buffer.index(x, y);
      if (coverage === 0 || bandOf(index) !== from) continue;
      changed = buffer.set(x, y, paletteIndex(to, shadeOf(index)), coverage) || changed;
    }
  }
  return changed;
}

/** Visit every texel of the line from `(x0, y0)` to `(x1, y1)`, both ends included, so a fast drag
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
