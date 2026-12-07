import { describe, expect, it } from 'vitest';
import { differingIndices, highlightIndices } from '../../../src/entries/sprite/team-highlight.js';

const ENTRIES = 256;

function palette(set: Record<number, readonly [number, number, number]> = {}): Uint8Array {
  const p = new Uint8Array(ENTRIES * 3).fill(90);
  for (const [i, rgb] of Object.entries(set)) p.set(rgb, Number(i) * 3);
  return p;
}

describe('team highlight', () => {
  it('flags the entries any palette colours differently', () => {
    const flags = differingIndices([palette(), palette({ 160: [255, 0, 0] }), palette({ 161: [0, 0, 255] })]);
    expect([flags[159], flags[160], flags[161]]).toEqual([0, 1, 1]);
  });

  it('keeps flagged colours and greys the rest', () => {
    const flags = new Uint8Array(ENTRIES);
    flags[1] = 1;
    const out = highlightIndices(palette({ 1: [200, 10, 10], 2: [30, 60, 90] }), flags);
    expect([...out.subarray(3, 9)]).toEqual([200, 10, 10, 18, 18, 18]);
  });
});
