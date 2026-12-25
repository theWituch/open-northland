import type { PackFolder } from '../pack/pack-folder.js';
import { type PackRules, readPalette } from '../rules/pack-rules.js';
import type { SpriteUse } from '../rules/uses.js';
import { isInterfaceLibrary } from './library-groups.js';

/** The palettes a pack's libraries can show in, loaded as they are chosen. */
export class PaletteShelf {
  /** Every palette by the name it is chosen by; one no rule names goes by its file's. */
  private readonly files: ReadonlyMap<string, string>;
  private readonly held = new Map<string, Promise<Uint8Array>>();
  readonly names: readonly string[];

  constructor(
    private readonly folder: PackFolder,
    rules: PackRules,
    private readonly loose: readonly string[],
  ) {
    const named = [...rules.paletteFiles].sort(([a], [b]) => a.localeCompare(b));
    this.files = new Map([
      ...named,
      ...loose
        .map((path) => [looseName(path), path] as const)
        .filter(([name]) => !rules.paletteFiles.has(name)),
    ]);
    this.names = [...this.files.keys()];
  }

  has(name: string): boolean {
    return this.files.has(name);
  }

  /** The palette's 256 RGB triples. */
  load(name: string): Promise<Uint8Array> {
    let loading = this.held.get(name);
    if (loading === undefined) {
      const file = this.files.get(name);
      loading =
        file === undefined
          ? Promise.reject(new Error(`the pack has no palette "${name}"`))
          : readPalette((path) => this.folder.read(path), file);
      this.held.set(name, loading);
      loading.catch(() => this.held.delete(name));
    }
    return loading;
  }

  /**
   * The palettes to offer first for a library: those of the use shown, then of its other uses. `guessed`
   * says that no rule names one and the first is only a start.
   */
  choices(
    library: string,
    use: SpriteUse | null,
    uses: readonly SpriteUse[],
  ): { readonly first: readonly string[]; readonly guessed: boolean } {
    const ruled = [use, ...uses].flatMap((one) => one?.palettes ?? []).filter((name) => this.has(name));
    if (ruled.length > 0) return { first: [...new Set(ruled)], guessed: false };
    // The order icons, most of the interface's pictures, draw in this one.
    const icons = this.loose.map(looseName).filter((name) => name === 'iconsleft');
    const start = isInterfaceLibrary(library) ? icons : [];
    return { first: start.length > 0 ? start : this.names.slice(0, 1), guessed: true };
  }
}

const looseName = (path: string): string =>
  path
    .slice(path.lastIndexOf('/') + 1)
    .replace(/\.pcx$/i, '')
    .toLowerCase();
