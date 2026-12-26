import { describe, expect, it } from 'vitest';
import { loadedFamilyEffects, resolveFamilyEffects } from '../../src/object-gfx/family-effects.js';

describe('family particle binding', () => {
  it('joins authored names, palettes, frame lists and loop flags without relying on record positions', () => {
    const refs = resolveFamilyEffects({
      particles: [
        {
          index: 4,
          name: 'stork',
          bmd: 'sprites/objects/flight/body.bmd',
          paletteName: 'bird',
          frames: [{ valency: 0, bobIds: [8, 3, 9] }],
          loop: false,
          valencyIsDirection: false,
        },
        {
          index: 19,
          name: 'lovehearts',
          bmd: 'sprites/objects/plume/body.bmd',
          paletteName: 'red',
          frames: [{ valency: 0, bobIds: [5, 2] }],
          loop: true,
          valencyIsDirection: false,
        },
      ],
    });
    expect(refs.stork).toEqual({
      layer: 'objects/flight/body.bird',
      valencies: [[8, 3, 9]],
      loop: false,
      directional: false,
    });
    expect(refs.hearts).toEqual({
      layer: 'objects/plume/body.red',
      valencies: [[5, 2]],
      loop: true,
      directional: false,
    });
    expect(loadedFamilyEffects(refs, new Set(['objects/plume/body.red']))).toEqual({
      hearts: refs.hearts,
      stork: undefined,
    });
    expect(resolveFamilyEffects(null)).toEqual({ hearts: undefined, stork: undefined });
  });
});
