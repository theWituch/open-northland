import { beforeAll, describe, expect, it } from 'vitest';
import { loadPackRules } from '../../../../src/entries/sprite/rules/pack-rules.js';
import { spriteUses } from '../../../../src/entries/sprite/rules/uses.js';
import {
  filterGroups,
  groupLibraries,
  type LibraryGroup,
} from '../../../../src/entries/sprite/workspace/library-groups.js';
import { DEMO_LIBRARY, demoPack } from '../support/demo-pack/index.js';

const names = (groups: readonly LibraryGroup[]) =>
  Object.fromEntries(groups.map(({ title, entries }) => [title, entries.map(({ name }) => name)]));

let groups: LibraryGroup[];
beforeAll(async () => {
  const files = new Map([...demoPack()].map(([path, bytes]) => [path.toLowerCase(), bytes]));
  const rules = await loadPackRules(async (path) => files.get(path.toLowerCase()) ?? null);
  groups = groupLibraries([...Object.values(DEMO_LIBRARY), 'extras/one/bobs/stray.bmd'], spriteUses(rules));
});

describe('groupLibraries', () => {
  it('lists each library once, under what it draws', () => {
    expect(names(groups)).toEqual({
      'people: bodies': ['cr_hum_body_demo.bmd'],
      'people: heads': ['cr_hum_head_short.bmd', 'cr_hum_head_bearded.bmd'],
      vehicles: ['cr_veh_demo.bmd'],
      buildings: ['ls_houses_demo.bmd'],
      landscape: ['ls_trees_demo.bmd'],
      effects: ['ls_smoke_demo.bmd'],
      interface: ['demo_buttons.bmd'],
      shadows: ['cr_hum_body_demo_s.bmd', 'ls_houses_demo_s.bmd'],
      'not named by a rule': ['stray.bmd'],
    });
  });

  it('tells files of one name apart by their folder', () => {
    const [group] = groupLibraries(
      ['Data/gui/lang/eng/bobs/logo.bmd', 'Data/gui/lang/pol/bobs/logo.bmd'],
      new Map(),
    );
    expect(group?.entries.map(({ folder }) => folder)).toEqual(['eng', 'pol']);
  });
});

it('filters by every word, over files and uses', () => {
  expect(names(filterGroups(groups, 'Demo tree'))).toEqual({ landscape: ['ls_trees_demo.bmd'] });
  expect(names(filterGroups(groups, 'soldier head bearded'))).toEqual({
    'people: heads': ['cr_hum_head_bearded.bmd'],
  });
  expect(filterGroups(groups, 'no such thing')).toEqual([]);
});
