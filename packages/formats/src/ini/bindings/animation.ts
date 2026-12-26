/**
 * Animation frame bindings from `mapmoveableanimations/animations.ini` - the
 * `[gfxanimatomic]` per-facing atomic-action frame lists and the `[gfxwalkatomic]` good → loaded-gait table.
 */

import { GfxAnimAtomic, GfxWalkAtomic } from '@open-northland/data';
import type { RuleSection } from '../grammar.js';
import { makeSource, type SourceRef } from '../ir-fields.js';
import { findProps, getInt, getStr } from '../props.js';
import { GFX_ANIM_MODE_IN_HOUSE } from './animation-inhouse.js';

/**
 * Parse the repeated `<key> <dir> <idx…>` frame-list lines of one section, placing each list at its
 * `<dir>` slot so the outer index is the direction regardless of file order. A missing intermediate dir
 * stays an empty list; `undefined` when the section carries no such key. Order and repeats are kept
 * verbatim - a repeated index is an authored hold.
 */
function dirIndexedFrameLists(sec: RuleSection, key: string): number[][] | undefined {
  const props = findProps(sec, key);
  if (props.length === 0) return undefined;
  const byDir = new Map<number, number[]>();
  for (const p of props) {
    const dir = Number.parseInt(p.values[0] ?? '', 10);
    if (Number.isNaN(dir) || dir < 0) continue;
    const ids = p.values
      .slice(1)
      .map((v) => Number.parseInt(v, 10))
      .filter((n) => !Number.isNaN(n) && n >= 0);
    byDir.set(dir, ids);
  }
  if (byDir.size === 0) return undefined;
  const maxDir = Math.max(...byDir.keys());
  const dirFrames: number[][] = [];
  for (let d = 0; d <= maxDir; d++) dirFrames.push(byDir.get(d) ?? []);
  return dirFrames;
}

/**
 * Extracts the `[gfxanimatomic]` records from `mapmoveableanimations/animations.ini` into
 * {@link GfxAnimAtomic} rows, reading the `gfxanimframelistdir <dir> <idx…>` lines that lay an animation
 * out per facing. One `(job, action)` may carry several records (the unarmed soldier's punch variants)
 * and all are emitted, so a consumer resolves by `(tribe, job, action)` or by `bodySeq` name. A record
 * missing its tribe/job/action or carrying no frame list is skipped, never thrown; one without
 * `clip` keeps its lists as bob ids. The body-less `gfxanimmode 2` records are
 * `extractGfxInHousePrograms`'s.
 */
export function extractGfxAnimAtomics(sections: readonly RuleSection[], src: SourceRef): GfxAnimAtomic[] {
  const out: GfxAnimAtomic[] = [];
  for (const sec of sections) {
    if (sec.name !== 'gfxanimatomic') continue;
    const mode = getInt(sec, 'gfxanimmode');
    if (mode === GFX_ANIM_MODE_IN_HOUSE) continue;
    const tribe = getInt(sec, 'logictribe');
    const job = getInt(sec, 'logicjob');
    const action = getInt(sec, 'logicatomicaction');
    if (tribe === undefined || job === undefined || action === undefined) continue;
    const bodySeq = getStr(sec, 'clip');
    const headSeq = getStr(sec, 'headclip');
    let dirFrames = dirIndexedFrameLists(sec, 'gfxanimframelistdir');
    if (dirFrames === undefined) {
      // A non-directional record: one facing-locked list (`gfxanimframelist <idx…>` - no leading dir).
      const single = findProps(sec, 'gfxanimframelist')[0];
      if (single === undefined) continue;
      const ids = single.values.map((v) => Number.parseInt(v, 10)).filter((n) => !Number.isNaN(n) && n >= 0);
      dirFrames = [ids];
    }
    if (dirFrames.every((list) => list.length === 0)) continue; // nothing to draw
    const subId = getInt(sec, 'logicinhouseatomicsubid');
    out.push(
      GfxAnimAtomic.parse({
        tribe,
        job,
        action,
        ...(bodySeq !== undefined && bodySeq.trim() !== '' ? { bodySeq } : {}),
        ...(headSeq !== undefined && headSeq.trim() !== '' ? { headSeq } : {}),
        dirFrames,
        ...(mode !== undefined && mode >= 0 ? { mode } : {}),
        ...(subId !== undefined && subId > 0 ? { subId } : {}),
        source: makeSource(src, 'gfxanimatomic'),
      }),
    );
  }
  return out;
}

/**
 * Extracts the `[gfxwalkatomic]` good → loaded-gait records from
 * `mapmoveableanimations/animations.ini`. The binding is not derivable from the good's name (honey binds
 * `..._walk_potion`, wool `..._walk_flour`). A record missing its tribe/job/good or its body seq is
 * skipped, never thrown.
 */
export function extractGfxWalkAtomics(sections: readonly RuleSection[], src: SourceRef): GfxWalkAtomic[] {
  const out: GfxWalkAtomic[] = [];
  for (const sec of sections) {
    if (sec.name !== 'gfxwalkatomic') continue;
    const tribe = getInt(sec, 'logictribe');
    const job = getInt(sec, 'logicjob');
    const goodType = getInt(sec, 'logicgoodtype');
    const bodySeq = getStr(sec, 'clip');
    if (
      tribe === undefined ||
      job === undefined ||
      goodType === undefined ||
      bodySeq === undefined ||
      bodySeq.trim() === ''
    ) {
      continue;
    }
    const headSeq = getStr(sec, 'headclip');
    const dirFrames = dirIndexedFrameLists(sec, 'gfxwalkframelist');
    const walkSpeed = getInt(sec, 'logicwalkspeed');
    out.push(
      GfxWalkAtomic.parse({
        tribe,
        job,
        goodType,
        bodySeq,
        ...(headSeq !== undefined && headSeq.trim() !== '' ? { headSeq } : {}),
        ...(dirFrames !== undefined ? { dirFrames } : {}),
        ...(walkSpeed !== undefined && walkSpeed > 0 ? { walkSpeed } : {}),
        source: makeSource(src, 'gfxwalkatomic'),
      }),
    );
  }
  return out;
}
