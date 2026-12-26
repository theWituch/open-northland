import { BOB_TYPE_TIMEMASK, decodeBmd, encodeBmd } from '@open-northland/formats/bmd/index';
import { describe, expect, it } from 'vitest';
import { ClipFile } from '../../../../src/entries/sprite/document/clip-file.js';
import { movedPicture, samePicture } from '../../../../src/entries/sprite/document/picture.js';
import { bmdBytes, cellAt, DOUBLE, EMPTY, PLAIN, SHADOW } from '../support/clip.js';

const open = () => new ClipFile('sprites/a.bmd', bmdBytes([PLAIN, EMPTY, DOUBLE, SHADOW]));

describe('ClipFile', () => {
  it('counts frames from 0 and keeps the index under an alpha of 0', () => {
    const doc = open();
    expect(doc.picture(4)).toBeNull();
    expect([doc.filled(0), doc.filled(1)]).toEqual([true, false]);
    expect(cellAt(doc, 2, 0, 0)).toEqual([0x42, 0]);
  });

  it('is changed only while a frame draws other than saved', () => {
    const doc = open();
    const moved = movedPicture(PLAIN, 1, 0);
    doc.put(0, moved);
    expect(doc.changedFrames).toEqual([0]);
    expect(doc.boxOf(0)).toMatchObject({ x: 0, y: -2 });
    doc.put(0, movedPicture(moved, -1, 0));
    expect(doc.dirty).toBe(false);
  });

  it('encodes the changes, reads them back and is unchanged once saved', () => {
    const doc = open();
    doc.put(0, movedPicture(PLAIN, 0, 5));
    const bytes = doc.encode();
    expect(doc.readsBackFrom(bytes)).toBe(true);
    expect(doc.readsBackFrom(doc.savedBytes)).toBe(false);
    doc.saved(bytes);
    expect(doc.dirty).toBe(false);
    expect(doc.picture(0)).toMatchObject({ x: -1, y: 3 });
  });

  it('carries its changes over a file whose other frames changed', () => {
    const doc = open();
    const mine = movedPicture(PLAIN, 0, 5);
    doc.put(0, mine);
    const theirs = movedPicture(SHADOW, 2, 0);
    expect(doc.rebase(bmdBytes([PLAIN, EMPTY, DOUBLE, theirs]))).toEqual([]);
    expect(doc.changedFrames).toEqual([0]);
    expect(doc.boxOf(3)).toMatchObject({ x: 2 });
  });

  it('is unchanged when the file already has its change', () => {
    const doc = open();
    const mine = movedPicture(PLAIN, 0, 5);
    doc.put(0, mine);
    expect(doc.rebase(bmdBytes([mine, EMPTY, DOUBLE, SHADOW]))).toEqual([]);
    expect(doc.dirty).toBe(false);
  });

  it('names a frame changed on both sides and drops it only when told to', () => {
    const doc = open();
    doc.put(0, movedPicture(PLAIN, 0, 5));
    doc.put(3, movedPicture(SHADOW, 1, 1));
    const disk = bmdBytes([movedPicture(PLAIN, 9, 9), EMPTY, DOUBLE, SHADOW]);
    expect(doc.rebase(disk)).toEqual([0]);
    expect(doc.boxOf(0)).toMatchObject({ y: 3 });
    expect(doc.rebase(disk, true)).toEqual([0]);
    expect(doc.boxOf(0)).toMatchObject({ x: 8, y: 7 });
    expect(doc.changedFrames).toEqual([3]);
  });

  it('refuses a file of another length, which would move the frames of later clips', () => {
    expect(() => open().rebase(bmdBytes([PLAIN]))).toThrow(/has 1 frames now, not 4/);
  });

  it('only shows a clip holding a time mask', () => {
    const bmd = decodeBmd(bmdBytes([PLAIN, SHADOW]));
    const [first, ...rest] = bmd.bobs;
    if (first === undefined) throw new Error('no bob');
    const bobs = [{ ...first, type: BOB_TYPE_TIMEMASK }, ...rest];
    const doc = open();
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
