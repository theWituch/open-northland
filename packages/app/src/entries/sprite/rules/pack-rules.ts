import type { ContentIr, JobGraphicsRow } from '@open-northland/content/ir/rows';
import { humanPaletteBook } from '@open-northland/content/sprite-sheet/human-palettes';
import type { HumanPalettes } from '@open-northland/data';
import {
  GRAPHICS_TABLES,
  type GraphicsBindingSet,
  type GraphicsTableId,
  type GraphicsTables,
  graphicsBindings,
} from '@open-northland/formats/graphics-bindings';
import { buildHumanPalettes } from '@open-northland/formats/human-palettes';
import {
  cifBytesToSections,
  extractBobSequences,
  extractGfxAnimAtomics,
  extractGfxWalkAtomics,
  extractJobBaseGraphics,
  extractJobs,
  extractTribes,
  iniBytesToSections,
  paletteAliasMap,
  type RuleSection,
  type SourceRef,
} from '@open-northland/formats/ini';
import { jobGraphicsRows, mergeJobGraphics } from '@open-northland/formats/job-graphics';
import { decodePcx } from '@open-northland/formats/pcx';
import { extractRandomPalettes } from '@open-northland/formats/random-palette';
import type { HumanPaletteBook } from '@open-northland/render';

const ANIMATIONS_INI = 'rules/map-animations/animations.ini';
const TRIBES_INI = 'rules/tribes/tribetypes.ini';
const JOBS_INI = 'Data/logic/jobtypes.ini';
const VEHICLES_INI = 'Data/logic/vehicletypes.ini';
const RANDOM_PALETTES_INI = 'Data/engine2d/inis/humans/randompalette.ini';

/** Every `.ini` file {@link loadPackRules} reads. */
export const PACK_INI_FILES: readonly string[] = [
  ...Object.values(GRAPHICS_TABLES).map(({ path }) => path),
  ANIMATIONS_INI,
  TRIBES_INI,
  JOBS_INI,
  VEHICLES_INI,
  RANDOM_PALETTES_INI,
].filter((path) => path.endsWith('.ini'));

/** 256 RGB triples. */
const PALETTE_BYTES = 768;

/** Reads a file of the pack by its path below `base/`; null when it is absent. */
export type ReadPackFile = (path: string) => Promise<Uint8Array | null>;

/** How settlers are coloured: the composed palettes and what the panel offers to compose. */
export interface HumanColours {
  readonly book: HumanPaletteBook;
  readonly bases: readonly string[];
  readonly armorTiers: number;
}

/** What a pack's rule files say of its sprite libraries, as they lie in the folder. */
export interface PackRules {
  readonly tables: GraphicsTables;
  readonly bindings: GraphicsBindingSet;
  readonly animations: readonly RuleSection[];
  readonly vehicles: readonly RuleSection[];
  /** The rows the game's own looks and clips are joined from. */
  readonly ir: ContentIr;
  /** Base-table looks a readable rule replaces: they draw no settler, yet name libraries nothing else does. */
  readonly replacedLooks: readonly JobGraphicsRow[];
  /** Every named palette's file, by name. */
  readonly paletteFiles: ReadonlyMap<string, string>;
  readonly humans: HumanColours | undefined;
  /** What could not be read, for the person to see. */
  readonly problems: readonly string[];
}

const RULES: SourceRef = { file: 'pack', layer: 'mod' };

/** Read every rule file the catalogue needs. A missing or broken one is a problem, not a failure. */
export async function loadPackRules(read: ReadPackFile): Promise<PackRules> {
  const problems: string[] = [];
  const attempt = <T>(what: string, make: () => T, otherwise: T): T => {
    try {
      return make();
    } catch (err) {
      problems.push(`${what}: ${err instanceof Error ? err.message : String(err)}`);
      return otherwise;
    }
  };
  const sectionsOf = async (path: string, encrypted = false): Promise<readonly RuleSection[]> => {
    const bytes = await read(path);
    if (bytes === null) {
      problems.push(`${path} is missing`);
      return [];
    }
    return attempt(path, () => (encrypted ? cifBytesToSections(bytes) : iniBytesToSections(bytes)), []);
  };

  const tables: Partial<Record<GraphicsTableId, readonly RuleSection[]>> = {};
  const ids = Object.keys(GRAPHICS_TABLES) as GraphicsTableId[];
  const readTables = Promise.all(
    ids.map(async (id) => {
      const { path, encrypted } = GRAPHICS_TABLES[id];
      tables[id] = await sectionsOf(path, encrypted);
    }),
  );
  const [animations, tribes, jobs, vehicles, randomPalettes] = await Promise.all([
    sectionsOf(ANIMATIONS_INI),
    sectionsOf(TRIBES_INI),
    sectionsOf(JOBS_INI),
    sectionsOf(VEHICLES_INI),
    sectionsOf(RANDOM_PALETTES_INI),
    readTables,
  ]);

  const looksOf = (id: GraphicsTableId) => jobGraphicsRows(extractJobBaseGraphics(tables[id] ?? []), RULES);
  const baseLooks = looksOf('baseHumans');
  const jobGraphics = mergeJobGraphics([looksOf('humans'), baseLooks]);
  const bindings = graphicsBindings(tables);
  const paletteFiles = paletteAliasMap(bindings.palettes);
  // The rows `ir.json` holds; their schemas type a key the JSON leaves out as undefined.
  const rows = {
    jobGraphics,
    bobSequences: attempt(ANIMATIONS_INI, () => extractBobSequences(animations, RULES), []),
    gfxAtomics: attempt(ANIMATIONS_INI, () => extractGfxAnimAtomics(animations, RULES), []),
    gfxWalkAtomics: attempt(ANIMATIONS_INI, () => extractGfxWalkAtomics(animations, RULES), []),
    jobs: attempt(JOBS_INI, () => extractJobs(jobs, RULES), []),
    tribes: attempt(TRIBES_INI, () => extractTribes(tribes, RULES), []),
  } as ContentIr;

  let humanPalettes: HumanPalettes | undefined;
  try {
    humanPalettes = await buildHumanPalettes({
      recipes: extractRandomPalettes(randomPalettes),
      paletteSections: tables.palettes ?? [],
      jobGraphics,
      jobChanges: [],
      goods: [],
      loadPalette: (file) => readPalette(read, file),
    });
  } catch (err) {
    problems.push(`settler colours: ${err instanceof Error ? err.message : String(err)}`);
  }
  const ir = humanPalettes === undefined ? rows : { ...rows, humanPalettes };
  const book = humanPaletteBook(ir);
  return {
    tables,
    bindings,
    animations,
    vehicles,
    ir,
    replacedLooks: baseLooks.filter((look) => !jobGraphics.includes(look)) as JobGraphicsRow[],
    paletteFiles,
    humans:
      book === undefined || humanPalettes === undefined
        ? undefined
        : { book, bases: Object.keys(humanPalettes.bases), armorTiers: humanPalettes.armorRecipes.length },
    problems,
  };
}

/** The 256 RGB triples a `.pcx` of the pack ends with. */
export async function readPalette(read: ReadPackFile, file: string): Promise<Uint8Array> {
  const bytes = await read(file);
  if (bytes === null) throw new Error(`${file} is missing`);
  const { palette } = decodePcx(bytes);
  if (palette?.length !== PALETTE_BYTES) throw new Error(`${file} has no palette`);
  return palette;
}
