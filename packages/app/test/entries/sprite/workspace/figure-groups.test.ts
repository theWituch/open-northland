import { beforeAll, describe, expect, it } from 'vitest';
import {
  type FigureGroup,
  filterGroups,
  groupFigures,
} from '../../../../src/entries/sprite/workspace/figure-groups.js';
import { readDemo } from '../support/demo-folder.js';

const names = (groups: readonly FigureGroup[]) =>
  Object.fromEntries(groups.map(({ title, entries }) => [title, entries.map(({ name }) => name)]));

let groups: FigureGroup[];
beforeAll(async () => {
  const { figures, uses } = await readDemo();
  groups = groupFigures(figures, uses);
});

describe('groupFigures', () => {
  it('lists each figure once under its folder, people first', () => {
    expect(names(groups)).toEqual({
      'people/demo': ['worker'],
      'buildings/demo': ['house'],
      effects: ['demo_smoke'],
      interface: ['demo_buttons'],
      objects: ['demo_trees'],
      vehicles: ['demo_cart'],
    });
    expect(groups[0]?.title).toBe('people/demo');
  });

  it('says what the rules draw a figure for, or nothing', () => {
    const labels = new Map(
      groups.flatMap(({ entries }) => entries.map((entry) => [entry.name, entry.labels])),
    );
    expect(labels.get('demo_trees')).toEqual(['demo tree']);
    expect(labels.get('demo_buttons')).toEqual([]);
  });
});

it('filters by every word, over folders and uses', () => {
  expect(names(filterGroups(groups, 'Demo tree'))).toEqual({ objects: ['demo_trees'] });
  expect(names(filterGroups(groups, 'soldier people'))).toEqual({ 'people/demo': ['worker'] });
  expect(filterGroups(groups, 'no such thing')).toEqual([]);
});
