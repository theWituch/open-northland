import { BOB_TYPE_TIMEMASK, decodeBmd, encodeBmd } from '@open-northland/formats/bmd/index';
import { describe, expect, it } from 'vitest';
import { movedPicture, samePicture } from '../../../../src/entries/sprite/document/picture.js';
import { bmdBytes, cellAt, DOUBLE, EMPTY, library, PLAIN, SHADOW } from '../support/library.js';

const FIRST = 40;
const open = () => library([PLAIN, EMPTY, DOUBLE, SHADOW], FIRST);

describe('LibraryDocument', () => {
  it('names frames by their bob id and keeps the index under an alpha of 0', () => {
    const doc = open();
    expect(doc.has(FIRST - 1)).toBe(false);
    expect(doc.picture(FIRST + 4)).toBeNull();
    expect([doc.filled(FIRST), doc.filled(FIRST + 1)]).toEqual([true, false]);
    expect(cellAt(doc, FIRST + 2, 0, 0)).toEqual([0x42, 0]);
  });

  it('is changed only while a frame draws other than saved', () => {
    const doc = open();
    const moved = movedPicture(PLAIN, 1, 0);
    doc.put(FIRST, moved);
    expect(doc.changedBobs).toEqual([FIRST]);
    expect(doc.boxOf(FIRST)).toMatchObject({ x: 0, y: -2 });
    doc.put(FIRST, movedPicture(moved, -1, 0));
    expect(doc.dirty).toBe(false);
  });

  it('encodes the changes, reads them back and is unchanged once saved', () => {
    const doc = open();
    doc.put(FIRST, movedPicture(PLAIN, 0, 5));
    const bytes = doc.encode();
    expect(doc.readsBackFrom(bytes)).toBe(true);
    expect(doc.readsBackFrom(doc.savedBytes)).toBe(false);
    doc.saved(bytes);
    expect(doc.dirty).toBe(false);
    expect(doc.picture(FIRST)).toMatchObject({ x: -1, y: 3 });
  });

  it('carries its changes over a file whose other frames changed', () => {
    const doc = open();
    const mine = movedPicture(PLAIN, 0, 5);
    doc.put(FIRST, mine);
    const theirs = movedPicture(SHADOW, 2, 0);
    expect(doc.rebase(bmdBytes([PLAIN, EMPTY, DOUBLE, theirs], FIRST))).toEqual([]);
    expect(doc.changedBobs).toEqual([FIRST]);
    expect(doc.boxOf(FIRST + 3)).toMatchObject({ x: 2 });
  });

  it('is unchanged when the file already has its change', () => {
    const doc = open();
    const mine = movedPicture(PLAIN, 0, 5);
    doc.put(FIRST, mine);
    expect(doc.rebase(bmdBytes([mine, EMPTY, DOUBLE, SHADOW], FIRST))).toEqual([]);
    expect(doc.dirty).toBe(false);
  });

  it('names a frame changed on both sides and drops it only when told to', () => {
    const doc = open();
    doc.put(FIRST, movedPicture(PLAIN, 0, 5));
    doc.put(FIRST + 3, movedPicture(SHADOW, 1, 1));
    const disk = bmdBytes([movedPicture(PLAIN, 9, 9), EMPTY, DOUBLE, SHADOW], FIRST);
    expect(doc.rebase(disk)).toEqual([FIRST]);
    expect(doc.boxOf(FIRST)).toMatchObject({ y: 3 });
    expect(doc.rebase(disk, true)).toEqual([FIRST]);
    expect(doc.boxOf(FIRST)).toMatchObject({ x: 8, y: 7 });
    expect(doc.changedBobs).toEqual([FIRST + 3]);
  });

  it('only shows a library holding a time mask', () => {
    const bmd = decodeBmd(bmdBytes([PLAIN, SHADOW]));
    const [first, ...rest] = bmd.bobs;
    if (first === undefined) throw new Error('no bob');
    const bobs = [{ ...first, type: BOB_TYPE_TIMEMASK }, ...rest];
    const doc = library([PLAIN]);
    expect(doc.readOnly).toBe(false);
    doc.saved(encodeBmd({ ...bmd, bobs }));
    expect(doc.readOnly).toBe(true);
  });
});

describe('samePicture', () => {
  it('ignores how far the box reaches and sees an alpha', () => {
    const loose = {
      ...PLAIN,
      width: 3,
      pixels: Uint8Array.from([0x25, 0, 0, 0x26, 0x31, 0]),
      drawn: Uint8Array.from([255, 0, 0, 255, 255, 0]),
    };
    expect(samePicture(PLAIN, loose)).toBe(true);
    expect(samePicture(DOUBLE, { ...DOUBLE, second: Uint8Array.from([0, 101, 255]) })).toBe(false);
  });
});
