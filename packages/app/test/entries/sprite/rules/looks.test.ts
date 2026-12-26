import type { ContentIr, JobGraphicsRow } from '@open-northland/content/ir/rows';
import { describe, expect, it } from 'vitest';
import { editorTribes, tribeEditorLooks } from '../../../../src/entries/sprite/rules/looks.js';

const row = (
  tribe: number,
  job: number,
  figure: string,
  heads: string[],
  random: string[],
): JobGraphicsRow => ({
  tribe,
  job,
  body: `sprites/${figure}/body.bmd`,
  heads: heads.map((head) => `sprites/${figure}/${head}.bmd`),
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
    row(2, 30, 'people/frank/man', ['head_bald'], ['vik_man_base']),
    row(2, 6, 'people/frank/man', ['head_bald'], ['vik_man_base']),
    row(2, 27, 'people/frank/man', ['head_bald'], ['vik_man_scout']),
    row(2, 5, 'people/frank/woman', ['head_plait'], ['vik_woman_base']),
    row(1, 6, 'people/viking/man', ['head_bald'], ['vik_man_base']),
    row(9, 6, 'animals/wolf', [], []),
  ],
} as unknown as ContentIr;

describe('tribe looks', () => {
  it('lists the tribes drawing a human body, with their names', () => {
    expect(editorTribes(ir)).toEqual([
      { id: 1, label: 'viking' },
      { id: 2, label: 'frank' },
    ]);
  });

  it('merges a tribe’s jobs that draw the same figure, heads and palettes into one look keyed by the first', () => {
    const looks = tribeEditorLooks(ir, 2);
    expect(looks.map((l) => [l.job, l.jobs, l.figure])).toEqual([
      [5, [5], 'people/frank/woman'],
      [6, [6, 30], 'people/frank/man'],
      [27, [27], 'people/frank/man'],
    ]);
    expect(looks.map((l) => l.female)).toEqual([true, false, false]);
  });
});
