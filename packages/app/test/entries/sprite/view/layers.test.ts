import { describe, expect, it } from 'vitest';
import type { ClipFrame } from '../../../../src/entries/sprite/rules/clips.js';
import {
  appearsAt,
  type LayerSources,
  layersAt,
  layersOf,
  timeAt,
} from '../../../../src/entries/sprite/view/layers.js';
import { DOUBLE, layerOf, SHADOW, stillLayer } from '../support/clip.js';

const sources: LayerSources = {
  body: stillLayer([DOUBLE, DOUBLE]),
  head: null,
  shadow: stillLayer([SHADOW, SHADOW], 'shadow'),
  meaningOf: () => 'time',
};
const HOUSE: ClipFrame = {
  bob: 0,
  stages: [
    { bob: 1, shadowBob: 1, fromPct: 0, toPct: 40 },
    { bob: 0, fromPct: 60, toPct: 100 },
  ],
};
const ids = (progress: number | null) => layersAt(layersOf(sources, HOUSE), progress).map(({ id }) => id);

describe('the layers of a house', () => {
  it('shows the finished house, or the stages standing at a progress', () => {
    expect(ids(null)).toEqual(['shadow', 'body']);
    // The lower stage stands until the one over it has ended.
    expect(ids(30)).toEqual(['stage-0-shadow', 'stage-0']);
    expect(ids(80)).toEqual(['stage-0-shadow', 'stage-0', 'stage-1']);
  });

  it('counts a build time within its stage', () => {
    const stage = layersOf(sources, HOUSE).find(({ id }) => id === 'stage-1');
    if (stage === undefined) throw new Error('no second stage');
    expect([timeAt(stage, 60), timeAt(stage, 80), timeAt(stage, null)]).toEqual([0, 128, 255]);
    expect(appearsAt(stage, 128)).toBe(80);
  });
});

it('leaves out a layer whose clip has no file', () => {
  const body = layerOf({ stand: [DOUBLE], walk: [DOUBLE] });
  const shadow = layerOf({ stand: null, walk: [SHADOW] }, 'shadow');
  const idsAt = (bob: number) => layersOf({ ...sources, body, shadow }, { bob }).map(({ id }) => id);
  expect([idsAt(0), idsAt(1), idsAt(2)]).toEqual([['body'], ['shadow', 'body'], []]);
});
