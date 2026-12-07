import { describe, expect, it } from 'vitest';
import type { ContentIr, JobGraphicsRow } from '../../../../src/content/ir/rows.js';
import { editorTribes, tribeEditorLooks } from '../../../../src/entries/sprite/source/looks.js';

const BOBS = 'data/engine2d/bin/bobs/';
const row = (
  tribe: number,
  job: number,
  body: string,
  heads: string[],
  random: string[],
): JobGraphicsRow => ({
  tribe,
  job,
  body: `${BOBS}${body}.bmd`,
  heads: heads.map((h) => `${BOBS}${h}.bmd`),
  bodyPalette: 'test_human_00',
  headPalette: 'test_human_00',
  randomPalettes: random,
});

const ir = {
  tribes: [
    { typeId: 1, id: 'viking' },
    { typeId: 2, id: 'frank' },
    { typeId: 9, id: 'wolves' },
  ],
  jobs: [
    { typeId: 5, id: 'woman' },
    { typeId: 6, id: 'civilist' },
    { typeId: 27, id: 'scout' },
    { typeId: 30, id: 'druid' },
  ],
  jobGraphics: [
    row(2, 30, 'cr_hum_body_30', ['cr_hum_head_30'], ['vik_man_base']),
    row(2, 6, 'cr_hum_body_30', ['cr_hum_head_30'], ['vik_man_base']),
    row(2, 27, 'cr_hum_body_30', ['cr_hum_head_30'], ['vik_man_scout']),
    row(2, 5, 'cr_hum_body_10', ['cr_hum_head_15'], ['vik_woman_base']),
    row(1, 6, 'cr_hum_body_00', ['cr_hum_head_00'], ['vik_man_base']),
    row(9, 6, 'cr_ani_body_wolf', [], []),
  ],
} as unknown as ContentIr;

describe('tribe looks', () => {
  it('lists the tribes drawing a human body, with their names', () => {
    expect(editorTribes(ir)).toEqual([
      { id: 1, label: 'viking' },
      { id: 2, label: 'frank' },
    ]);
  });

  it('merges a tribe’s jobs that draw the same body, heads and palettes into one look keyed by the first', () => {
    const looks = tribeEditorLooks(ir, 2);
    expect(looks.map((l) => [l.job, l.jobs, l.bodyBmd])).toEqual([
      [5, [5], 'cr_hum_body_10'],
      [6, [6, 30], 'cr_hum_body_30'],
      [27, [27], 'cr_hum_body_30'],
    ]);
    expect(looks.map((l) => l.female)).toEqual([true, false, false]);
  });
});
