/**
 * Human/creature job graphics bindings in both the flat `[jobgraphics]` schema and the indexed
 * `[jobbasegraphics]`/`[jobchangegraphics]` one.
 */

import { figureLayerRef } from '@open-northland/data';
import type { RuleProp, RuleSection } from '../grammar.js';
import {
  getPaletteName,
  normalizeAssetPath,
  normalizeOptionalPath,
  normalizePaletteName,
} from '../ir-fields.js';
import { findProp, findProps, getInt, getStr } from '../props.js';
import { type BmdPaletteBinding, readBmdPaletteBindings } from './bmd-palette.js';

/** The bindings of one flat `[jobgraphics]` record: `figure "animals/bear"`, or the library
 *  `gfxbobmanagerbody "<body>.bmd" ["<shadow>.bmd"]`, coloured by `gfxpalettebody "<editname>"`. */
function readJobGraphics(sec: RuleSection): BmdPaletteBinding[] {
  const figure = getStr(sec, 'figure');
  if (figure === undefined) return readBmdPaletteBindings(sec, 'gfxbobmanagerbody', 'gfxpalettebody');
  const paletteName = getPaletteName(sec, 'gfxpalettebody');
  if (paletteName === undefined) return [];
  return [
    {
      bmd: figureLayerRef(figure, 'body'),
      shadowBmd: figureLayerRef(figure, 'shadow'),
      paletteName,
      tribeId: getInt(sec, 'logictribe'),
      jobId: getInt(sec, 'logicjob'),
    },
  ];
}

/** Extracts the flat `[jobgraphics]` records of the animals and the vehicles. */
export function extractGraphicsBindings(sections: readonly RuleSection[]): BmdPaletteBinding[] {
  return sections.flatMap((sec) => (sec.name === 'jobgraphics' ? readJobGraphics(sec) : []));
}

/** One `[jobgraphics]` record of `vehiclestype/jobgraphics.ini`: the body bob a tribe draws a vehicle
 *  type with. Keyed by `logicvehicle`, which the flat binding shape has no slot for. */
export interface VehicleGraphicsBinding {
  readonly tribeId: number;
  readonly vehicleType: number;
  readonly bmd: string;
  readonly shadowBmd: string | undefined;
  readonly paletteName: string;
}

/** Reads the `[jobgraphics]` records that name a `logictribe` and a `logicvehicle`; a record short of
 *  either key, a body bob or a palette is skipped. */
export function extractVehicleGraphicsBindings(sections: readonly RuleSection[]): VehicleGraphicsBinding[] {
  const out: VehicleGraphicsBinding[] = [];
  for (const sec of sections) {
    if (sec.name !== 'jobgraphics') continue;
    const tribeId = getInt(sec, 'logictribe');
    const vehicleType = getInt(sec, 'logicvehicle');
    const [binding] = readJobGraphics(sec);
    if (tribeId === undefined || vehicleType === undefined || binding === undefined) continue;
    out.push({
      tribeId,
      vehicleType,
      bmd: binding.bmd,
      shadowBmd: binding.shadowBmd,
      paletteName: binding.paletteName,
    });
  }
  return out;
}

export interface IndexedBobManager {
  /** The leading int slot index (`gfxbobmanagerbody 0 ...`); head bobs come in numbered variant slots. */
  readonly index: number;
  /** The bob set, as a normalized `data/.../foo.bmd` relative path (forward slashes, lower-case). */
  readonly bmd: string;
  /** The matching shadow bob set, same normalization; head bobs never carry one. */
  readonly shadowBmd: string | undefined;
}

/**
 * One human's full graphics binding from a `[jobbasegraphics]` record: a body bob plus zero-or-more
 * numbered head bobs, each a `gfxbobmanagerbody/head <index> "<bmd>" ["<shadow>"]` line whose leading
 * int shifts the `.bmd` path off `values[0]`. A figure kept as one file per clip is named by its folder
 * instead, `figure "people/frank/man"`, and its heads in slot order, `heads "bald" "bald"`. Palettes split three ways: `gfxpalettebasebody` and
 * `gfxpalettebasehead` colour the two bob sets, and each `gfxpaletterandom` line names a
 * `randompalette.ini` recipe the human may roll.
 */
