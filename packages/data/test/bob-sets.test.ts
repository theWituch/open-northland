import { describe, expect, it } from 'vitest';
import { bobSetName, figureLayerRef, isHumanBobSet } from '../src/index.js';

describe('bobSetName', () => {
  it('is the file name of a library and the path of a figure layer', () => {
    expect(bobSetName('data/engine2d/bin/bobs/ls_trees.bmd')).toBe('ls_trees');
    expect(bobSetName(figureLayerRef('people/north/cook', 'head_hat'))).toBe('people/north/cook/head_hat');
  });

  it('tells people from animals and vehicles', () => {
    expect(isHumanBobSet('people/north/cook/body.indexed')).toBe(true);
    expect(['animals/bear/body', 'vehicles/cart/body', 'ls_trees'].some(isHumanBobSet)).toBe(false);
  });
});
