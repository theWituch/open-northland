import { describe, expect, it } from 'vitest';
import {
  EditSession,
  type FrameRef,
  type StrokeTool,
} from '../../../../src/entries/sprite/document/edit-session.js';
import type { SecondByte } from '../../../../src/entries/sprite/document/picture.js';
import { bmdBytes, cellAt, DOUBLE, EMPTY, PLAIN, SHADOW, stillLayer } from '../support/clip.js';

const BRUSH = { band: 7, shade: 3, second: 200 };
const PAINTED = 0x73;
const with_ = (overrides: Partial<StrokeTool> = {}): StrokeTool => ({
  tool: 'pencil',
  channel: 'colour',
  brush: BRUSH,
  size: 1,
  ...overrides,
});

function setup(meaning: SecondByte = 'alpha') {
  const doc = stillLayer([PLAIN, EMPTY, DOUBLE, SHADOW]);
  const file = doc.fileOf(0);
  if (file === null) throw new Error('no file');
  const session = new EditSession();
  const frame = (bob: number): FrameRef => ({ pictures: doc, bob, meaning });
  const dab = (bob: number, x: number, y: number, tool = with_()): boolean => {
    const began = session.beginStroke(frame(bob), x, y, tool);
    session.endStroke();
    return began;
  };
  return { doc, file, session, frame, dab };
}

