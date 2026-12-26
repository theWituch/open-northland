import { describe, expect, it } from 'vitest';
import type { CifLine } from '../../src/cif.js';
import {
  cifLinesToSections,
  extractGfxAnimAtomics,
  extractGfxInHousePrograms,
  extractGfxWalkAtomics,
  extractGraphicsBindings,
  extractJobBaseGraphics,
  extractJobChangeGraphics,
  extractLandscapeGraphics,
  extractPaletteIndex,
  extractVehicleGraphicsBindings,
  parseIniSections,
} from '../../src/ini.js';

const PALETTES_INI = `<CULTURES_CIF_BEGIN><03FD><00000351> Don't modify this line!
[GfxPalette256]
editname "tree01"
gfxfile "data\\Engine2D\\Bin\\palettes\\landscapes\\tree01.pcx"
gfxpreshade 1
[GfxPalette256]
editname "bear01"
editname "deer01"
gfxfile "data\\engine2d\\bin\\palettes\\creatures\\bear01.pcx"
gfxpreshade 1
[GfxPalette256]
editname "nopcx_skipme"
gfxpreshade 1
<CULTURES_CIF_END> Don't modify this line!`;

describe('extractPaletteIndex', () => {
  it('flattens aliases to one normalized .pcx path each and skips records without a gfxfile', () => {
    const aliases = extractPaletteIndex(parseIniSections(PALETTES_INI));
    // Two records contribute (1 + 2 aliases); the gfxfile-less record is dropped.
    expect(aliases).toEqual([
      { name: 'tree01', gfxFile: 'data/engine2d/bin/palettes/landscapes/tree01.pcx' },
      { name: 'bear01', gfxFile: 'data/engine2d/bin/palettes/creatures/bear01.pcx' },
      { name: 'deer01', gfxFile: 'data/engine2d/bin/palettes/creatures/bear01.pcx' },
    ]);
  });
});

// Mirrors the real Data/engine2d/inis/animals/jobgraphics.ini grammar: [jobgraphics] records with a
// figure, a gfxpalettebody editname, and logictribe/logicjob cross-reference ids. The last two records
// exercise the skip paths (no figure / no palette).
const JOBGRAPHICS_INI = `<CULTURES_CIF_BEGIN><03FD><000000F1> Don't modify this line!
[jobgraphics]
logictribe 21
logicjob 48
figure "animals/bear"
gfxpalettebody "BEAR01"
[jobgraphics]
figure "animals/deer"
gfxpalettebody "deer01"
[jobgraphics]
logictribe 9
gfxpalettebody "orphan_no_figure"
[jobgraphics]
figure "animals/fox"
`;

describe('extractGraphicsBindings', () => {
  it('binds the figure of each [jobgraphics] record to its palette editname, lower-casing the name', () => {
    const bindings = extractGraphicsBindings(parseIniSections(JOBGRAPHICS_INI));
    // Records 3 (no figure) and 4 (no palette) are dropped; the first two bind. The first record's
    // `BEAR01` is lower-cased to `bear01` - the join key is case-insensitive (real data mixes case).
    expect(bindings).toEqual([
      {
        bmd: 'sprites/animals/bear/body.bmd',
        shadowBmd: 'sprites/animals/bear/shadow.bmd',
        paletteName: 'bear01',
        tribeId: 21,
        jobId: 48,
      },
      {
        bmd: 'sprites/animals/deer/body.bmd',
        shadowBmd: 'sprites/animals/deer/shadow.bmd',
        paletteName: 'deer01',
        tribeId: undefined,
        jobId: undefined,
      },
    ]);
  });
});

