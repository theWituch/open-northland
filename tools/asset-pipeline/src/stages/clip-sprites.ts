import { readFile } from 'node:fs/promises';
import { CLIP_SPRITES_DIR } from '@open-northland/data';
import { type Bmd, composeBmd, decodeBmd } from '@open-northland/formats/bmd/index';
import { FIGURE_KINDS, type Figure, figuresOf } from '@open-northland/formats/figures';
import { collectSourceFiles, type SourceRoots } from '../roots.js';

/** Every figure of the pack, or those below the folders `kinds` names, with its clips decoded. */
export async function readFigures(
  roots: SourceRoots,
  kinds: readonly string[] = FIGURE_KINDS,
): Promise<Figure<Bmd>[]> {
  const root = `${CLIP_SPRITES_DIR}/`;
  const wanted = (rel: string) =>
    rel.startsWith(root) && kinds.includes(rel.slice(root.length, rel.indexOf('/', root.length)));
  const files = [];
  for (const { rel, path } of await collectSourceFiles(roots, wanted)) {
    const content = decodeBmd(await readFile(path));
    files.push({ path: rel, length: content.bobs.length, content });
  }
  return figuresOf(files);
}

/** One layer of a figure as a single bob set. Every layer has the same ids: the clips follow each other by name. */
export function composeLayer(figure: Figure<Bmd>, layer: string): Bmd {
  return composeBmd(
    figure.clips.map(({ length, byLayer }) => {
      const bmd = byLayer.get(layer);
      return bmd === undefined ? { length } : { bmd, length };
    }),
  );
}
