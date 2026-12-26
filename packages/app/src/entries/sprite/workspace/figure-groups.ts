import { FIGURE_KINDS, type Figure } from '@open-northland/formats/figures';
import type { SpriteUse } from '../rules/uses.js';

/** A figure as the list shows it. */
export interface FigureEntry {
  /** Its folder below `sprites/`, as `people/north/man`. */
  readonly folder: string;
  readonly name: string;
  /** What the rules draw it for, for the list and its filter; none where no rule names it. */
  readonly labels: readonly string[];
}

export interface FigureGroup {
  readonly title: string;
  readonly entries: readonly FigureEntry[];
}

/** The pack's figures under the folders they lie in. */
export function groupFigures(
  figures: readonly Pick<Figure, 'folder'>[],
  uses: ReadonlyMap<string, readonly SpriteUse[]>,
): FigureGroup[] {
  const groups = new Map<string, FigureEntry[]>();
  for (const { folder } of [...figures].sort((a, b) => (a.folder < b.folder ? -1 : 1))) {
    const cut = folder.lastIndexOf('/');
    const title = folder.slice(0, cut);
    const labels = [...new Set((uses.get(folder) ?? []).map(({ label }) => label))];
    const entries = groups.get(title) ?? [];
    entries.push({ folder, name: folder.slice(cut + 1), labels });
    groups.set(title, entries);
  }
  return [...groups]
    .map(([title, entries]) => ({ title, entries }))
    .sort((a, b) => rankOf(a.title) - rankOf(b.title));
}

/** People, the figures edited most, come first. */
function rankOf(title: string): number {
  const kind = title.split('/')[0] ?? '';
  return kind === 'people' ? -1 : FIGURE_KINDS.indexOf(kind);
}

export const isInterfaceFigure = (folder: string): boolean => folder.startsWith('interface/');

/** The groups cut to the entries every word of `query` names, by folder or use. */
export function filterGroups(groups: readonly FigureGroup[], query: string): FigureGroup[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...groups];
  return groups.flatMap(({ title, entries }) => {
    const kept = entries.filter(({ folder, labels }) => {
      const text = `${folder} ${labels.join(' ')}`.toLowerCase();
      return words.every((word) => text.includes(word));
    });
    return kept.length === 0 ? [] : [{ title, entries: kept }];
  });
}
