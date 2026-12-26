import { describe, expect, it } from 'vitest';
import { jobBaseGraphicsToBindings } from '../src/graphics-bindings.js';

describe('jobBaseGraphicsToBindings', () => {
  it('flattens body slots (bodyPalette) and head slots (headPalette) into flat bindings', () => {
    const flat = jobBaseGraphicsToBindings([
      {
        tribeId: 2,
        jobId: 4,
        body: {
          bmd: 'sprites/people/north/cook/body.bmd',
          shadowBmd: 'sprites/people/north/cook/shadow.bmd',
        },
        heads: ['sprites/people/north/cook/head_hat.bmd', 'sprites/people/north/cook/head_bald.bmd'],
        bodyPalette: 'b_pal',
        headPalette: 'h_pal',
        randomPalettes: ['rnd'],
      },
    ]);

    expect(flat).toEqual([
      {
        bmd: 'sprites/people/north/cook/body.bmd',
        shadowBmd: 'sprites/people/north/cook/shadow.bmd',
        paletteName: 'b_pal',
        tribeId: 2,
        jobId: 4,
      },
      {
        bmd: 'sprites/people/north/cook/head_hat.bmd',
        shadowBmd: undefined,
        paletteName: 'h_pal',
        tribeId: 2,
        jobId: 4,
      },
      {
        bmd: 'sprites/people/north/cook/head_bald.bmd',
        shadowBmd: undefined,
        paletteName: 'h_pal',
        tribeId: 2,
        jobId: 4,
      },
    ]);
  });

  it('emits a body-only random-palette hero through the runtime human palette floor', () => {
    const flat = jobBaseGraphicsToBindings([
      {
        tribeId: 3,
        jobId: 42,
        body: {
          bmd: 'sprites/people/north/bear/body.bmd',
          shadowBmd: 'sprites/people/north/bear/shadow.bmd',
        },
        heads: [],
        bodyPalette: undefined,
        headPalette: undefined,
        randomPalettes: ['grizzu_small'],
      },
    ]);

    expect(flat).toEqual([
      {
        bmd: 'sprites/people/north/bear/body.bmd',
        shadowBmd: 'sprites/people/north/bear/shadow.bmd',
        paletteName: 'test_human_00',
        tribeId: 3,
        jobId: 42,
      },
    ]);
  });
});
