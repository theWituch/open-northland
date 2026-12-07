import { describe, expect, it } from 'vitest';
import { FrameBuffer, FULL_COVERAGE, TEXEL_BYTES } from '../../../../src/entries/sprite/frame/buffer.js';
import { applyTool, pick, recolourBand } from '../../../../src/entries/sprite/frame/tools.js';

/** A 3x1 frame on a 5x1 page: texels (band 2 shade 15), (band 2 shade 0), (transparent). */
function frame(): FrameBuffer {
  const page = new Uint8Array(5 * TEXEL_BYTES);
  page.set([0x2f, FULL_COVERAGE, 0x20, 128, 0x2f, 0], 1 * TEXEL_BYTES);
  return new FrameBuffer(page, 5, { x: 1, y: 0, width: 3, height: 1 });
}

describe('band and shade tools', () => {
  it('paints the brush band and shade fully covered, and erases to transparent', () => {
    const f = frame();
    applyTool(f, 'pencil', 2, 0, { band: 7, shade: 3 });
    expect([f.index(2, 0), f.coverage(2, 0)]).toEqual([0x73, FULL_COVERAGE]);
    applyTool(f, 'eraser', 0, 0, { band: 0, shade: 0 });
    expect(f.coverage(0, 0)).toBe(0);
  });

  it('recolours a covered texel to the brush band keeping its shade and coverage', () => {
    const f = frame();
    applyTool(f, 'recolour', 1, 0, { band: 9, shade: 4 });
    expect([f.index(1, 0), f.coverage(1, 0)]).toEqual([0x90, 128]);
    expect(applyTool(f, 'recolour', 2, 0, { band: 9, shade: 4 })).toBe(false);
  });

  it('steps shade within the band and stops at its ends', () => {
    const f = frame();
    expect(applyTool(f, 'lighten', 0, 0, { band: 0, shade: 0 })).toBe(false);
    expect(applyTool(f, 'darken', 1, 0, { band: 0, shade: 0 })).toBe(false);
    applyTool(f, 'darken', 0, 0, { band: 0, shade: 0 });
    applyTool(f, 'lighten', 1, 0, { band: 0, shade: 0 });
    expect([f.index(0, 0), f.index(1, 0)]).toEqual([0x2e, 0x21]);
  });

  it('picks band and shade only from covered texels', () => {
    const f = frame();
    expect(pick(f, 0, 0)).toEqual({ band: 2, shade: 15 });
    expect(pick(f, 2, 0)).toBeNull();
  });

  it('moves a whole band keeping shades and leaves transparent texels alone', () => {
    const f = frame();
    expect(recolourBand(f, 2, 5)).toBe(true);
    expect([f.index(0, 0), f.index(1, 0), f.index(2, 0)]).toEqual([0x5f, 0x50, 0x2f]);
  });
});
