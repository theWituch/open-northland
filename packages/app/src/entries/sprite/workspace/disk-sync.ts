import type { LibraryDocument } from '../document/library-document.js';
import type { PackFolder } from '../pack/pack-folder.js';
import { saveLibrary } from '../pack/save-library.js';
import { askAboutClash } from './clash-dialog.js';
import type { LibraryShelf } from './library-shelf.js';

/** What reading or writing the folder came to, for the person. */
export interface DiskNews {
  readonly text: string;
  readonly warn: boolean;
}

/** Keeps the open libraries and the folder's files together, one pass at a time in the order asked. */
export class DiskSync {
  private saving = false;
  private last: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly folder: PackFolder,
    private readonly shelf: LibraryShelf,
    /** Called before a file something else wrote is taken up: a running stroke must land first. */
    private readonly settle: () => void,
  ) {}

  /** A save is asked for or runs: the documents must stay as they are until it ends. */
  get busy(): boolean {
    return this.saving;
  }

  /** Write every changed library; null when a save is already on its way. */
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
    for (const library of dirty) {
      try {
        const frames = await this.saveOne(library);
        written += frames ?? 0;
        failed ||= frames === null;
        lines.push(`${outcomeOf(frames)} ${library.path}`);
      } catch (err) {
        failed = true;
        lines.push(`Not saved: ${library.path}: ${messageOf(err)}`);
      }
    }
    if (written > 0) lines.push("The files lie in the folder. Keep them with the pack tool's own save.");
    return { text: lines.join('\n'), warn: failed };
  }

  /** Take up what something else wrote into `shown` or a changed library. Null when nothing did. */
  takeUp(shown: readonly LibraryDocument[]): Promise<DiskNews | null> {
    return this.inTurn(async () => {
      try {
        const libraries = [...shown, ...this.shelf.dirty];
        const { taken, clashing } = await this.shelf.refresh(libraries, this.settle);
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
  private async saveOne(library: LibraryDocument): Promise<number | null> {
    for (;;) {
      const outcome = await saveLibrary(this.folder, library);
      if (outcome.kind === 'saved') return outcome.frames;
      if (!(await askAboutClash(library.path, outcome.bobs))) return null;
      library.rebase(outcome.disk, true);
    }
  }
}

function outcomeOf(frames: number | null): string {
  if (frames === null) return 'Not saved:';
  if (frames === 0) return 'Now as the file has it:';
  return `Saved ${frames} frame${frames === 1 ? '' : 's'} of`;
}

const messageOf = (err: unknown): string => (err instanceof Error ? err.message : String(err));
