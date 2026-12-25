import { readFile } from 'node:fs/promises';
import { type BobSequenceSet, isFigureLayer, type JobGraphics } from '@open-northland/data';
import {
  extractJobBaseGraphics,
  extractJobChangeGraphics,
  iniBytesToSections,
  type SourceRef,
} from '@open-northland/formats/ini';
import {
  firstPerJob,
  type JobChangeRecipes,
  jobChangeRows,
  jobGraphicsRows,
} from '@open-northland/formats/job-graphics';
import { HUMAN_GRAPHICS_FILE } from '../../data-layout.js';
import { resolveSourceFile, type SourceRoots } from '../../roots.js';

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
