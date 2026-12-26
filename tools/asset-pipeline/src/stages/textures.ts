import { readFile, rm } from 'node:fs/promises';
import { basename, join } from 'node:path';
import type { GfxPatternTransition } from '@open-northland/data';
import { writeFileWithParents } from '../files.js';
import { reportMissing } from '../report.js';
import { collectSourceFiles, DATA_TEXTURES_DIR, type SourceRoots } from '../roots.js';
import { TEXTURES_DIR } from './content-tree.js';

const PAGES_PREFIX = `${DATA_TEXTURES_DIR}/`;

/**
 * Copies the pack's ground pages and transition overlays, ready `.png` files the app fetches by their
 * IR reference, lower-cased under {@link TEXTURES_DIR}. Returns the names it wrote.
 */
export async function copyTextures(roots: SourceRoots, outDir: string): Promise<ReadonlySet<string>> {
  await rm(join(outDir, TEXTURES_DIR), { recursive: true, force: true });
  const names = new Set<string>();
  const pages = await collectSourceFiles(
    roots,
    (rel) =>
      rel.startsWith(PAGES_PREFIX) && rel.endsWith('.png') && !rel.slice(PAGES_PREFIX.length).includes('/'),
  );
  for (const { rel, path } of pages) {
    const name = basename(rel).toLowerCase();
    await writeFileWithParents(join(outDir, TEXTURES_DIR, name), await readFile(path));
    names.add(name);
  }
  return names;
}

/** Reports each overlay a `[transition]` record draws whose masked page is not among `pages`. */
export function reportAbsentOverlays(
  transitions: readonly Pick<GfxPatternTransition, 'texture' | 'textureAlpha'>[],
  pages: ReadonlySet<string>,
): void {
  const overlays = new Set(
    transitions.flatMap(({ texture, textureAlpha }) =>
      texture !== undefined && textureAlpha !== undefined
        ? [basename(texture).replace(/\.pcx$/i, '.masked.png')]
        : [],
    ),
  );
  for (const page of overlays) {
    if (!pages.has(page)) reportMissing('pictures', `masked page ${page}`, `not under ${PAGES_PREFIX}`);
  }
}
