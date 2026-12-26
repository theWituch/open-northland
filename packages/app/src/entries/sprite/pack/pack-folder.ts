import { CLIP_SPRITES_DIR } from '@open-northland/data';
import { BMD_COUNT_BYTES, bobCountOf } from '@open-northland/formats/bmd/index';
import { type Figure, figuresOf } from '@open-northland/formats/figures';
import type { DirectoryHandle, FileHandle } from './handles.js';

/** The folder of a data pack that holds the game's tree; `docs/DATA-PACK.md` describes the layout. */
export const BASE = 'base';
const SPRITE_EXTENSION = '.bmd';
/** Palettes the interface loads by file, which no rule names. */
const LOOSE_PALETTES_ROOT = 'Data/gui/palettes';
const PALETTE_EXTENSION = '.pcx';
const INI_EXTENSION = '.ini';

/** A pack folder as it was dropped on the page. */
export interface PackSource {
  readonly folder: DirectoryHandle;
  /**
   * The rule files by lower-cased path below {@link BASE}, read at the drop: Chromium leaves every `.ini`
   * out of a handle's listing and refuses to open it by name.
   */
  readonly iniFiles: ReadonlyMap<string, Uint8Array>;
}

export type WriteResult =
  | { readonly kind: 'written' }
  /** The file is no longer what the caller read. */
  | { readonly kind: 'changed'; readonly disk: Uint8Array };

type Listing = ReadonlyMap<string, FileHandle | DirectoryHandle>;

/** An unpacked data pack in a dropped folder. Paths count from its `base/` and ignore case. */
export class PackFolder {
  private readonly listings = new Map<DirectoryHandle, Promise<Listing>>();

  private constructor(
    readonly name: string,
    private readonly base: DirectoryHandle,
    private readonly iniFiles: PackSource['iniFiles'],
  ) {}

  /** The pack in `folder`, or what to tell someone who picked another folder. */
  static async open({ folder, iniFiles }: PackSource): Promise<PackFolder | { readonly problem: string }> {
    const children = await list(folder);
    const base = children.get(BASE);
    if (base?.kind === 'directory') return new PackFolder(folder.name, base, iniFiles);
    for (const child of children.values()) {
      if (child.kind === 'directory' && (await list(child)).get(BASE)?.kind === 'directory') {
        return {
          problem: `The pack lies in the folder "${child.name}" inside "${folder.name}". Drop that one.`,
        };
      }
    }
    return {
      problem: `"${folder.name}" is no unpacked data pack: it has no "${BASE}" folder beside a manifest.json.`,
    };
  }

  /**
   * Every figure, each layer of a clip as the path of its file. Reads the start of one file of a clip for its
   * length: opening a layer finds one that differs. Throws on a sprite outside a clip's folder.
   */
  async figures(): Promise<Figure<string>[]> {
    const lengths = new Map<string, Promise<number>>();
    const lengthOf = (path: string): Promise<number> => {
      const clip = path.slice(0, path.lastIndexOf('/'));
      const length = lengths.get(clip) ?? this.frameCount(path);
      lengths.set(clip, length);
      return length;
    };
    const paths = await this.files([CLIP_SPRITES_DIR], SPRITE_EXTENSION);
    return figuresOf(
      await Promise.all(paths.map(async (path) => ({ path, length: await lengthOf(path), content: path }))),
    );
  }

  /** The palette files no rule names. */
  loosePalettes(): Promise<string[]> {
    return this.files([LOOSE_PALETTES_ROOT], PALETTE_EXTENSION);
  }

  async read(path: string): Promise<Uint8Array | null> {
    const key = path.toLowerCase();
    if (key.endsWith(INI_EXTENSION)) return this.iniFiles.get(key) ?? null;
    const file = await this.entry(path);
    return file?.kind === 'file' ? bytesOf(file) : null;
  }

  /**
   * Replace the file with `next` if it still holds `expected`. The file is checked again right before the
   * swap and read back after it. Throws when it cannot be written or does not read back.
   */
  async write(path: string, expected: Uint8Array, next: Uint8Array): Promise<WriteResult> {
    const file = await this.entry(path);
    if (file?.kind !== 'file') throw new Error(`${path} is not in the folder any more`);
    const before = await bytesOf(file);
    if (!sameBytes(before, expected)) return { kind: 'changed', disk: before };
    const writer = await file.createWritable({ mode: 'exclusive' });
    try {
      await writer.write(next);
      const disk = await bytesOf(file);
      if (!sameBytes(disk, expected)) {
        await writer.abort();
        return { kind: 'changed', disk };
      }
    } catch (err) {
      // The first failure is the one to report.
      await writer.abort().catch(() => undefined);
      throw err;
    }
    await writer.close();
    if (!sameBytes(await bytesOf(file), next)) {
      throw new Error(`${path} does not read back as written; restore it before you go on`);
    }
    return { kind: 'written' };
  }

  private async frameCount(path: string): Promise<number> {
    const entry = await this.entry(path);
    if (entry?.kind !== 'file') throw new Error(`${path} is not in the folder any more`);
    const head = (await entry.getFile()).slice(0, BMD_COUNT_BYTES);
    try {
      return bobCountOf(new Uint8Array(await head.arrayBuffer()));
    } catch (err) {
      throw new Error(`${path}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  private async files(roots: readonly string[], extension: string): Promise<string[]> {
    const found: string[] = [];
    const walk = async (directory: DirectoryHandle, path: string): Promise<void> => {
      const entries = [...(await this.listing(directory)).values()];
      await Promise.all(
        entries.map(async (entry) => {
          const at = `${path}/${entry.name}`;
          if (entry.kind === 'directory') await walk(entry, at);
          else if (entry.name.toLowerCase().endsWith(extension)) found.push(at);
        }),
      );
    };
    for (const root of roots) {
      const directory = await this.entry(root);
      if (directory?.kind === 'directory') await walk(directory, root);
    }
    return found.sort();
  }

  private async entry(path: string): Promise<FileHandle | DirectoryHandle | undefined> {
    let at: FileHandle | DirectoryHandle | undefined = this.base;
    for (const name of path.split('/')) {
      if (at?.kind !== 'directory') return undefined;
      at = (await this.listing(at)).get(name.toLowerCase());
    }
    return at;
  }

  private listing(directory: DirectoryHandle): Promise<Listing> {
    let listing = this.listings.get(directory);
    if (listing === undefined) {
      listing = list(directory);
      this.listings.set(directory, listing);
    }
    return listing;
  }
}

async function list(directory: DirectoryHandle): Promise<Listing> {
  const entries = new Map<string, FileHandle | DirectoryHandle>();
  for await (const entry of directory.values()) entries.set(entry.name.toLowerCase(), entry);
  return entries;
}

/** Reads through a new snapshot each time: one taken before a write no longer opens. */
async function bytesOf(file: FileHandle): Promise<Uint8Array> {
  return new Uint8Array(await (await file.getFile()).arrayBuffer());
}

export function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}