describe('extractLandscapeGraphics', () => {
  // Mirrors the real Data/engine2d/inis/landscapes/landscapes.cif [GfxLandscape] grammar as
  // cifLinesToSections yields it: a level-1 CamelCase section header, level-2 CamelCase props. Two tree
  // species share the ls_trees body bob but bind different palettes (Tree_Yew01 vs tree01 - case mixed
  // like the real data); a third decor record is texture-only (no GfxBobLibs) and must be skipped.
  const lines: CifLine[] = [
    { level: 1, text: 'GfxLandscape' },
    { level: 2, text: 'EditName "yew 01"' },
    {
      level: 2,
      text: 'GfxBobLibs "data\\engine2d\\bin\\bobs\\ls_trees.bmd" "data\\engine2d\\bin\\bobs\\ls_trees_s.bmd"',
    },
    { level: 2, text: 'GfxPalette "Tree_Yew01"' },
    { level: 2, text: 'GfxFrames 3 60 60 60 61' },
    { level: 1, text: 'GfxLandscape' },
    { level: 2, text: 'EditName "fir 01"' },
    { level: 2, text: 'GfxBobLibs "data\\engine2d\\bin\\bobs\\ls_trees.bmd"' },
    { level: 2, text: 'GfxPalette "tree01"' },
    { level: 1, text: 'GfxLandscape' }, // texture-only marker: no GfxBobLibs -> dropped
    { level: 2, text: 'EditName "border"' },
    { level: 2, text: 'GfxPalette "tree01"' },
  ];

  it('binds each [GfxLandscape] body bob to its palette, normalizing path + lower-casing the name, carrying EditName', () => {
    expect(extractLandscapeGraphics(cifLinesToSections(lines))).toEqual([
      {
        bmd: 'data/engine2d/bin/bobs/ls_trees.bmd',
        shadowBmd: 'data/engine2d/bin/bobs/ls_trees_s.bmd',
        paletteName: 'tree_yew01',
        tribeId: undefined,
        jobId: undefined,
        editName: 'yew 01',
      },
      {
        bmd: 'data/engine2d/bin/bobs/ls_trees.bmd',
        shadowBmd: undefined,
        paletteName: 'tree01',
        tribeId: undefined,
        jobId: undefined,
        editName: 'fir 01',
      },
    ]);
  });
});

describe('extractGfxAnimAtomics', () => {
  // Mirrors the real mapmoveableanimations/animations.ini [gfxanimatomic] grammar: a (tribe, job, action)
  // → body clip with EITHER per-direction frame lists (`gfxanimframelistdir <dir> <idx…>`, placed at
  // its dir slot) OR one non-directional `gfxanimframelist` list. A record's frame indices are LOCAL to
  // the clip and author holds inline (frame 79 repeated). A record missing its tribe/job/action or
  // carrying no frame list is dropped.
  const src = { file: 'animations.ini', layer: 'mod' as const };
  const sections = parseIniSections(
    [
      '[gfxanimatomic]',
      'logictribe 1',
      'logicjob 33',
      'logicatomicaction 81',
      'clip "soldier/spear/attack"',
      // Out of dir order + a hold (79 repeated) - placed at the correct dir slot regardless of file order.
      'gfxanimframelistdir 1 97 97 98',
      'gfxanimframelistdir 0 79 79 80',
      '[gfxanimatomic]',
      'logictribe 1',
      'logicjob 4',
      'logicatomicaction 8',
      'gfxanimmode 1',
      'clip "boy/sleep"',
      'gfxanimframelist 0 1 2 3 2 1', // non-directional -> one facing-locked list
      '[gfxanimatomic]', // no tribe/job/action -> dropped
      'clip "orphan"',
      'gfxanimframelist 0 1',
      '[gfxanimatomic]', // has ids but no frame list -> dropped
      'logictribe 1',
      'logicjob 9',
      'logicatomicaction 81',
      'clip "human_man_no_frames"',
    ].join('\n'),
  );

  it('places each gfxanimframelistdir at its dir slot and keeps the local indices (holds included)', () => {
    expect(extractGfxAnimAtomics(sections, src)).toEqual([
      {
        tribe: 1,
        job: 33,
        action: 81,
        bodySeq: 'soldier/spear/attack',
        dirFrames: [
          [79, 79, 80], // dir 0 (the hold survives)
          [97, 97, 98], // dir 1
        ],
        source: { file: 'animations.ini', block: 'gfxanimatomic', layer: 'mod' },
      },
      {
        tribe: 1,
        job: 4,
        action: 8,
        bodySeq: 'boy/sleep',
        dirFrames: [[0, 1, 2, 3, 2, 1]], // one facing-locked list
        mode: 1,
        source: { file: 'animations.ini', block: 'gfxanimatomic', layer: 'mod' },
      },
    ]);
  });

  it('keeps the in-house sub-clip id and leaves the mode-2 programs to their own extractor', () => {
    const records = extractGfxAnimAtomics(
      parseIniSections(
        [
          '[gfxanimatomic]', // a sub-clip: same (job, action) as the program below, told apart by subid
          'logictribe 1',
          'logicjob 20',
          'logicinhouseatomicsubid 2',
          'logicatomicaction 47',
          'gfxanimmode 0',
          'clip "man/baker/shovel"',
          'gfxanimframelist 0 1 2',
          '[gfxanimatomic]', // the mode-2 program - body-less, so this extractor must not emit it
          'logictribe 1',
          'logicjob 20',
          'logicatomicaction 47',
          'gfxanimmode 2',
          'gfxinhouseanim 47 2 5 30 60',
        ].join('\n'),
      ),
      src,
    );
    expect(records).toEqual([
      {
        tribe: 1,
        job: 20,
        action: 47,
        bodySeq: 'man/baker/shovel',
        dirFrames: [[0, 1, 2]],
        mode: 0,
        subId: 2,
        source: { file: 'animations.ini', block: 'gfxanimatomic', layer: 'mod' },
      },
    ]);
  });

  it('keeps a sequence-less record, whose list holds bob ids of the whole body set', () => {
    const records = extractGfxAnimAtomics(
      parseIniSections(
        [
          '[gfxanimatomic]', // the butterflies' shape: no clip
          'logictribe 35',
          'logicjob 49',
          'logicatomicaction 3',
          'gfxanimmode 1',
          'gfxanimframelist 0 1 2',
        ].join('\n'),
      ),
      src,
    );
    expect(records).toEqual([
      {
        tribe: 35,
        job: 49,
        action: 3,
        dirFrames: [[0, 1, 2]],
        mode: 1,
        source: { file: 'animations.ini', block: 'gfxanimatomic', layer: 'mod' },
      },
    ]);
  });
});

