import { describe, expect, it } from 'vitest';
import { EditSession, type LayerFrames } from '../../../src/entries/sprite/edit-session.js';
import { FrameBuffer, TEXEL_BYTES } from '../../../src/entries/sprite/frame/buffer.js';

const PAGE_W = 6;
const PAGE_H = 4;
const RECT = { x: 1, y: 1, width: 3, height: 2 };
const BOB = 7;

/** One stem whose frame `BOB` is a transparent 3x2 rectangle of a 6x4 page. */
function layer(): LayerFrames & { readonly page: Uint8Array } {
  const page = new Uint8Array(PAGE_W * PAGE_H * TEXEL_BYTES);
  const pristine = page.slice();
  const buffer = new FrameBuffer(page, PAGE_W, RECT);
  const served = new FrameBuffer(pristine, PAGE_W, RECT);
  return {
    stem: 'body.indexed',
    page,
    buffer: (bob) => (bob === BOB ? buffer : null),
    pristineBuffer: (bob) => (bob === BOB ? served : null),
  };
}

describe('EditSession', () => {
  it('paints a dragged stroke without gaps, inside the frame only, and reports its page rectangle', () => {
    const l = layer();
    const session = new EditSession([l], () => {});
    session.beginStroke(l, BOB, 0, 0, 'pencil', { band: 1, shade: 2 });
    session.strokeTo(4, 1, 'pencil', { band: 1, shade: 2 });
    session.endStroke();
    const buffer = l.buffer(BOB);
    const painted = [0, 1, 2].map((x) => buffer?.coverage(x, x < 2 ? 0 : 1));
    expect(painted).toEqual([255, 255, 255]);
    // Texel (4, 1) of the stroke lies past the frame's right edge: page texel (5, 2) stays empty.
    expect(l.page[(2 * PAGE_W + 5) * TEXEL_BYTES + 1]).toBe(0);
    expect(session.takeWritten()).toEqual([
      { stem: 'body.indexed', rect: { x: 1, y: 1, width: 3, height: 2 } },
    ]);
  });

  it('undoes and redoes a stroke and keeps only frames that differ from the served one', () => {
    const l = layer();
    const kept: (Uint8Array | null)[] = [];
    const session = new EditSession([l], (_stem, _bob, bytes) => kept.push(bytes));
    session.beginStroke(l, BOB, 1, 1, 'pencil', { band: 3, shade: 4 });
    session.endStroke();
    session.undo();
    expect(l.buffer(BOB)?.coverage(1, 1)).toBe(0);
    session.redo();
    expect(l.buffer(BOB)?.index(1, 1)).toBe(0x34);
    expect(kept.map((b) => (b === null ? null : b.length))).toEqual([12, null, 12]);
  });

  it('steps a texel shade once per stroke however often the pointer returns to it', () => {
    const l = layer();
    const session = new EditSession([l], () => {});
    session.beginStroke(l, BOB, 0, 0, 'pencil', { band: 2, shade: 8 });
    session.endStroke();
    session.beginStroke(l, BOB, 0, 0, 'lighten', { band: 0, shade: 0 });
    session.strokeTo(0, 0, 'lighten', { band: 0, shade: 0 });
    session.strokeTo(1, 0, 'lighten', { band: 0, shade: 0 });
    session.strokeTo(0, 0, 'lighten', { band: 0, shade: 0 });
    session.endStroke();
    expect(l.buffer(BOB)?.index(0, 0)).toBe(0x29);
  });

  it('records a stroke that changed nothing as no undo step', () => {
    const l = layer();
    const session = new EditSession([l], () => {});
    session.beginStroke(l, BOB, 0, 0, 'eraser', { band: 0, shade: 0 });
    session.endStroke();
    expect(session.history.canUndo).toBe(false);
  });

  it('resets a frame to the served bytes as one undoable step', () => {
    const l = layer();
    const session = new EditSession([l], () => {});
    session.beginStroke(l, BOB, 2, 0, 'pencil', { band: 5, shade: 5 });
    session.endStroke();
    session.resetFrame(l, BOB);
    expect(l.buffer(BOB)?.coverage(2, 0)).toBe(0);
    session.undo();
    expect(l.buffer(BOB)?.coverage(2, 0)).toBe(255);
  });
});
