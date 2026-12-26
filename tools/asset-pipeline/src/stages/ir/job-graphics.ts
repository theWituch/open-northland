import { readFile } from 'node:fs/promises';
import { type BobSequenceSet, isFigureLayer, type JobGraphics } from '@open-northland/data';
import {
  extractJobBaseGraphics,
  extractJobChangeGraphics,
  iniBytesToSections,
  type JobBaseGraphicsBinding,
  makeSource,
  type SourceRef,
} from '@open-northland/formats/ini';
import { HUMAN_GRAPHICS_FILE } from '../../data-layout.js';
import { resolveSourceFile, type SourceRoots } from '../../roots.js';

/** The IR rows of one source's `[jobbasegraphics]` records; a record missing its tribe or job is dropped. */
export function jobGraphicsRows(records: readonly JobBaseGraphicsBinding[], src: SourceRef): JobGraphics[] {
  const rows: JobGraphics[] = [];
  for (const rec of records) {
    const body = rec.body[0];
    if (rec.tribeId === undefined || rec.jobId === undefined || body === undefined) continue;
    rows.push({
      tribe: rec.tribeId,
      job: rec.jobId,
      body: body.bmd,
      ...(body.shadowBmd !== undefined ? { shadowBody: body.shadowBmd } : {}),
      heads: rec.head.map((h) => h.bmd),
      ...(rec.bodyPalette !== undefined ? { bodyPalette: rec.bodyPalette } : {}),
      ...(rec.headPalette !== undefined ? { headPalette: rec.headPalette } : {}),
      randomPalettes: [...rec.randomPalettes],
      source: makeSource(src, 'jobbasegraphics'),
    });
  }
  return rows;
}

/**
 * A `[jobchangegraphics]` record's palette part: the `gfxpaletterandom` names it lists in file order.
 * Original behavior: the loader keeps one change recipe per record, and each line overwrites the last.
 */
export interface JobChangeRecipes {
  readonly tribe: number;
  readonly job: number;
  readonly recipes: readonly string[];
}

/** The palette part of one source's `[jobchangegraphics]` records; a record missing its tribe or job is
 *  dropped. */
export function jobChangeRows(records: readonly JobBaseGraphicsBinding[]): JobChangeRecipes[] {
  return records.flatMap((rec) =>
    rec.tribeId === undefined || rec.jobId === undefined
      ? []
      : [{ tribe: rec.tribeId, job: rec.jobId, recipes: rec.randomPalettes }],
  );
}

/** The rows without the shadows no figure has. A record names its figure alone, and a figure need not cast one. */
export function withoutAbsentShadows<Row extends { readonly shadowBody?: string | undefined }>(
  rows: readonly Row[],
  figures: readonly BobSequenceSet[],
): (Omit<Row, 'shadowBody'> & Partial<Pick<Row, 'shadowBody'>>)[] {
  const cast = new Set(figures.map(({ shadowlib }) => shadowlib));
  return rows.map((row) => {
    const { shadowBody, ...rest } = row;
    return isFigureLayer(shadowBody) && !cast.has(shadowBody) ? rest : row;
  });
}

/** The first row per `(tribe, job)`. */
export function firstPerJob<Row extends { readonly tribe: number; readonly job: number }>(
  rows: readonly Row[],
): Row[] {
  const seen = new Set<string>();
  return rows.filter(({ tribe, job }) => {
    const key = `${tribe}:${job}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** The human graphics tables: `[jobbasegraphics]` looks and `[jobchangegraphics]` palette recipes. */
export interface HumanJobGraphics {
  readonly jobGraphics: JobGraphics[];
  readonly jobChanges: JobChangeRecipes[];
}

/** The human `[jobbasegraphics]` and `[jobchangegraphics]` tables; empty when the pack has no such rules. */
export async function loadJobGraphics(roots: SourceRoots): Promise<HumanJobGraphics> {
  const path = await resolveSourceFile(roots, HUMAN_GRAPHICS_FILE);
  const sections = path === undefined ? [] : iniBytesToSections(await readFile(path));
  const source: SourceRef = { file: HUMAN_GRAPHICS_FILE, layer: 'mod' };
  return {
    jobGraphics: firstPerJob(jobGraphicsRows(extractJobBaseGraphics(sections), source)),
    jobChanges: firstPerJob(jobChangeRows(extractJobChangeGraphics(sections))),
  };
}