describe('extractGfxWalkAtomics', () => {
  // Mirrors the real [gfxwalkatomic] grammar: (tribe, job, good) → body bobseq, with per-direction
  // `gfxwalkframelist <dir> <idx…>` lines and an optional `logicwalkspeed`. Walk lists are contiguous
  // runs but not always full blocks (the baby crawl plays 12 of each 13-frame block).
  const src = { file: 'animations.ini', layer: 'mod' as const };
  const sections = parseIniSections(
    [
      '[gfxwalkatomic]',
      'logictribe 1',
      'logicjob 1',
      'logicgoodtype 0',
      'clip "baby/crouch"',
      // Out of dir order - placed at the correct dir slot regardless of file order.
      'gfxwalkframelist 1 13 14 15 16',
      'gfxwalkframelist 0 52 53 54 55',
      'logicwalkspeed 8',
      '[gfxwalkatomic]', // no frame lists and no speed -> the bare binding still extracts
      'logictribe 8',
      'logicjob 49',
      'logicgoodtype 0',
      'clip "animal_bear_walk"',
      '[gfxwalkatomic]', // no good type -> dropped
      'logictribe 1',
      'logicjob 6',
      'clip "orphan"',
    ].join('\n'),
  );

  it('places each gfxwalkframelist at its dir slot and keeps the optional walk speed', () => {
    expect(extractGfxWalkAtomics(sections, src)).toEqual([
      {
        tribe: 1,
        job: 1,
        goodType: 0,
        bodySeq: 'baby/crouch',
        dirFrames: [
          [52, 53, 54, 55], // dir 0
          [13, 14, 15, 16], // dir 1
        ],
        walkSpeed: 8,
        source: { file: 'animations.ini', block: 'gfxwalkatomic', layer: 'mod' },
      },
      {
        tribe: 8,
        job: 49,
        goodType: 0,
        bodySeq: 'animal_bear_walk',
        source: { file: 'animations.ini', block: 'gfxwalkatomic', layer: 'mod' },
      },
    ]);
  });
});

describe('extractVehicleGraphicsBindings', () => {
  it('reads the (tribe, vehicle) body bindings and skips a record short of a key', () => {
    const sections = parseIniSections(
      [
        '[jobgraphics]',
        'logictribe 1',
        'logicvehicle 3',
        'figure "vehicles/longship_small"',
        'gfxpalettebody "human_Ship01"',
        '[jobgraphics]', // an animal record: no logicvehicle
        'logictribe 8',
        'logicjob 49',
        'figure "animals/bear"',
        'gfxpalettebody "bear01"',
        '[jobgraphics]', // no palette
        'logictribe 2',
        'logicvehicle 5',
        'figure "vehicles/cart"',
      ].join('\n'),
    );
    expect(extractVehicleGraphicsBindings(sections)).toEqual([
      {
        tribeId: 1,
        vehicleType: 3,
        bmd: 'sprites/vehicles/longship_small/body.bmd',
        shadowBmd: 'sprites/vehicles/longship_small/shadow.bmd',
        paletteName: 'human_ship01',
      },
    ]);
  });
});

