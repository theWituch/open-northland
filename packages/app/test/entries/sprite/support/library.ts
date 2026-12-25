import {
  BOB_TYPE_1BIT,
  BOB_TYPE_8BIT,
  BOB_TYPE_DOUBLE8BIT,
  BOB_TYPE_EMPTY,
  encodeBmd,
  replaceBobFrames,
} from '@open-northland/formats/bmd/index';
import { LibraryDocument } from '../../../../src/entries/sprite/document/library-document.js';
import { type Picture, replacementOf, texelOf } from '../../../../src/entries/sprite/document/picture.js';

/** A pixel of a test picture: `[index, second byte]`, or null where nothing is drawn. */
export type Cell = readonly [number, number] | null;

/** A picture whose rows are `cells` cut every `width`; double-byte ones keep the second bytes. */
export function picture(type: number, x: number, y: number, width: number, cells: readonly Cell[]): Picture {
  const plane = (value: (cell: NonNullable<Cell>) => number) =>
    Uint8Array.from(cells, (cell) => (cell === null ? 0 : value(cell)));
  return {
    type,
    x,
    y,
    width,
    height: width === 0 ? 0 : cells.length / width,
    pixels: plane(([index]) => index),
    drawn: plane(() => 255),
    ...(type === BOB_TYPE_DOUBLE8BIT ? { second: plane(([, second]) => second) } : {}),
  };
}

export const EMPTY = picture(BOB_TYPE_EMPTY, 0, 0, 0, []);
/** Two by two at `(-1, -2)`, its top right pixel missing. */
export const PLAIN = picture(BOB_TYPE_8BIT, -1, -2, 2, [[0x25, 0], null, [0x26, 0], [0x31, 0]]);
/** One row at the anchor: alpha 0 over a kept index, then 100 and 255. */
export const DOUBLE = picture(BOB_TYPE_DOUBLE8BIT, 0, 0, 3, [
  [0x42, 0],
  [0x43, 100],
  [0x44, 255],
]);
export const SHADOW = picture(BOB_TYPE_1BIT, 0, 0, 2, [
  [255, 0],
  [255, 0],
]);

/** The bytes of a `.bmd` holding `pictures` from bob `firstBob` on. */
export function bmdBytes(pictures: readonly Picture[], firstBob = 0): Uint8Array {
  const area = { x: 0, y: 0, width: 0, height: 0 };
  const empty = {
    version: 0,
    firstBobId: firstBob,
    bobCount: pictures.length,
    generatedNonEmptyLines: 0,
    generatedEmptyLines: 0,
    generatedPackedLines: 0,
    bobs: pictures.map(() => ({ type: BOB_TYPE_EMPTY, area, misc: 0 })),
    packedLineData: new Uint8Array(0),
    lineControl: new Uint32Array(0),
  };
  return encodeBmd(replaceBobFrames(empty, new Map(pictures.map((p, slot) => [slot, replacementOf(p)]))));
}

export function library(pictures: readonly Picture[], firstBob = 0, path = 'Data/test.bmd'): LibraryDocument {
  return new LibraryDocument(path, bmdBytes(pictures, firstBob));
}

/** What `bob` draws at `(x, y)` from the anchor: `[index, second byte]`, or null. */
export function cellAt(document: LibraryDocument, bob: number, x: number, y: number): Cell {
  const shown = document.picture(bob);
  const at = shown === null ? -1 : texelOf(shown, x, y);
  return shown === null || at < 0 ? null : [shown.pixels[at] ?? 0, shown.second?.[at] ?? 0];
}
