/**
 * Human/creature job graphics bindings in both the flat `[jobgraphics]` schema and the humans'
 * `[jobbasegraphics]`/`[jobchangegraphics]` one.
 */

import { figureLayerRef } from '@open-northland/data';
import type { RuleSection } from '../grammar.js';
import { getPaletteName, normalizePaletteName } from '../ir-fields.js';
import { findProp, findProps, getInt, getStr } from '../props.js';
import type { BmdPaletteBinding } from './bmd-palette.js';

/** The binding of one flat `[jobgraphics]` record: `figure "animals/bear"` coloured by
 *  `gfxpalettebody "<editname>"`; undefined for one short of either. */
function readJobGraphics(sec: RuleSection): BmdPaletteBinding | undefined {
  const figure = getStr(sec, 'figure');
  const paletteName = getPaletteName(sec, 'gfxpalettebody');
  if (figure === undefined || paletteName === undefined) return undefined;
  return {
    bmd: figureLayerRef(figure, 'body'),
    shadowBmd: figureLayerRef(figure, 'shadow'),
    paletteName,
    tribeId: getInt(sec, 'logictribe'),
    jobId: getInt(sec, 'logicjob'),
  };
}

/** Extracts the flat `[jobgraphics]` records of the animals and the vehicles. */
export function extractGraphicsBindings(sections: readonly RuleSection[]): BmdPaletteBinding[] {
  return sections.flatMap((sec) => (sec.name === 'jobgraphics' ? (readJobGraphics(sec) ?? []) : []));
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
 *  either key, a figure or a palette is skipped. */
export function extractVehicleGraphicsBindings(sections: readonly RuleSection[]): VehicleGraphicsBinding[] {
  const out: VehicleGraphicsBinding[] = [];
  for (const sec of sections) {
    if (sec.name !== 'jobgraphics') continue;
    const tribeId = getInt(sec, 'logictribe');
    const vehicleType = getInt(sec, 'logicvehicle');
    const binding = readJobGraphics(sec);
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

/**
 * One human's graphics binding from a `[jobbasegraphics]` record: `figure "people/frank/man"` and the heads
 * a person may get, `heads "bald" "bald"`. Palettes split three ways: `gfxpalettebasebody` and
 * `gfxpalettebasehead` colour the body and the heads, and each `gfxpaletterandom` line names a
 * `randompalette.ini` recipe the human may roll.
 */
export interface JobBaseGraphicsBinding {
  /** The record's `logictribe` id, when it carries the key. */
  readonly tribeId: number | undefined;
  /** The record's `logicjob` id, when it carries the key. */
  readonly jobId: number | undefined;
  /** The body and shadow of the figure; undefined where the record names none. */
  readonly body: { readonly bmd: string; readonly shadowBmd: string } | undefined;
  /** The head layers in the record's order; empty for the body-only creatures. */
  readonly heads: readonly string[];
  /** The `gfxpalettebasebody` `editname`, lower-cased. */
  readonly bodyPalette: string | undefined;
  /** The `gfxpalettebasehead` `editname`, lower-cased. */
  readonly headPalette: string | undefined;
  /** The `gfxpaletterandom` recipe names in file order, lower-cased. */
  readonly randomPalettes: readonly string[];
}

/**
 * Reduces every section named `sectionName` to a {@link JobBaseGraphicsBinding}: `[jobbasegraphics]` and
 * `[jobchangegraphics]` differ only in section name and intent, not grammar.
 */
function extractHumanGraphics(
  sections: readonly RuleSection[],
  sectionName: string,
): JobBaseGraphicsBinding[] {
  const bindings: JobBaseGraphicsBinding[] = [];
  for (const sec of sections) {
    if (sec.name !== sectionName) continue;
    const figure = getStr(sec, 'figure');
    const layer = (name: string): string[] => (figure === undefined ? [] : [figureLayerRef(figure, name)]);
    bindings.push({
      tribeId: getInt(sec, 'logictribe'),
      jobId: getInt(sec, 'logicjob'),
      body:
        figure === undefined
          ? undefined
          : { bmd: figureLayerRef(figure, 'body'), shadowBmd: figureLayerRef(figure, 'shadow') },
      heads: (findProp(sec, 'heads')?.values ?? []).flatMap((name) => layer(`head_${name}`)),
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
 * Extracts the `[jobbasegraphics]` base-appearance records that name a figure from
 * `types/humanstype/jobgraphics.ini`.
 */
export function extractJobBaseGraphics(sections: readonly RuleSection[]): JobBaseGraphicsBinding[] {
  return extractHumanGraphics(sections, 'jobbasegraphics').filter(({ body }) => body !== undefined);
}

/**
 * Extracts the `[jobchangegraphics]` records from the same files: the equipment/job skin that reskins a
 * human for a specific `(logictribe, logicjob)` over the base appearance. A record may name palettes alone.
 */
export function extractJobChangeGraphics(sections: readonly RuleSection[]): JobBaseGraphicsBinding[] {
  return extractHumanGraphics(sections, 'jobchangegraphics');
}