describe('extractGfxInHousePrograms', () => {
  // Mirrors the real `gfxanimmode 2` grammar (the viking baker's action 47, trimmed): four line kinds
  // with percent windows, whose file order decides whether an overlay draws behind or in front of the
  // worker. A walk carries a good type; a clip names a `(action, subid)` record on the same job.
  const src = { file: 'animations.ini', layer: 'mod' as const };
  const sections = parseIniSections(
    [
      '[gfxanimatomic]',
      'logictribe 1',
      'logicjob 20',
      'logicatomicaction 47',
      'gfxanimmode 2',
      'gfxinhouseoverlaylandscape "fx fire small" -61 -2 12 28',
      'gfxinhousewalk 3 11 75 29 0 0',
      'gfxinhouseanim 47 1 5 9 25',
      'gfxinhouseoverlaybob 4 0 0 25 30',
      'gfxinhousewalk 5 19 75 29 95 100',
      'gfxinhousewalk 5 19 75',
      '[gfxanimatomic]', // mode 0 -> the plain clip extractor's, never a program
      'logictribe 1',
      'logicjob 20',
      'logicatomicaction 47',
      'gfxanimmode 0',
      'clip "man/baker/knead"',
      'gfxanimframelist 0 1 2',
      '[gfxanimatomic]', // mode 2 but scripts nothing -> dropped
      'logictribe 1',
      'logicjob 19',
      'logicatomicaction 46',
      'gfxanimmode 2',
    ].join('\n'),
  );

  it('reads the four line kinds in file order and drops a malformed line', () => {
    expect(extractGfxInHousePrograms(sections, src)).toEqual([
      {
        tribe: 1,
        job: 20,
        action: 47,
        entries: [
          { kind: 'landscape', name: 'fx fire small', x: -61, y: -2, from: 12, to: 28 },
          { kind: 'walk', dir: 3, goodType: 11, x: 75, y: 29, from: 0, to: 0 },
          { kind: 'clip', action: 47, subId: 1, dir: 5, from: 9, to: 25 },
          { kind: 'houseBob', layer: 4, x: 0, y: 0, from: 25, to: 30 },
          { kind: 'walk', dir: 5, goodType: 19, x: 75, y: 29, from: 95, to: 100 },
        ],
        source: { file: 'animations.ini', block: 'gfxanimatomic', layer: 'mod' },
      },
    ]);
  });

  it('drops a line whose values are out of range rather than failing the whole run', () => {
    const outOfRange = parseIniSections(
      [
        '[gfxanimatomic]',
        'logictribe 1',
        'logicjob 13',
        'logicatomicaction 69',
        'gfxanimmode 2',
        'gfxinhousewalk 8 40 -43 4 0 20', // dir past the 8-direction ring
        'gfxinhouseanim 69 1 4 20 101', // window past 100%
        'gfxinhousewalk 4 40 -43 4 20 60',
      ].join('\n'),
    );
    const [program] = extractGfxInHousePrograms(outOfRange, src);
    expect(program?.entries).toEqual([
      { kind: 'walk', dir: 4, goodType: 40, x: -43, y: 4, from: 20, to: 60 },
    ]);
  });
});

// Mirrors the real DataCnmd/types/humanstype/jobgraphics.ini [jobbasegraphics] grammar: a figure, its
// heads, and three optional palette names. Record 1 has them all; record 2 is body-only (no heads, only a
// random palette, like the real grizzu bears); record 3 has no figure and is skipped.
const JOBBASEGRAPHICS_INI = `<CULTURES_CIF_BEGIN><03FD><000000F1> Don't modify this line!
[jobbasegraphics]
logictribe 1
logicjob 6
figure "people/north/cook"
heads "hat" "bald"
gfxpalettebasebody "Test_Human_00"
gfxpalettebasehead "test_human_00"
gfxpaletterandom "Vik_Man_Base"
[jobbasegraphics]
logictribe 3
logicjob 32
figure "people/north/bear"
gfxpaletterandom "grizzu"
[jobbasegraphics]
logictribe 9
gfxpalettebasebody "orphan_no_figure"
`;

