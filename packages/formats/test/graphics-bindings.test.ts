import { describe, expect, it } from 'vitest';
import { jobBaseGraphicsToBindings } from '../src/graphics-bindings.js';

describe('jobBaseGraphicsToBindings', () => {
  it('flattens body slots (bodyPalette) and head slots (headPalette) into flat bindings', () => {
    const flat = jobBaseGraphicsToBindings([
      {
        tribeId: 2,
        jobId: 4,
        body: [{ index: 0, bmd: 'data/bobs/body.bmd', shadowBmd: 'data/bobs/body_s.bmd' }],
        head: [
          { index: 0, bmd: 'data/bobs/head0.bmd', shadowBmd: undefined },
          { index: 1, bmd: 'data/bobs/head1.bmd', shadowBmd: undefined },
        ],
        bodyPalette: 'b_pal',
        headPalette: 'h_pal',
        randomPalettes: ['rnd'],
      },
    ]);

    expect(flat).toEqual([
      {
        bmd: 'data/bobs/body.bmd',
        shadowBmd: 'data/bobs/body_s.bmd',
        paletteName: 'b_pal',
        tribeId: 2,
        jobId: 4,
      },
      { bmd: 'data/bobs/head0.bmd', shadowBmd: undefined, paletteName: 'h_pal', tribeId: 2, jobId: 4 },
      { bmd: 'data/bobs/head1.bmd', shadowBmd: undefined, paletteName: 'h_pal', tribeId: 2, jobId: 4 },
    ]);
  });

  it('emits a body-only random-palette hero through the runtime human palette floor', () => {
    const flat = jobBaseGraphicsToBindings([
      {
        tribeId: 3,
        jobId: 42,
        body: [{ index: 0, bmd: 'data/bobs/body73.bmd', shadowBmd: 'data/bobs/body73_s.bmd' }],
        head: [],
        bodyPalette: undefined,
        headPalette: undefined,
        randomPalettes: ['grizzu_small'],
      },
    ]);

    expect(flat).toEqual([
      {
        bmd: 'data/bobs/body73.bmd',
        shadowBmd: 'data/bobs/body73_s.bmd',
        paletteName: 'test_human_00',
        tribeId: 3,
        jobId: 42,
      },
    ]);
  });
});
