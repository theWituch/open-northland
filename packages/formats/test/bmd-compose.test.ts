import { describe, expect, it } from 'vitest';
import { type Bmd, composeBmd, decodeBmd, decodeBobFrame, encodeBmd } from '../src/bmd/index.js';
import { packLineControl } from './fixtures/bmd.js';

/** One 8-bit bob of a drawn row above a transparent one, then an empty slot. */
function library(colour: number, x: number): Bmd {
  return {
    version: 0,
    firstBobId: 0,
    bobCount: 2,
    generatedNonEmptyLines: 0,
    generatedEmptyLines: 0,
    generatedPackedLines: 0,
    bobs: [
      { type: 1, area: { x, y: -2, width: 2, height: 2 }, misc: 0 },
      { type: 0, area: { x: 0, y: 0, width: 0, height: 0 }, misc: 0 },
    ],
    packedLineData: Uint8Array.from([2, colour, colour + 1, 0]),
    lineControl: Uint32Array.from([packLineControl(0, 0), 0xffffffff]),
  };
}

describe('composeBmd', () => {
  it('numbers the bobs of every part in turn and keeps their pixels, anchors and empty slots', () => {
    const composed = composeBmd([
      { length: 3 },
      { bmd: library(5, 1), length: 2 },
      { bmd: library(9, 7), length: 2 },
    ]);
    expect(composed.bobs.map((bob) => bob.type)).toEqual([0, 0, 0, 1, 0, 1, 0]);
    for (const [index, colour, x] of [
      [3, 5, 1],
      [5, 9, 7],
    ] as const) {
      expect(composed.bobs[index]?.area.x).toBe(x);
      const frame = decodeBobFrame(composed, index);
      expect([...frame.pixels]).toEqual([colour, colour + 1, 0, 0]);
      expect([...frame.mask]).toEqual([255, 255, 0, 0]);
    }
    expect(decodeBmd(encodeBmd(composed))).toEqual(composed);
  });

  it('refuses a part of another length', () => {
    expect(() => composeBmd([{ bmd: library(5, 1), length: 3 }])).toThrow(/2 bobs, not 3/);
  });
});
