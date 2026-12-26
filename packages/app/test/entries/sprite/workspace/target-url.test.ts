import { expect, it } from 'vitest';
import {
  parseTarget,
  type SpriteTarget,
  targetSearch,
} from '../../../../src/entries/sprite/workspace/target-url.js';

it('opens from its own search string', () => {
  const target: SpriteTarget = {
    figure: 'objects/a b&c',
    use: { key: 'landscape-tree 01' },
    head: null,
    clip: 2,
    dir: 1,
    at: { clip: 'yew 01/state_2', frame: 40 },
    palette: 'tree01',
  };
  expect(parseTarget(new URLSearchParams(targetSearch(target)))).toEqual(target);
  const ownClips: SpriteTarget = { ...target, use: { key: null }, at: undefined, palette: null };
  expect(parseTarget(new URLSearchParams(targetSearch(ownClips)))).toEqual(ownClips);
});

it('names nothing without a figure and drops numbers that are none', () => {
  expect(parseTarget(new URLSearchParams('sprite'))).toBeNull();
  expect(parseTarget(new URLSearchParams('sprite&figure=objects/a&clip=-1&frame=x'))).toMatchObject({
    clip: 0,
    at: undefined,
    use: 'usual',
  });
});
