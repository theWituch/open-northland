import { readFile } from 'node:fs/promises';
import { type DrawnFigures, drawnFigures, withFrameNumbers } from '@open-northland/formats/drawn-clips';
import { iniBytesToSections, type RuleSection } from '@open-northland/formats/ini';
import { resolveSourceFile, type SourceRoots } from '../roots.js';
import { readFigures } from './clip-sprites.js';

/** The folders of `sprites/` whose figures the tables of houses, landscape objects and particles draw. */
const DRAWN_KINDS = ['buildings', 'effects', 'interface', 'objects'] as const;

/** The figures of one pack, read once: several stages read the same tables. */
const figuresOf = new WeakMap<SourceRoots, Promise<DrawnFigures>>();

/** Every figure a drawn table can name, by its folder. */
function readDrawnFigures(roots: SourceRoots): Promise<DrawnFigures> {
  const known = figuresOf.get(roots);
  if (known !== undefined) return known;
  const figures = readFigures(roots, DRAWN_KINDS).then(drawnFigures);
  figuresOf.set(roots, figures);
  return figures;
}

/** The sections of a table of houses, landscape objects or particles with frame numbers; undefined where it is absent. */
export async function readDrawnTable(
  roots: SourceRoots,
  relPath: string,
): Promise<RuleSection[] | undefined> {
  const path = await resolveSourceFile(roots, relPath);
  if (path === undefined) return undefined;
  return withFrameNumbers(iniBytesToSections(await readFile(path)), await readDrawnFigures(roots));
}