describe('EditSession', () => {
  it('paints a stroke without gaps as one step and shows it before it ends', () => {
    const { doc, session, frame } = setup();
    session.beginStroke(frame(0), -1, -2, with_());
    session.strokeTo(0, -1);
    expect(session.picture(doc, 0)?.pixels[0]).toBe(PAINTED);
    expect(doc.changedBobs).toEqual([]);
    session.endStroke();
    expect([cellAt(doc, 0, -1, -2), cellAt(doc, 0, 0, -1)]).toEqual([
      [PAINTED, 0],
      [PAINTED, 0],
    ]);
    session.undo();
    expect(doc.changedBobs).toEqual([]);
    session.redo();
    expect(cellAt(doc, 0, 0, -1)).toEqual([PAINTED, 0]);
  });

  it('enlarges a frame painted outside its box, keeping every other pixel at its place', () => {
    const { doc, session, dab } = setup();
    dab(0, 4, -5);
    expect(doc.boxOf(0)).toMatchObject({ x: -1, y: -5, width: 6, height: 5 });
    expect([cellAt(doc, 0, 4, -5), cellAt(doc, 0, 0, -1), cellAt(doc, 0, 0, -2)]).toEqual([
      [PAINTED, 0],
      [0x31, 0],
      null,
    ]);
    session.undo();
    expect(doc.boxOf(0)).toMatchObject({ x: -1, y: -2, width: 2, height: 2 });
  });

  it('recolours and shades a frame whose pixels have no second byte', () => {
    const { doc, session, frame, dab } = setup();
    dab(0, 0, -1, with_({ tool: 'lighten' }));
    expect(cellAt(doc, 0, 0, -1)).toEqual([0x32, 0]);
    dab(0, 0, -1, with_({ tool: 'recolour' }));
    expect(cellAt(doc, 0, 0, -1)).toEqual([0x72, 0]);
    session.recolourBand([frame(0)], 2, 7);
    expect([cellAt(doc, 0, -1, -2), cellAt(doc, 0, -1, -1)]).toEqual([
      [0x75, 0],
      [0x76, 0],
    ]);
  });

  it('leaves a frame the file changed since the step alone, and undoes the rest', () => {
    const { doc, file, session, frame } = setup();
    session.move([frame(0), frame(2)], 1, 0);
    file.saved(file.encode());
    expect(file.rebase(bmdBytes([doc.picture(0) ?? PLAIN, EMPTY, PLAIN, SHADOW]))).toEqual([]);

    expect(session.undo()).toMatchObject({ frames: [{ bob: 0 }], passed: 1 });
    expect(doc.boxOf(0)).toMatchObject({ x: -1 });
    expect(doc.changedBobs).toEqual([0]);
    expect(session.redo()).toMatchObject({ frames: [{ bob: 0 }], passed: 1 });
    expect(doc.changedBobs).toEqual([]);
  });

  it('lets a stray click far away paint nothing', () => {
    const { doc, session, dab } = setup();
    dab(0, 300, 0);
    expect(doc.changedBobs).toEqual([]);
    expect(session.history.canUndo).toBe(false);
  });

  it('paints a square with a wider brush', () => {
    const { doc, dab } = setup();
    dab(0, 0, 0, with_({ size: 3 }));
    expect(doc.boxOf(0)).toMatchObject({ x: -1, y: -2, width: 3, height: 4 });
    expect(cellAt(doc, 0, 1, 1)).toEqual([PAINTED, 0]);
  });

  it('keeps the second byte of a visible pixel and gives a new one the brush value', () => {
    const { doc, dab } = setup();
    dab(2, 1, 0);
    dab(2, 0, 0);
    dab(2, 3, 0);
    expect([0, 1, 2, 3].map((x) => cellAt(doc, 2, x, 0))).toEqual([
      [PAINTED, 200],
      [PAINTED, 100],
      [0x44, 255],
      [PAINTED, 200],
    ]);
  });

  it('leaves the hidden index under an alpha of 0 to the pencil alone', () => {
    const { doc, session, frame, dab } = setup();
    dab(2, 0, 0, with_({ tool: 'lighten' }));
    session.recolourBand([frame(2)], 4, 5);
    expect([0, 1].map((x) => cellAt(doc, 2, x, 0))).toEqual([
      [0x42, 0],
      [0x53, 100],
    ]);
  });

  it('paints the second byte alone, never to an alpha that hides the pixel', () => {
    const { doc, dab } = setup();
    dab(2, 1, 0, with_({ channel: 'second' }));
    expect(cellAt(doc, 2, 1, 0)).toEqual([0x43, 200]);
    dab(2, 1, 0, with_({ channel: 'second', brush: { ...BRUSH, second: 0 } }));
    expect(cellAt(doc, 2, 1, 0)).toEqual([0x43, 1]);
    dab(2, 9, 0, with_({ channel: 'second' }));
    expect(cellAt(doc, 2, 9, 0)).toBeNull();
  });

  it('keeps a build time of 0, which shows from the start', () => {
    const { doc, dab } = setup('time');
    dab(2, 0, 0);
    expect(cellAt(doc, 2, 0, 0)).toEqual([PAINTED, 0]);
    dab(2, 1, 0, with_({ channel: 'second', brush: { ...BRUSH, second: 0 } }));
    expect(cellAt(doc, 2, 1, 0)).toEqual([0x43, 0]);
  });

  it('draws and erases a shadow but has no colour to change in it', () => {
    const { doc, dab } = setup();
    dab(3, 0, 0, with_({ tool: 'recolour' }));
    expect(doc.changedBobs).toEqual([]);
    dab(3, 2, 0);
    dab(3, 0, 0, with_({ tool: 'eraser' }));
    expect([0, 1, 2].map((x) => cellAt(doc, 3, x, 0))).toEqual([null, [255, 0], [255, 0]]);
  });

  it('paints an empty slot only after a frame is made there', () => {
    const { doc, session, frame, dab } = setup();
    expect(dab(1, 5, -60)).toBe(false);
    session.fillSlot(frame(1));
    expect(dab(1, 5, -60)).toBe(true);
    expect(doc.boxOf(1)).toMatchObject({ x: 5, y: -60, width: 1, height: 1 });
    session.undo();
    session.undo();
    expect(doc.filled(1)).toBe(false);
  });

  it('moves and reverts several frames as one step each, a repeated frame once', () => {
    const { doc, session, frame } = setup();
    session.move([frame(0), frame(3), frame(0)], 2, 1);
    expect([doc.boxOf(0), doc.boxOf(3)]).toMatchObject([
      { x: 1, y: -1 },
      { x: 2, y: 1 },
    ]);
    session.revert([frame(0), frame(3)]);
    expect(doc.changedBobs).toEqual([]);
    session.undo();
    expect(doc.changedBobs).toEqual([0, 3]);
    session.undo();
    expect(doc.changedBobs).toEqual([]);
  });

  it('undoes past a save, which changes the clip again', () => {
    const { doc, file, session, dab } = setup();
    dab(0, 0, 0);
    file.saved(file.encode());
    session.undo();
    expect(doc.changedBobs).toEqual([0]);
    expect(cellAt(doc, 0, 0, 0)).toBeNull();
  });
});
