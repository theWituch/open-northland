import { FEMALE_JOBS } from '@open-northland/content/catalog/jobs';
import type { ContentIr } from '@open-northland/content/ir/rows';
import { lookFrom } from '@open-northland/content/settler-gfx/tribe-looks';
import type { CharacterPalette } from '@open-northland/render';

/** One editable human look: a `[jobbasegraphics]` record's body, heads and palettes. */
export interface EditorLook {
  /** The first `logicjob` drawn in this look, which keys it in the URL. */
  readonly job: number;
  /** Every job of the tribe whose record draws exactly this look. */
  readonly jobs: readonly number[];
  readonly label: string;
  readonly bodyBmd: string;
  readonly headBmds: readonly string[];
  readonly palette: CharacterPalette;
  readonly female: boolean;
}

export interface EditorTribe {
  readonly id: number;
  readonly label: string;
}

/** Human bodies; the `.indexed` atlases the editor paints exist for them alone. */
const HUMAN_BODY_PREFIX = 'cr_hum_body';

/** The tribes with at least one human `[jobbasegraphics]` record, by tribe id. */
export function editorTribes(ir: ContentIr | null): EditorTribe[] {
  const ids = new Set<number>();
  for (const row of ir?.jobGraphics ?? []) {
    if (lookFrom(row).bodyBmd.startsWith(HUMAN_BODY_PREFIX)) ids.add(row.tribe);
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
  const byKey = new Map<string, { look: ReturnType<typeof lookFrom>; jobs: number[] }>();
  for (const row of rows) {
    const look = lookFrom(row);
    if (!look.bodyBmd.startsWith(HUMAN_BODY_PREFIX)) continue;
    const { body, head, random } = look.palette;
    const key = [look.bodyBmd, look.headBmds.join(','), body, head, random.join(',')].join('|');
    const held = byKey.get(key);
    if (held === undefined) byKey.set(key, { look, jobs: [row.job] });
    else if (!held.jobs.includes(row.job)) held.jobs.push(row.job);
  }
  return [...byKey.values()].map(({ look, jobs }) => {
    const job = jobs[0] ?? look.job;
    const others = jobs.length > 1 ? ` +${jobs.length - 1}` : '';
    return {
      job,
      jobs,
      label: `${jobNames.get(job) ?? 'job'} ${job}${others} · ${look.bodyBmd}`,
      bodyBmd: look.bodyBmd,
      headBmds: look.headBmds,
      palette: look.palette,
      female: FEMALE_JOBS.has(job),
    };
  });
}