describe('extractJobBaseGraphics', () => {
  it('reads the figure, its heads and the three split palettes, lower-casing palette names', () => {
    const bindings = extractJobBaseGraphics(parseIniSections(JOBBASEGRAPHICS_INI));
    // Record 3 (no figure) is skipped; records 1 and 2 bind.
    expect(bindings).toEqual([
      {
        tribeId: 1,
        jobId: 6,
        body: {
          bmd: 'sprites/people/north/cook/body.bmd',
          shadowBmd: 'sprites/people/north/cook/shadow.bmd',
        },
        heads: ['sprites/people/north/cook/head_hat.bmd', 'sprites/people/north/cook/head_bald.bmd'],
        // `Test_Human_00` lower-cases to join case-insensitively onto the palette index.
        bodyPalette: 'test_human_00',
        headPalette: 'test_human_00',
        randomPalettes: ['vik_man_base'],
      },
      {
        tribeId: 3,
        jobId: 32,
        body: {
          bmd: 'sprites/people/north/bear/body.bmd',
          shadowBmd: 'sprites/people/north/bear/shadow.bmd',
        },
        // Body-only: no heads, only a random-tint palette (like the real grizzu bears).
        heads: [],
        bodyPalette: undefined,
        headPalette: undefined,
        randomPalettes: ['grizzu'],
      },
    ]);
  });
});

describe('figures and clips named by folder', () => {
  it('reads the layers of a figure and its heads in record order', () => {
    const [binding] = extractJobBaseGraphics(
      parseIniSections(`[jobbasegraphics]
logictribe 2
logicjob 6
figure "people/north/cook"
heads "hat" "bald" "hat"
`),
    );
    expect(binding?.body).toEqual({
      bmd: 'sprites/people/north/cook/body.bmd',
      shadowBmd: 'sprites/people/north/cook/shadow.bmd',
    });
    expect(binding?.heads).toEqual([
      'sprites/people/north/cook/head_hat.bmd',
      'sprites/people/north/cook/head_bald.bmd',
      'sprites/people/north/cook/head_hat.bmd',
    ]);
  });

  it('reads `clip` and `headclip` as the body and head clip of a record', () => {
    const [walk] = extractGfxWalkAtomics(
      parseIniSections(`[gfxwalkatomic]
logictribe 2
logicjob 6
logicgoodtype 3
clip "cook/common/walk_pot"
headclip "cook/common/walk"
`),
      { file: 'animations.ini', layer: 'mod' },
    );
    expect(walk).toMatchObject({ bodySeq: 'cook/common/walk_pot', headSeq: 'cook/common/walk' });
  });
});

// Mirrors the real [jobbasegraphics]/[jobchangegraphics] coexistence in one file: a base-appearance
// record (job 6) and an equipment-skin record (job 27, swapping in other heads over the
// shared body) using the *same* grammar, differing only in section name.
const JOBCHANGEGRAPHICS_INI = `<CULTURES_CIF_BEGIN><03FD><000000F1> Don't modify this line!
[jobbasegraphics]
logictribe 1
logicjob 6
figure "people/north/cook"
heads "hat"
gfxpaletterandom "Vik_Man_Base"
[jobchangegraphics]
logictribe 1
logicjob 27
figure "people/north/cook"
heads "helmet" "hood"
gfxpalettebasehead "Test_Human_00"
gfxpaletterandom "Vik_Man_ChangeJob"
`;

describe('extractJobChangeGraphics', () => {
  it('parses [jobchangegraphics] equipment-skin records with the same grammar as the base layer', () => {
    const bindings = extractJobChangeGraphics(parseIniSections(JOBCHANGEGRAPHICS_INI));
    // Only the [jobchangegraphics] record is picked up; the [jobbasegraphics] one is ignored here.
    expect(bindings).toEqual([
      {
        tribeId: 1,
        jobId: 27,
        body: {
          bmd: 'sprites/people/north/cook/body.bmd',
          shadowBmd: 'sprites/people/north/cook/shadow.bmd',
        },
        heads: ['sprites/people/north/cook/head_helmet.bmd', 'sprites/people/north/cook/head_hood.bmd'],
        bodyPalette: undefined,
        headPalette: 'test_human_00',
        randomPalettes: ['vik_man_changejob'],
      },
    ]);
  });

  it('keeps a record that names palettes alone', () => {
    const sections = parseIniSections(
      '[jobchangegraphics]\nlogictribe 1\nlogicjob 6\ngfxpaletterandom "Vik"\n',
    );
    expect(extractJobChangeGraphics(sections)).toMatchObject([
      { jobId: 6, body: undefined, randomPalettes: ['vik'] },
    ]);
  });
});
