import { describe, expect, it } from 'vitest';
import { bobSetName, figureLayerOf, figureLayerRef, isHumanBobSet } from '../src/index.js';

describe('bobSetName', () => {
  it('is the path of a figure layer', () => {
    expect(bobSetName(figureLayerRef('people/north/cook', 'head_hat'))).toBe('people/north/cook/head_hat');
    expect(figureLayerOf(figureLayerRef('people/north/cook', 'head_hat'))).toEqual({
      figure: 'people/north/cook',
      layer: 'head_hat',
    });
  });

  it('tells people from animals and vehicles', () => {
    expect(isHumanBobSet('people/north/cook/body.indexed')).toBe(true);
    expect(['animals/bear/body', 'vehicles/cart/body', 'objects/trees/body'].some(isHumanBobSet)).toBe(false);
  });
});
