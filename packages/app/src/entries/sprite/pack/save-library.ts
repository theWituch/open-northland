import type { LibraryDocument } from '../document/library-document.js';
import type { PackFolder } from './pack-folder.js';

export type SaveOutcome =
  | { readonly kind: 'saved'; readonly frames: number }
  /** Something else wrote the file and changed frames changed here too. Nothing was written. */
  | { readonly kind: 'clash'; readonly bobs: readonly number[]; readonly disk: Uint8Array };

/**
 * Write a library's changes into the pack folder. A file something else rewrote is taken up first, the
 * changes carried over; only a frame that became another picture there stops the save.
 */
export async function saveLibrary(folder: PackFolder, library: LibraryDocument): Promise<SaveOutcome> {
  for (;;) {
    const frames = library.changedBobs.length;
    if (frames === 0) return { kind: 'saved', frames };
    const bytes = library.encode();
    if (!library.readsBackFrom(bytes))
      throw new Error('the changed frames do not read back; nothing was written');
    const result = await folder.write(library.path, library.savedBytes, bytes);
    if (result.kind === 'written') {
      library.saved(bytes);
      return { kind: 'saved', frames };
    }
    const bobs = library.rebase(result.disk);
    if (bobs.length > 0) return { kind: 'clash', bobs, disk: result.disk };
  }
}