export interface JobBaseGraphicsBinding {
  /** The record's `logictribe` id, when it carries the key. */
  readonly tribeId: number | undefined;
  /** The record's `logicjob` id, when it carries the key. */
  readonly jobId: number | undefined;
  /** The `gfxbobmanagerbody` slots in file order; a record with none is skipped. */
  readonly body: readonly IndexedBobManager[];
  /** The `gfxbobmanagerhead` slots in file order; empty for the body-only creatures. */
  readonly head: readonly IndexedBobManager[];
  /** The `gfxpalettebasebody` `editname`, lower-cased. */
  readonly bodyPalette: string | undefined;
  /** The `gfxpalettebasehead` `editname`, lower-cased. */
  readonly headPalette: string | undefined;
  /** The `gfxpaletterandom` recipe names in file order, lower-cased. */
  readonly randomPalettes: readonly string[];
}

/**
 * Parses an indexed bob-manager line, `gfxbobmanagerbody 0 "<bmd>" ["<shadow>"]`. A non-numeric or
 * absent index falls back to 0 so a slightly malformed slot still binds its `.bmd`.
 */
function parseIndexedBobManager(prop: RuleProp): IndexedBobManager | undefined {
  const index = Number.parseInt(prop.values[0] ?? '', 10);
  const bmd = prop.values[1];
  if (bmd === undefined || bmd.trim() === '') return undefined;
  const shadow = prop.values[2];
  return {
    index: Number.isNaN(index) ? 0 : index,
    bmd: normalizeAssetPath(bmd),
    shadowBmd: normalizeOptionalPath(shadow),
  };
}

/**
 * Reduces every section named `sectionName` to a {@link JobBaseGraphicsBinding}: `[jobbasegraphics]` and
 * `[jobchangegraphics]` differ only in section name and intent, not grammar.
 */
function extractIndexedGraphics(
  sections: readonly RuleSection[],
  sectionName: string,
): JobBaseGraphicsBinding[] {
  const bindings: JobBaseGraphicsBinding[] = [];
  for (const sec of sections) {
    if (sec.name !== sectionName) continue;
    const body: IndexedBobManager[] = [];
    for (const p of findProps(sec, 'gfxbobmanagerbody')) {
      const slot = parseIndexedBobManager(p);
      if (slot !== undefined) body.push(slot);
    }
    const figure = getStr(sec, 'figure');
    if (figure !== undefined)
      body.push({
        index: 0,
        bmd: figureLayerRef(figure, 'body'),
        shadowBmd: figureLayerRef(figure, 'shadow'),
      });
    const head: IndexedBobManager[] = [];
    if (figure !== undefined)
      for (const [index, name] of (findProp(sec, 'heads')?.values ?? []).entries())
        head.push({ index, bmd: figureLayerRef(figure, `head_${name}`), shadowBmd: undefined });
    for (const p of findProps(sec, 'gfxbobmanagerhead')) {
      const slot = parseIndexedBobManager(p);
      if (slot !== undefined) head.push(slot);
    }
    bindings.push({
      tribeId: getInt(sec, 'logictribe'),
      jobId: getInt(sec, 'logicjob'),
      body,
      head,
      bodyPalette: getPaletteName(sec, 'gfxpalettebasebody'),
      headPalette: getPaletteName(sec, 'gfxpalettebasehead'),
      randomPalettes: findProps(sec, 'gfxpaletterandom').flatMap((p) => {
        const name = p.values[0];
        return name !== undefined && name.trim() !== '' ? [normalizePaletteName(name)] : [];
      }),
    });
  }
  return bindings;
}

/**
 * Extracts the `[jobbasegraphics]` base-appearance records that name a body bob from
 * `types/humanstype/jobgraphics.ini`.
 */
export function extractJobBaseGraphics(sections: readonly RuleSection[]): JobBaseGraphicsBinding[] {
  return extractIndexedGraphics(sections, 'jobbasegraphics').filter(({ body }) => body.length > 0);
}

/**
 * Extracts the `[jobchangegraphics]` records from the same files: the equipment/job skin that reskins a
 * human for a specific `(logictribe, logicjob)` over the base appearance. A record may name palettes alone.
 */
export function extractJobChangeGraphics(sections: readonly RuleSection[]): JobBaseGraphicsBinding[] {
  return extractIndexedGraphics(sections, 'jobchangegraphics');
}
