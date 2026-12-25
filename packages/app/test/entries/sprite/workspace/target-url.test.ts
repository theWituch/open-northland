import { expect, it } from 'vitest';
import {
  parseTarget,
  type SpriteTarget,
  targetSearch,
} from '../../../../src/entries/sprite/workspace/target-url.js';

it('opens from its own search string', () => {
  const target: SpriteTarget = {
    library: 'Data/gui/a b&c.bmd',
    use: { key: 'landscape-tree 01' },
    head: null,
    clip: 2,
    dir: 1,
    bob: 40,
    palette: 'tree01',
  };
  expect(parseTarget(new URLSearchParams(targetSearch(target)))).toEqual(target);
  const byId: SpriteTarget = { ...target, use: { key: null }, bob: undefined, palette: null };
  expect(parseTarget(new URLSearchParams(targetSearch(byId)))).toEqual(byId);
});

it('names nothing without a library and drops numbers that are none', () => {
  expect(parseTarget(new URLSearchParams('sprite'))).toBeNull();
  expect(parseTarget(new URLSearchParams('sprite&lib=a.bmd&clip=-1&bob=x'))).toMatchObject({
    clip: 0,
    bob: undefined,
    use: 'usual',
  });
});
