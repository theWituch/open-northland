import { describe, expect, it } from 'vitest';
import { bobSetName, figureLayerRef, isHumanBobSet } from '../src/index.js';

describe('bobSetName', () => {
  it('is the file name of a library and the path of a figure layer', () => {
    expect(bobSetName('data/engine2d/bin/bobs/cr_hum_body_00.bmd')).toBe('cr_hum_body_00');
    expect(bobSetName(figureLayerRef('people/north/cook', 'head_hat'))).toBe('people/north/cook/head_hat');
  });

  it('tells people from animals and vehicles', () => {
    expect(['cr_hum_body_00', 'people/north/cook/body.indexed'].every(isHumanBobSet)).toBe(true);
    expect(['cr_ani_body_00', 'ls_trees'].some(isHumanBobSet)).toBe(false);
  });
});
