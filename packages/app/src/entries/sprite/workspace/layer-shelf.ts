import type { Figure } from '@open-northland/formats/figures';
import { ClipFile } from '../document/clip-file.js';
import { LayerPictures } from '../document/layer-pictures.js';
import { type PackFolder, sameBytes } from '../pack/pack-folder.js';

/** The layers opened from a pack. One stays open for the page's life: undo steps name its frames. */
export class LayerShelf {
  private readonly open = new Map<string, Promise<LayerPictures>>();
  private readonly files: ClipFile[] = [];

  constructor(private readonly folder: PackFolder) {}

  /** One layer of a figure. Throws when a file of it is gone, does not decode or has another length. */
  layer(figure: Figure<string>, layer: string): Promise<LayerPictures> {
    const key = `${figure.folder}/${layer}`;
    let opening = this.open.get(key);
    if (opening === undefined) {
      opening = this.load(figure, layer);
      this.open.set(key, opening);
      // A failed read may work once the file is put right.
      opening.catch(() => this.open.delete(key));
    }
    return opening;
  }

  get dirty(): readonly ClipFile[] {
    return this.files.filter((file) => file.dirty);
  }

  /**
   * Take up the `files` that something else rewrote, their changes carried over. Returns the ones taken up,
   * and those left because a changed frame became another picture in the file. `settle` runs before each, so
   * no stroke is under way on the frames it replaces.
   */
  async refresh(
    files: readonly ClipFile[],
    settle: () => void,
  ): Promise<{ readonly taken: readonly ClipFile[]; readonly clashing: readonly ClipFile[] }> {
    const taken: ClipFile[] = [];
    const clashing: ClipFile[] = [];
    const read = [...new Set(files)].map(async (file) => ({ file, disk: await this.folder.read(file.path) }));
    for (const { file, disk } of await Promise.all(read)) {
      if (disk === null || sameBytes(disk, file.savedBytes)) continue;
      settle();
      (file.rebase(disk).length === 0 ? taken : clashing).push(file);
    }
    return { taken, clashing };
  }

  private async load(figure: Figure<string>, layer: string): Promise<LayerPictures> {
    if (!figure.layers.includes(layer)) throw new Error(`${figure.folder} has no layer "${layer}"`);
    const files = await Promise.all(
      figure.clips.flatMap(({ name, length, byLayer }) => {
        const path = byLayer.get(layer);
        return path === undefined ? [] : [this.read(path, length).then((file) => [name, file] as const)];
      }),
    );
    this.files.push(...files.map(([, file]) => file));
    return new LayerPictures(figure, layer, new Map(files));
  }

  private async read(path: string, length: number): Promise<ClipFile> {
    const bytes = await this.folder.read(path);
    if (bytes === null) throw new Error(`${path} is not in the folder any more`);
    const file = new ClipFile(path, bytes);
    if (file.length !== length)
      throw new Error(`${path} has ${file.length} frames, other layers of its clip ${length}`);
    return file;
  }
}
