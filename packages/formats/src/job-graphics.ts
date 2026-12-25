/** The human look and job-change rows of the graphics tables, and how the readable and base layers merge. */

import type { JobGraphics } from '@open-northland/data';
import { type JobBaseGraphicsBinding, makeSource, type SourceRef } from './ini.js';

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
