import type { LibraryDocument } from './library-document.js';
import { type Picture, pictureBytes } from './picture.js';

/** A frame before and after a change. */
export interface FrameChange {
  readonly library: LibraryDocument;
  readonly bob: number;
  readonly before: Picture;
  readonly after: Picture;
}

/** One undoable change: every frame it replaced. */
export type HistoryEntry = readonly FrameChange[];

/** Undo steps kept, and the bytes their pictures may take; the oldest goes first. */
const HISTORY_DEPTH = 200;
const HISTORY_BYTES = 128 * 1024 * 1024;

const entryBytes = (entry: HistoryEntry): number =>
  entry.reduce((sum, { before, after }) => sum + pictureBytes(before) + pictureBytes(after), 0);

/** Linear undo and redo over whole frames; a new change drops what was undone. */
export class EditHistory {
  private readonly done: HistoryEntry[] = [];
  private readonly undone: HistoryEntry[] = [];
  private bytes = 0;

  constructor(
    private readonly depth = HISTORY_DEPTH,
    private readonly budget = HISTORY_BYTES,
  ) {}

  push(entry: HistoryEntry): void {
    for (const dropped of this.undone.splice(0)) this.bytes -= entryBytes(dropped);
    this.done.push(entry);
    this.bytes += entryBytes(entry);
    // The newest step stays whatever it takes.
    while (this.done.length > 1 && (this.done.length > this.depth || this.bytes > this.budget)) {
      const oldest = this.done.shift();
      if (oldest !== undefined) this.bytes -= entryBytes(oldest);
    }
  }

  /** The change to revert (put its `before` back), or null. */
  undo(): HistoryEntry | null {
    const entry = this.done.pop();
    if (entry === undefined) return null;
    this.undone.push(entry);
    return entry;
  }

  /** The change to reapply (put its `after` back), or null. */
  redo(): HistoryEntry | null {
    const entry = this.undone.pop();
    if (entry === undefined) return null;
    this.done.push(entry);
    return entry;
  }

  get canUndo(): boolean {
    return this.done.length > 0;
  }

  get canRedo(): boolean {
    return this.undone.length > 0;
  }
}
