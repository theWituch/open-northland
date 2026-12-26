import type { ClipFile } from '../document/clip-file.js';
import type { PackFolder } from './pack-folder.js';

export type SaveOutcome =
  | { readonly kind: 'saved'; readonly frames: number }
  /** Something else wrote the file and changed frames changed here too. Nothing was written. */
  | { readonly kind: 'clash'; readonly frames: readonly number[]; readonly disk: Uint8Array };

/**
 * Write a clip's changes into the pack folder. A file something else rewrote is taken up first, the
 * changes carried over; only a frame that became another picture there stops the save.
 */
export async function saveClip(folder: PackFolder, file: ClipFile): Promise<SaveOutcome> {
  for (;;) {
    const frames = file.changedFrames.length;
    if (frames === 0) return { kind: 'saved', frames };
    const bytes = file.encode();
    if (!file.readsBackFrom(bytes))
      throw new Error('the changed frames do not read back; nothing was written');
    const result = await folder.write(file.path, file.savedBytes, bytes);
    if (result.kind === 'written') {
      file.saved(bytes);
      return { kind: 'saved', frames };
    }
    const clashing = file.rebase(result.disk);
    if (clashing.length > 0) return { kind: 'clash', frames: clashing, disk: result.disk };
  }
}
