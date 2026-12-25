import { readFile } from 'node:fs/promises';
import {
  GRAPHICS_TABLES,
  type GraphicsBindingSet,
  type GraphicsTableId,
  graphicsBindings,
} from '@open-northland/formats/graphics-bindings';
import { iniBytesToSections, type RuleSection } from '@open-northland/formats/ini';
import { reportMissing } from '../../report.js';
import { resolveSourceFile, type SourceRoots } from '../../roots.js';
import { readDrawnTable } from '../drawn-clips.js';

/** Decodes one table into sections, or warns and yields nothing so a partial install still converts. */
async function readTable(roots: SourceRoots, id: GraphicsTableId): Promise<RuleSection[] | undefined> {
  const { path: relPath, drawnClips } = GRAPHICS_TABLES[id];
  if (drawnClips) {
    const sections = await readDrawnTable(roots, relPath);
    if (sections === undefined) reportMissing('graphics bindings', relPath, 'not found');
    return sections;
  }
  try {
    const path = await resolveSourceFile(roots, relPath);
    if (path === undefined) throw new Error('unresolved');
    return iniBytesToSections(await readFile(path));
  } catch {
    reportMissing('graphics bindings', relPath, 'not found or corrupt');
    return undefined;
  }
}

/** Reads every graphics table under `roots` and merges them into one {@link GraphicsBindingSet}. */
export async function resolveGraphicsBindings(roots: SourceRoots): Promise<GraphicsBindingSet> {
  const tables: Partial<Record<GraphicsTableId, readonly RuleSection[]>> = {};
  for (const id of Object.keys(GRAPHICS_TABLES) as GraphicsTableId[]) {
    const sections = await readTable(roots, id);
    if (sections !== undefined) tables[id] = sections;
  }
  return graphicsBindings(tables);
}
