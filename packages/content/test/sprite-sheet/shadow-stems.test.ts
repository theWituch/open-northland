import { describe, expect, it } from 'vitest';
import { JOB_CIVILIST, JOB_WOMAN } from '../../src/catalog/jobs.js';
import { shadowStemsByAtlasStem } from '../../src/ir/joins.js';
import type { ContentIr } from '../../src/ir/rows.js';
import { resolveLooks } from '../../src/sprite-sheet/character-looks.js';

/**
 * How a loaded layer finds its cast-shadow twin: object and building atlases join by served stem, while
 * a character look carries its own twin stem, since its body loads under a palette no record names.
 * Pins that a shadow-less row can never block another row's twin, and that the look's twin survives the
 * recolourable-atlas override.
 */

describe('shadowStemsByAtlasStem - the body-stem → shadow-stem join', () => {
  it('joins landscape and building rows onto served stems, first defined stem wins', () => {
    const ir: ContentIr = {
      landscapeGfx: [
        // A shadow-less row for the SAME atlas first - it must not block the twin below.
        { index: 0, logicType: 4, bmd: `sprites/objects/trees/body.bmd`, paletteName: 'tree_yew01' },
        {
          index: 1,
          logicType: 4,
          bmd: `sprites/objects/trees/body.bmd`,
          paletteName: 'tree_yew01',
          shadowBmd: `sprites/objects/trees/shadow.bmd`,
        },
      ],
      buildingBobs: [
        {
          tribeId: 1,
          typeId: 13,
          level: 0,
          bobId: 70,
          bmd: `sprites/buildings/viking/home/body.bmd`,
          paletteName: 'house01',
          shadowBmd: `sprites/buildings/viking/home/shadow.bmd`,
        },
      ],
    };
    const stems = shadowStemsByAtlasStem(ir);
    expect(stems.get('objects/trees/body.tree_yew01')).toBe('objects/trees/shadow.shadow');
    expect(stems.get('buildings/viking/home/body.house01')).toBe('buildings/viking/home/shadow.shadow');
    expect(stems.size).toBe(2);
  });
});

describe('resolveLooks - a character look carries its own shadow set', () => {
  const ir: ContentIr = {
    jobGraphics: [
      {
        tribe: 1,
        job: JOB_CIVILIST,
        body: `sprites/people/viking/man/body.bmd`,
        shadowBody: `sprites/people/viking/man/shadow.bmd`,
        heads: [`sprites/people/viking/man/head_ponytail_beard.bmd`],
        bodyPalette: 'test_human_00',
        headPalette: 'test_human_00',
        randomPalettes: [],
      },
      // The record the woman look ends on names no shadow set, so she keeps drawing shadow-less.
      {
        tribe: 1,
        job: JOB_WOMAN,
        body: `sprites/people/shared/woman/body.bmd`,
        heads: [],
        randomPalettes: [],
      },
    ],
  };

  it('keeps the palette-less twin while the body loads as the recolourable indexed atlas', () => {
    const indexed = resolveLooks(ir, [1], 'indexed').get(1)?.get('civilian')?.[0];
    expect(indexed?.bodyStem).toBe('people/viking/man/body.indexed');
    expect(indexed?.shadowStem).toBe('people/viking/man/shadow.shadow');
    // The baked-skin fallback path resolves the same twin.
    const baked = resolveLooks(ir, [1], undefined).get(1)?.get('civilian')?.[0];
    expect(baked?.bodyStem).toBe('people/viking/man/body.test_human_00');
    expect(baked?.shadowStem).toBe('people/viking/man/shadow.shadow');
  });
});
