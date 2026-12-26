import type { ClipFile } from '../document/clip-file.js';
import type { PackFolder } from '../pack/pack-folder.js';
import { saveClip } from '../pack/save-clip.js';
import { askAboutClash } from './clash-dialog.js';
import type { LayerShelf } from './layer-shelf.js';

/** What reading or writing the folder came to, for the person. */
export interface DiskNews {
  readonly text: string;
  readonly warn: boolean;
}

/** Keeps the open clips and the folder's files together, one pass at a time in the order asked. */
export class DiskSync {
  private saving = false;
  private last: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly folder: PackFolder,
    private readonly shelf: LayerShelf,
    /** Called before a file something else wrote is taken up: a running stroke must land first. */
    private readonly settle: () => void,
  ) {}

  /** A save is asked for or runs: the clips must stay as they are until it ends. */
  get busy(): boolean {
    return this.saving;
  }

  /** Write every changed clip; null when a save is already on its way. */
  async save(): Promise<DiskNews | null> {
    if (this.saving) return null;
    this.saving = true;
    try {
      return await this.inTurn(() => this.saveAll());
    } finally {
      this.saving = false;
    }
  }

  private async saveAll(): Promise<DiskNews> {
    const { dirty } = this.shelf;
    if (dirty.length === 0) return { text: 'Nothing to save.', warn: false };
    const lines: string[] = [];
    let written = 0;
    let failed = false;
    for (const file of dirty) {
      try {
        const frames = await this.saveOne(file);
        written += frames ?? 0;
        failed ||= frames === null;
        lines.push(`${outcomeOf(frames)} ${file.path}`);
      } catch (err) {
        failed = true;
        lines.push(`Not saved: ${file.path}: ${messageOf(err)}`);
      }
    }
    if (written > 0) lines.push("The files lie in the folder. Keep them with the pack tool's own save.");
    return { text: lines.join('\n'), warn: failed };
  }

  /** Take up what something else wrote into `shown` or a changed clip. Null when nothing did. */
  takeUp(shown: readonly ClipFile[]): Promise<DiskNews | null> {
    return this.inTurn(async () => {
      try {
        const files = [...shown, ...this.shelf.dirty];
        const { taken, clashing } = await this.shelf.refresh(files, this.settle);
        const lines = [
          ...taken.map(({ path }) => `Read again, the file changed: ${path}`),
          ...clashing.map(
            ({ path }) => `The file changed in frames you changed too; saving will ask: ${path}`,
          ),
        ];
        return lines.length === 0 ? null : { text: lines.join('\n'), warn: clashing.length > 0 };
      } catch (err) {
        return { text: `The folder cannot be read: ${messageOf(err)}`, warn: true };
      }
    });
  }

  private inTurn<T>(work: () => Promise<T>): Promise<T> {
    const turn = this.last.then(work);
    this.last = turn.catch(() => undefined);
    return turn;
  }

  /** The number of frames written: 0 when the file's were taken instead, null when nothing changed. */
  private async saveOne(file: ClipFile): Promise<number | null> {
    for (;;) {
      const outcome = await saveClip(this.folder, file);
      if (outcome.kind === 'saved') return outcome.frames;
      if (!(await askAboutClash(file.path, outcome.frames))) return null;
      file.rebase(outcome.disk, true);
    }
  }
}

function outcomeOf(frames: number | null): string {
  if (frames === null) return 'Not saved:';
  if (frames === 0) return 'Now as the file has it:';
  return `Saved ${frames} frame${frames === 1 ? '' : 's'} of`;
}

const messageOf = (err: unknown): string => (err instanceof Error ? err.message : String(err));
