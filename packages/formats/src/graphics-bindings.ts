/**
 * The graphics tables of a data pack and the `.bmd`-to-palette pairings they make. The converter and the
 * sprite editor both read the pack through this module, so they agree on which picture wears which palette.
 */

import {
  FISH_FIGURE,
  figureLayerRef,
  SIGNPOST_FIGURE,
  VIKING_HOME_ADDED_PALETTES,
  VIKING_HOME_FIGURE,
} from '@open-northland/data';
import {
  type BmdPaletteBinding,
  type DrawnBobs,
  extractBuildingGraphics,
  extractGraphicsBindings,
  extractHouseDrawnBobs,
  extractJobBaseGraphics,
  extractLandscapeDrawnBobs,
  extractLandscapeGraphics,
  extractPaletteIndex,
  extractParticleGraphics,
  type JobBaseGraphicsBinding,
  type PaletteAlias,
  type RuleSection,
} from './ini.js';

/** Where a graphics table lies under the data root. */
export interface GraphicsTableFile {
  readonly path: string;
  /** Its records name clips of a figure where the game's own tables number frames. */
  readonly drawnClips?: true;
}

export type GraphicsTableId =
  | 'animals'
  | 'landscapes'
  | 'particles'
  | 'humans'
  | 'vehicles'
  | 'houses'
  | 'mapHouses'
  | 'palettes';

const INIS = 'Data/engine2d/inis';

export const GRAPHICS_TABLES: Readonly<Record<GraphicsTableId, GraphicsTableFile>> = {
  animals: { path: `${INIS}/animals/jobgraphics.ini` },
  landscapes: { path: 'rules/objects/landscapes.ini', drawnClips: true },
  /** The shots, trails and puffs the engine flies or stages. */
  particles: { path: 'rules/particles/particles.ini', drawnClips: true },
  humans: { path: 'rules/types/humanstype/jobgraphics.ini' },
  vehicles: { path: 'rules/types/vehiclestype/jobgraphics.ini' },
  houses: { path: 'rules/buildings/houses.ini', drawnClips: true },
  /** The houses of the original game that maps place and the table above lacks. */
  mapHouses: { path: 'rules/buildings/map-houses.ini', drawnClips: true },
  palettes: { path: `${INIS}/palettes/palettes.ini` },
};

/** The tables a pack holds; an absent one contributes nothing. */
export type GraphicsTables = Readonly<Partial<Record<GraphicsTableId, readonly RuleSection[]>>>;

/**
 * One graphics-binding resolution: every `(bmd, palette)` binding, the palette `editname` index, the
 * `.bmd`s that bake build-time alpha, and per `.bmd` the bobs that bake coverage anyway.
 */
export interface GraphicsBindingSet {
  readonly bindings: readonly BmdPaletteBinding[];
  readonly palettes: readonly PaletteAlias[];
  readonly buildTimeBmds: ReadonlySet<string>;
  /** The bobs a `[GfxLandscape]` record draws and no `[GfxHouse]` record does, by house `.bmd`. A house `.bmd`
   *  also carries decor of its own (the lighthouse fire, the greek ruins), whose second byte is coverage,
   *  not a build threshold. A bob both draw stays the house's. */
  readonly coverageBobs: ReadonlyMap<string, ReadonlySet<number>>;
}

/** The `(bmd, palette)` identity of a binding - the unit an atlas file is emitted (and deduped) per. */
export function bindingKey(binding: Pick<BmdPaletteBinding, 'bmd' | 'paletteName'>): string {
  return `${binding.bmd} ${binding.paletteName}`;
}

/**
 * Drops `(bmd, palette)` duplicates within one source's records, keeping the first. Scoped to the
 * source, not to the bindings already accumulated: a pair a later source repeats dedups at conversion.
 */
