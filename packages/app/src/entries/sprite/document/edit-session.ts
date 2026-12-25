import { BOB_TYPE_DOUBLE8BIT, BOB_TYPE_EMPTY } from '@open-northland/formats/bmd/index';
import { PictureDraft } from './draft.js';
import { EditHistory, type FrameChange, type HistoryEntry } from './history.js';
import type { LibraryDocument } from './library-document.js';
import { movedPicture, type Picture, type SecondByte, samePicture } from './picture.js';
import { applyTool, type Brush, type Channel, lineTexels, recolourBand, type ToolId } from './tools.js';

/** One frame of an open library and how its second byte reads. */
export interface FrameRef {
  readonly library: LibraryDocument;
  readonly bob: number;
  readonly meaning: SecondByte;
}

/** What a stroke paints with. */
export interface StrokeTool {
  readonly tool: ToolId;
  readonly channel: Channel;
  readonly brush: Brush;
  /** The side of the square the pointer paints, an odd number of pixels. */
  readonly size: number;
}

/** What an undo or redo did. */
export interface Restored {
  readonly frames: readonly Pick<FrameRef, 'library' | 'bob'>[];
  /** Frames left as they are: since the step, the file brought another picture there. */
  readonly passed: number;
}

interface Stroke {
  readonly frame: FrameRef;
  readonly before: Picture;
  readonly draft: PictureDraft;
  readonly with: StrokeTool;
  /** Pixels the tool was applied to: a shade step lands once a stroke. */
  readonly visited: Set<string>;
  lastX: number;
  lastY: number;
}

/**
 * The edits of one editor page: strokes, whole-frame changes, undo and redo over every open library.
 * Positions count from the anchor.
 */
export class EditSession {
  readonly history = new EditHistory();
  private stroke: Stroke | null = null;

  get stroking(): boolean {
    return this.stroke !== null;
  }

  /** The frame to show for `bob`: the one being painted, or the library's. */
  picture(library: LibraryDocument, bob: number): Picture | null {
    const { stroke } = this;
    return stroke !== null && stroke.frame.library === library && stroke.frame.bob === bob
      ? stroke.draft.finish()
      : library.picture(bob);
  }

  /** Start a stroke at `(x, y)`; false when the slot is empty or the library only shows. */
  beginStroke(frame: FrameRef, x: number, y: number, tool: StrokeTool): boolean {
    this.endStroke();
    const before = this.editable(frame);
    if (before === null) return false;
    const draft = new PictureDraft(before, frame.meaning);
    this.stroke = { frame, before, draft, with: tool, visited: new Set(), lastX: x, lastY: y };
    this.paint(this.stroke, x, y);
    return true;
  }

  /** Continue the stroke to `(x, y)`, painting every pixel on the way. */
  strokeTo(x: number, y: number): void {
    const { stroke } = this;
    if (stroke === null) return;
    lineTexels(stroke.lastX, stroke.lastY, x, y, (tx, ty) => this.paint(stroke, tx, ty));
    stroke.lastX = x;
    stroke.lastY = y;
  }

  endStroke(): void {
    const { stroke } = this;
    if (stroke === null) return;
    this.stroke = null;
    this.commit([change(stroke.frame, stroke.before, stroke.draft.finish())]);
  }

  /** Move every pixel of band `from` in each frame to band `to`, as one undo step. */
  recolourBand(frames: readonly FrameRef[], from: number, to: number): void {
    this.replaceEach(frames, (picture, { meaning }) => {
      const draft = new PictureDraft(picture, meaning);
      recolourBand(draft, from, to);
      return draft.finish();
    });
  }

  /** Move the frames against their anchor, as one undo step. */
  move(frames: readonly FrameRef[], dx: number, dy: number): void {
    if (dx === 0 && dy === 0) return;
    this.replaceEach(frames, (picture) => movedPicture(picture, dx, dy));
  }

  /** Put the frames back as the folder has them, as one undo step. */
  revert(frames: readonly Pick<FrameRef, 'library' | 'bob'>[]): void {
    this.endStroke();
    this.commit(
      frames.flatMap((frame) => {
        const before = frame.library.picture(frame.bob);
        const after = frame.library.savedPicture(frame.bob);
        return before === null || after === null ? [] : [change(frame, before, after)];
      }),
    );
  }

  /** Make a frame without pixels in an empty slot, to be painted. */
  fillSlot({ library, bob }: FrameRef): void {
    this.endStroke();
    const before = library.picture(bob);
    if (before === null || before.type !== BOB_TYPE_EMPTY || library.readOnly) return;
    const none = new Uint8Array(0);
    const type = library.usualType;
    const box = { x: 0, y: 0, width: 0, height: 0 };
    const second = type === BOB_TYPE_DOUBLE8BIT ? { second: none } : {};
    this.commit([change({ library, bob }, before, { type, ...box, pixels: none, drawn: none, ...second })]);
  }

  undo(): Restored {
    this.endStroke();
    return this.restore(this.history.undo(), 'after', 'before');
  }

  redo(): Restored {
    this.endStroke();
    return this.restore(this.history.redo(), 'before', 'after');
  }

  private editable({ library, bob }: FrameRef): Picture | null {
    const picture = library.readOnly ? null : library.picture(bob);
    return picture === null || picture.type === BOB_TYPE_EMPTY ? null : picture;
  }

  private paint(stroke: Stroke, x: number, y: number): void {
    const { tool, channel, brush, size } = stroke.with;
    const half = Math.floor(size / 2);
    for (let py = y - half; py <= y + half; py++) {
      for (let px = x - half; px <= x + half; px++) {
        const key = `${px},${py}`;
        if (stroke.visited.has(key)) continue;
        stroke.visited.add(key);
        applyTool(stroke.draft, tool, channel, px, py, brush);
      }
    }
  }

  private replaceEach(
    frames: readonly FrameRef[],
    next: (picture: Picture, frame: FrameRef) => Picture,
  ): void {
    this.endStroke();
    const seen = new Set<string>();
    this.commit(
      frames.flatMap((frame) => {
        const key = `${frame.library.path}#${frame.bob}`;
        const before = seen.has(key) ? null : this.editable(frame);
        seen.add(key);
        return before === null ? [] : [change(frame, before, next(before, frame))];
      }),
    );
  }

  private commit(changes: readonly FrameChange[]): void {
    const real = changes.filter(({ before, after }) => before !== after);
    if (real.length === 0) return;
    for (const { library, bob, after } of real) library.put(bob, after);
    this.history.push(real);
  }

  /** Take each frame of a step from one side to the other, where it still is what that side holds. */
  private restore(entry: HistoryEntry | null, from: 'before' | 'after', to: 'before' | 'after'): Restored {
    const steps = entry ?? [];
    const frames = steps.filter((step) => {
      const now = step.library.picture(step.bob);
      return now !== null && samePicture(now, step[from]);
    });
    for (const step of frames) step.library.put(step.bob, step[to]);
    return { frames, passed: steps.length - frames.length };
  }
}

function change(
  { library, bob }: Pick<FrameRef, 'library' | 'bob'>,
  before: Picture,
  after: Picture,
): FrameChange {
  return { library, bob, before, after };
}
