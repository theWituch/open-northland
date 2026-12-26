import { FEMALE_JOBS } from '@open-northland/content/catalog/jobs';
import type { ContentIr, JobGraphicsRow } from '@open-northland/content/ir/rows';
import { lookFrom } from '@open-northland/content/settler-gfx/tribe-looks';
import { figureLayerOf, isHumanBobSet } from '@open-northland/data';
import type { CharacterPalette } from '@open-northland/render';

/** One editable human look: a `[jobbasegraphics]` record's body, heads and palettes. */
export interface EditorLook {
  /** The first `logicjob` drawn in this look, which keys it in the URL. */
  readonly job: number;
  /** Every job of the tribe whose record draws exactly this look. */
  readonly jobs: readonly number[];
  readonly label: string;
  /** The figure the look is drawn from. */
  readonly figure: string;
  /** Its layers the look may wear as a head. */
  readonly heads: readonly string[];
  readonly palette: CharacterPalette;
  readonly female: boolean;
}

export interface EditorTribe {
  readonly id: number;
  readonly label: string;
}

/** The human figure a record draws; some monster jobs draw an animal. */
function humanFigure(row: JobGraphicsRow): string | undefined {
  const figure = figureLayerOf(row.body)?.figure;
  return figure !== undefined && isHumanBobSet(figure) ? figure : undefined;
}

/** The tribes with at least one human `[jobbasegraphics]` record, by tribe id. */
export function editorTribes(ir: ContentIr | null): EditorTribe[] {
  const ids = new Set<number>();
  for (const row of ir?.jobGraphics ?? []) {
    if (humanFigure(row) !== undefined) ids.add(row.tribe);
  }
  const names = new Map<number, string>();
  for (const tribe of ir?.tribes ?? []) {
    const label = tribe.name ?? tribe.id;
    if (tribe.typeId !== undefined && label !== undefined && !names.has(tribe.typeId))
      names.set(tribe.typeId, label);
  }
  return [...ids].sort((a, b) => a - b).map((id) => ({ id, label: names.get(id) ?? `tribe ${id}` }));
}

/**
 * `tribe`'s human looks in job order. Jobs whose records draw the same body, heads and palettes share
 * one look, labelled by its first job.
 */
export function tribeEditorLooks(ir: ContentIr | null, tribe: number): EditorLook[] {
  const jobNames = new Map<number, string>();
  for (const job of ir?.jobs ?? []) {
    if (job.typeId !== undefined && job.id !== undefined) jobNames.set(job.typeId, job.id);
  }
  const rows = (ir?.jobGraphics ?? []).filter((row) => row.tribe === tribe).sort((a, b) => a.job - b.job);
  const byKey = new Map<
    string,
    { look: Pick<EditorLook, 'figure' | 'heads' | 'palette'>; first: number; others: number[] }
  >();
  for (const row of rows) {
    const figure = humanFigure(row);
    if (figure === undefined) continue;
    const { palette } = lookFrom(row);
    const heads = [...new Set(row.heads.flatMap((head) => figureLayerOf(head)?.layer ?? []))];
    const key = [figure, heads.join(','), palette.body, palette.head, palette.random.join(',')].join('|');
    const held = byKey.get(key);
    if (held === undefined) byKey.set(key, { look: { figure, heads, palette }, first: row.job, others: [] });
    else if (held.first !== row.job && !held.others.includes(row.job)) held.others.push(row.job);
  }
  return [...byKey.values()].map(({ look, first, others }) => ({
    ...look,
    job: first,
    jobs: [first, ...others],
    label: `${jobNames.get(first) ?? 'job'} ${first}${others.length > 0 ? ` +${others.length}` : ''}`,
    female: FEMALE_JOBS.has(first),
  }));
}
