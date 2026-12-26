import { BOB_TYPE_DOUBLE8BIT, BOB_TYPE_EMPTY } from '@open-northland/formats/bmd/index';
import { PictureDraft } from './draft.js';
import { EditHistory, type FrameChange, type HistoryEntry } from './history.js';
import type { LayerPictures } from './layer-pictures.js';
import { movedPicture, type Picture, type SecondByte, samePicture } from './picture.js';
import { applyTool, type Brush, type Channel, lineTexels, recolourBand, type ToolId } from './tools.js';

/** One frame of an open layer and how its second byte reads. */
export interface FrameRef {
  readonly pictures: LayerPictures;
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
  readonly frames: readonly Pick<FrameRef, 'pictures' | 'bob'>[];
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
 * The edits of one editor page: strokes, whole-frame changes, undo and redo over every open layer.
 * Positions count from the anchor.
 */
export class EditSession {
  readonly history = new EditHistory();
  private stroke: Stroke | null = null;

  get stroking(): boolean {
    return this.stroke !== null;
  }

  /** The frame to show for `bob`: the one being painted, or the layer's. */
  picture(pictures: LayerPictures, bob: number): Picture | null {
    const { stroke } = this;
    return stroke !== null && stroke.frame.pictures === pictures && stroke.frame.bob === bob
      ? stroke.draft.finish()
      : pictures.picture(bob);
  }

  /** Start a stroke at `(x, y)`; false when the slot is empty or its file only shows. */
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
  revert(frames: readonly Pick<FrameRef, 'pictures' | 'bob'>[]): void {
    this.endStroke();
    this.commit(
      frames.flatMap((frame) => {
        const before = frame.pictures.picture(frame.bob);
        const after = frame.pictures.savedPicture(frame.bob);
        return before === null || after === null ? [] : [change(frame, before, after)];
      }),
    );
  }

  /** Make a frame without pixels in an empty slot, to be painted. */
  fillSlot({ pictures, bob }: FrameRef): void {
    this.endStroke();
    const before = pictures.picture(bob);
    const file = pictures.fileOf(bob);
    if (before === null || before.type !== BOB_TYPE_EMPTY || file === null || file.readOnly) return;
    const none = new Uint8Array(0);
    const type = file.usualType;
    const box = { x: 0, y: 0, width: 0, height: 0 };
    const second = type === BOB_TYPE_DOUBLE8BIT ? { second: none } : {};
    this.commit([change({ pictures, bob }, before, { type, ...box, pixels: none, drawn: none, ...second })]);
  }

  undo(): Restored {
    this.endStroke();
    return this.restore(this.history.undo(), 'after', 'before');
  }

  redo(): Restored {
    this.endStroke();
    return this.restore(this.history.redo(), 'before', 'after');
  }

  private editable({ pictures, bob }: FrameRef): Picture | null {
    const picture = pictures.fileOf(bob)?.readOnly ? null : pictures.picture(bob);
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
        const key = `${frame.pictures.path}#${frame.bob}`;
        const before = seen.has(key) ? null : this.editable(frame);
        seen.add(key);
        return before === null ? [] : [change(frame, before, next(before, frame))];
      }),
    );
  }

  private commit(changes: readonly FrameChange[]): void {
    const real = changes.filter(({ before, after }) => before !== after);
    if (real.length === 0) return;
    for (const { pictures, bob, after } of real) pictures.put(bob, after);
    this.history.push(real);
  }

  /** Take each frame of a step from one side to the other, where it still is what that side holds. */
  private restore(entry: HistoryEntry | null, from: 'before' | 'after', to: 'before' | 'after'): Restored {
    const steps = entry ?? [];
    const frames = steps.filter((step) => {
      const now = step.pictures.picture(step.bob);
      return now !== null && samePicture(now, step[from]);
    });
    for (const step of frames) step.pictures.put(step.bob, step[to]);
    return { frames, passed: steps.length - frames.length };
  }
}

function change(
  { pictures, bob }: Pick<FrameRef, 'pictures' | 'bob'>,
  before: Picture,
  after: Picture,
): FrameChange {
  return { pictures, bob, before, after };
}