function dedupeBindings(records: readonly BmdPaletteBinding[]): BmdPaletteBinding[] {
  const seen = new Set<string>();
  return records.filter((binding) => {
    const key = bindingKey(binding);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Flattens `[jobbasegraphics]` records into the flat {@link BmdPaletteBinding} shape. A human draws from
 * a body bob (coloured by `gfxpalettebasebody`) plus numbered head bobs (`gfxpalettebasehead`), so each
 * indexed slot becomes one binding paired with its palette. A body without `gfxpalettebasebody` uses the
 * same `test_human_00` floor as the runtime look join, which keeps body-only hero records such as Grizzu
 * decodable.
 * A head whose palette `editname` is absent is dropped.
 */
export function jobBaseGraphicsToBindings(records: readonly JobBaseGraphicsBinding[]): BmdPaletteBinding[] {
  const bindings: BmdPaletteBinding[] = [];
  for (const rec of records) {
    for (const slot of rec.body) {
      bindings.push({
        bmd: slot.bmd,
        shadowBmd: slot.shadowBmd,
        paletteName: rec.bodyPalette ?? 'test_human_00',
        tribeId: rec.tribeId,
        jobId: rec.jobId,
      });
    }
    for (const slot of rec.head) {
      if (rec.headPalette === undefined) continue;
      bindings.push({
        bmd: slot.bmd,
        shadowBmd: slot.shadowBmd,
        paletteName: rec.headPalette,
        tribeId: rec.tribeId,
        jobId: rec.jobId,
      });
    }
  }
  return bindings;
}

/** How one table's records reach the flat {@link BmdPaletteBinding} shape. */
interface GraphicsBindingSource {
  readonly table: GraphicsTableId;
  readonly read: (sections: readonly RuleSection[]) => readonly BmdPaletteBinding[];
  readonly dedupe?: true;
  /** The source's `.bmd`s bake construction-progress thresholds rather than coverage (`AtlasAlphaMode`). */
  readonly buildTime?: true;
  /** The bobs the source's records draw: a build-time source's keep their threshold, another's their
   *  coverage. */
  readonly drawnBobs?: (sections: readonly RuleSection[]) => readonly DrawnBobs[];
}

/** The base appearance alone draws: a `[jobchangegraphics]` record only gives colours. */
const readHumanJobGraphics = (sections: readonly RuleSection[]): BmdPaletteBinding[] =>
  jobBaseGraphicsToBindings(extractJobBaseGraphics(sections));

/** The binding skins, in the order their records enter the binding list. */
const GRAPHICS_BINDING_SOURCES: readonly GraphicsBindingSource[] = [
  { table: 'animals', read: extractGraphicsBindings },
  /** The map's pre-placed landscape-object bobs (trees, bushes, signs, wonders, harbours). The ~99 tree
   *  species share a dozen palettes, so records repeat a `(bmd, palette)` pair. */
  {
    table: 'landscapes',
    read: extractLandscapeGraphics,
    dedupe: true,
    drawnBobs: extractLandscapeDrawnBobs,
  },
  { table: 'particles', read: extractParticleGraphics, dedupe: true },
  /** The human body and head bob sets. */
  { table: 'humans', read: readHumanJobGraphics },
  /** Carts and ships of each tribe. Same flat `[jobgraphics]` grammar as the animals, differing only in
   *  cross-ref key (`logicvehicle`, which leaves `jobId` undefined). */
  { table: 'vehicles', read: extractGraphicsBindings },
  /** Every settlement house bound to its figure's body and palette. Records repeat a pair across tribes
   *  and levels. */
  {
    table: 'houses',
    read: extractBuildingGraphics,
    dedupe: true,
    buildTime: true,
    drawnBobs: extractHouseDrawnBobs,
  },
  { table: 'mapHouses', read: extractBuildingGraphics, dedupe: true, buildTime: true },
];


/**
 * The scout's guidepost is bound by the engine, not by any data table: "guidepost" appears in no
 * decodable binding (landscapes.ini and palettes.ini both checked), so it is hand-authored here.
 * `bridge01` is a named approximation, the single-colour fallback for the per-player
 * atlases `convertPlayerPaletteAtlases` bakes.
 */
const GUIDEPOST_BINDING: BmdPaletteBinding = {
  bmd: figureLayerRef(SIGNPOST_FIGURE, 'body'),
  shadowBmd: figureLayerRef(SIGNPOST_FIGURE, 'shadow'),
  paletteName: 'bridge01',
  tribeId: undefined,
  jobId: undefined,
};

/** The fish manager chooses this bob set and palette directly; no landscape record binds the pair. */
const FISH_BINDING: BmdPaletteBinding = {
  bmd: figureLayerRef(FISH_FIGURE, 'body'),
  shadowBmd: undefined,
  paletteName: 'fishes',
  tribeId: undefined,
  jobId: undefined,
};

/** The homes in the palettes the game adds to their records' own. */
const VIKING_HOME_BINDINGS: readonly BmdPaletteBinding[] = VIKING_HOME_ADDED_PALETTES.map((paletteName) => ({
  bmd: figureLayerRef(VIKING_HOME_FIGURE, 'body'),
  shadowBmd: figureLayerRef(VIKING_HOME_FIGURE, 'shadow'),
  paletteName,
  tribeId: undefined,
  jobId: undefined,
}));

/** `bobs` per `.bmd` of `within` less the ones `taken` names for the same `.bmd`. */
function withoutBobs(
  bobs: ReadonlyMap<string, ReadonlySet<number>>,
  taken: ReadonlyMap<string, ReadonlySet<number>>,
  within: ReadonlySet<string>,
): Map<string, Set<number>> {
  const out = new Map<string, Set<number>>();
  for (const [bmd, ids] of bobs) {
    if (!within.has(bmd)) continue;
    const kept = [...ids].filter((id) => !taken.get(bmd)?.has(id));
    if (kept.length > 0) out.set(bmd, new Set(kept));
  }
  return out;
}

/**
 * Merges every table's `.bmd`-to-palette pairings into one flat list, followed by the fish, guidepost and
 * home bindings the game itself chooses.
 *
 * The goods graphics table (`goods/goodgraphics.cif`) is deliberately absent: its `[goodgraphics]`
 * records carry only a `graphicshumanrandompalette` runtime-tint name and no `gfxbobmanagerbody`, so
 * there is no bob set to atlas.
 */
export function graphicsBindings(tables: GraphicsTables): GraphicsBindingSet {
  const bindings: BmdPaletteBinding[] = [];
  const buildTimeBmds = new Set<string>();
  const landscapeBobs = new Map<string, Set<number>>();
  const houseBobs = new Map<string, Set<number>>();
  for (const source of GRAPHICS_BINDING_SOURCES) {
    const sections = tables[source.table];
    if (sections === undefined) continue;
    const records = source.read(sections);
    if (source.buildTime) for (const record of records) buildTimeBmds.add(record.bmd);
    const drawn = source.buildTime ? houseBobs : landscapeBobs;
    for (const { bmd, bobIds } of source.drawnBobs?.(sections) ?? []) {
      const bobs = drawn.get(bmd) ?? new Set<number>();
      for (const bobId of bobIds) bobs.add(bobId);
      drawn.set(bmd, bobs);
    }
    bindings.push(...(source.dedupe ? dedupeBindings(records) : records));
  }
  bindings.push(FISH_BINDING, GUIDEPOST_BINDING, ...VIKING_HOME_BINDINGS);
  return {
    bindings,
    palettes: extractPaletteIndex(tables.palettes ?? []),
    buildTimeBmds,
    coverageBobs: withoutBobs(landscapeBobs, houseBobs, buildTimeBmds),
  };
}
