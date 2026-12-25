import { LibraryDocument } from '../document/library-document.js';
import { type PackFolder, sameBytes } from '../pack/pack-folder.js';
import { libraryKey } from '../rules/uses.js';

/** The libraries opened from a pack. One stays open for the page's life: undo steps name its frames. */
export class LibraryShelf {
  private readonly paths: ReadonlyMap<string, string>;
  private readonly open = new Map<string, Promise<LibraryDocument>>();
  private readonly loaded: LibraryDocument[] = [];

  constructor(
    private readonly folder: PackFolder,
    paths: readonly string[],
  ) {
    this.paths = new Map(paths.map((path) => [libraryKey(path), path]));
  }

  /** The library's path as the folder spells it, whatever the case asked in. */
  pathOf(path: string): string | undefined {
    return this.paths.get(libraryKey(path));
  }

  /** Throws when the pack has no such library or it does not decode. */
  library(path: string): Promise<LibraryDocument> {
    const key = libraryKey(path);
    let opening = this.open.get(key);
    if (opening === undefined) {
      opening = this.load(path);
      this.open.set(key, opening);
      // A failed read may work once the file is put right.
      opening.catch(() => this.open.delete(key));
    }
    return opening;
  }

  get dirty(): readonly LibraryDocument[] {
    return this.loaded.filter((library) => library.dirty);
  }

  /**
   * Take up the files of `libraries` that something else rewrote, their changes carried over. Returns the
   * ones taken up, and those left because a changed frame became another picture in the file. `settle` runs
   * before each, so no stroke is under way on the frames it replaces.
   */
  async refresh(
    libraries: readonly LibraryDocument[],
    settle: () => void,
  ): Promise<{ readonly taken: readonly LibraryDocument[]; readonly clashing: readonly LibraryDocument[] }> {
    const taken: LibraryDocument[] = [];
    const clashing: LibraryDocument[] = [];
    for (const library of new Set(libraries)) {
      const disk = await this.folder.read(library.path);
      if (disk === null || sameBytes(disk, library.savedBytes)) continue;
      settle();
      (library.rebase(disk).length === 0 ? taken : clashing).push(library);
    }
    return { taken, clashing };
  }

  private async load(path: string): Promise<LibraryDocument> {
    const spelled = this.pathOf(path);
    const bytes = spelled === undefined ? null : await this.folder.read(spelled);
    if (spelled === undefined || bytes === null) throw new Error(`the pack has no ${path}`);
    const library = new LibraryDocument(spelled, bytes);
    this.loaded.push(library);
    return library;
  }
}
