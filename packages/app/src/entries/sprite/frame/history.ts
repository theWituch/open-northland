/** A frame's bytes before and after a change. */
export interface FrameChange {
  /** The atlas stem and frame the bytes belong to. */
  readonly stem: string;
  readonly bob: number;
  readonly before: Uint8Array;
  readonly after: Uint8Array;
}

/** One undoable change: every frame it wrote. */
export type HistoryEntry = readonly FrameChange[];

/** Undo steps kept; the oldest goes first. */
const HISTORY_DEPTH = 200;

/** Linear undo and redo over whole-frame snapshots; a new change drops what was undone. */
export class EditHistory {
  private readonly done: HistoryEntry[] = [];
  private readonly undone: HistoryEntry[] = [];

  constructor(private readonly depth = HISTORY_DEPTH) {}

  push(entry: HistoryEntry): void {
    this.done.push(entry);
    if (this.done.length > this.depth) this.done.shift();
    this.undone.length = 0;
  }

  /** The change to revert (write its `before`), or null. */
  undo(): HistoryEntry | null {
    const entry = this.done.pop();
    if (entry === undefined) return null;
    this.undone.push(entry);
    return entry;
  }

  /** The change to reapply (write its `after`), or null. */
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

  clear(): void {
    this.done.length = 0;
    this.undone.length = 0;
  }
}
