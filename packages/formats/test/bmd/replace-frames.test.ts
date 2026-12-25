import { describe, expect, it } from 'vitest';
import {
  type Bmd,
  BOB_ALPHA_OPAQUE,
  BOB_MASK_INDEX,
  BOB_TYPE_1BIT,
  BOB_TYPE_8BIT,
  BOB_TYPE_DOUBLE8BIT,
  BOB_TYPE_EMPTY,
  type BobReplacement,
  decodeBmd,
  decodeBobFrame,
  encodeBmd,
  replaceBobFrames,
} from '../../src/bmd/index.js';

const EMPTY_SET: Bmd = {
  version: 0,
  firstBobId: 40,
  bobCount: 3,
  generatedNonEmptyLines: 0,
  generatedEmptyLines: 0,
  generatedPackedLines: 0,
  bobs: Array.from({ length: 3 }, () => ({
    type: BOB_TYPE_EMPTY,
    area: { x: 0, y: 0, width: 0, height: 0 },
    misc: 0,
  })),
  packedLineData: new Uint8Array(0),
  lineControl: new Uint32Array(0),
};

/** A picture from `[index, second]` pairs per pixel; `null` is a pixel that is not drawn. */
function picture(
  type: number,
  width: number,
  cells: readonly (readonly [number, number] | null)[],
): BobReplacement {
  return {
    type,
    x: -3,
    y: -7,
    frame: {
      width,
      height: cells.length / width,
      pixels: Uint8Array.from(cells, (cell) => cell?.[0] ?? 0),
      mask: Uint8Array.from(cells, (cell) => (cell === null ? 0 : BOB_ALPHA_OPAQUE)),
      ...(type === BOB_TYPE_DOUBLE8BIT ? { time: Uint8Array.from(cells, (cell) => cell?.[1] ?? 0) } : {}),
    },
  };
}

const plain = picture(BOB_TYPE_8BIT, 3, [null, [5, 0], null, null, null, null, [0, 0], null, [9, 0]]);
const soft = picture(BOB_TYPE_DOUBLE8BIT, 2, [[7, 0], [8, 255], null, [0, 12]]);
const shadow = picture(BOB_TYPE_1BIT, 3, [[BOB_MASK_INDEX, 0], null, [BOB_MASK_INDEX, 0]]);

const reread = (bmd: Bmd): Bmd => decodeBmd(encodeBmd(bmd));

describe('replaceBobFrames', () => {
  it('stores each kind of picture so that it reads back the same', () => {
    const bmd = reread(replaceBobFrames(EMPTY_SET, new Map([plain, soft, shadow].entries())));
    [plain, soft, shadow].forEach((expected, index) => {
      expect(decodeBobFrame(bmd, index, 'time')).toEqual(expected.frame);
      expect(bmd.bobs[index]).toMatchObject({ type: expected.type, area: { x: -3, y: -7 } });
    });
    expect(bmd.firstBobId).toBe(40);
  });

  it('splits runs longer than a control byte can count', () => {
    const cells = Array.from({ length: 600 }, (_, i) =>
      i < 300 || i >= 500 ? ([i & 0xff, 0] as const) : null,
    );
    const wide = picture(BOB_TYPE_8BIT, 600, cells);
    expect(decodeBobFrame(replaceBobFrames(EMPTY_SET, new Map([[1, wide]])), 1)).toEqual(wide.frame);
  });

  it('keeps the packed bytes of the other bobs, also when a picture before them grows', () => {
    const before = replaceBobFrames(EMPTY_SET, new Map([plain, soft, shadow].entries()));
    const after = replaceBobFrames(before, new Map([[0, picture(BOB_TYPE_8BIT, 4, Array(16).fill([1, 0]))]]));
    expect(decodeBobFrame(after, 1, 'time')).toEqual(soft.frame);
    expect(decodeBobFrame(after, 2)).toEqual(shadow.frame);
    expect(replaceBobFrames(after, new Map([[0, plain]]))).toEqual(before);
  });

  it('empties a slot', () => {
    const before = replaceBobFrames(EMPTY_SET, new Map([[1, plain]]));
    const emptied = replaceBobFrames(before, new Map([[1, { ...plain, type: BOB_TYPE_EMPTY }]]));
    expect(emptied).toEqual(EMPTY_SET);
  });

  it('refuses a picture the format cannot hold', () => {
    const far = Array.from({ length: 1025 }, (_, i) => (i === 1024 ? ([1, 0] as const) : null));
    const tooFar = picture(BOB_TYPE_8BIT, 1025, far);
    expect(() => replaceBobFrames(EMPTY_SET, new Map([[0, tooFar]]))).toThrow(/column 1024/);
    const noSecond = { ...plain, type: BOB_TYPE_DOUBLE8BIT };
    expect(() => replaceBobFrames(EMPTY_SET, new Map([[0, noSecond]]))).toThrow(/second byte/);
    expect(() => replaceBobFrames(EMPTY_SET, new Map([[3, plain]]))).toThrow(/out of range/);
    const huge = picture(BOB_TYPE_8BIT, 1000, Array(4_300_000).fill([1, 0]));
    expect(() => replaceBobFrames(EMPTY_SET, new Map([[0, huge]]))).toThrow(/can address/);
  });
});
