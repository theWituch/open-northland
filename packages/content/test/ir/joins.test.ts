import { figureLayerRef } from '@open-northland/data';
import { describe, expect, it } from 'vitest';
import {
  figureClips,
  gfxAtomicProgramsByAction,
  gfxWaitProgramsBySeq,
  inHouseProgramLookup,
  tribeJobSeqs,
} from '../../src/ir/joins.js';
import type { ContentIr } from '../../src/ir/rows.js';

/** The `[gfxanimatomic]` / `[gfxwalkatomic]` program joins: tribe filtering, first-record-wins, and the
 *  `gfxanimmode 1` base-wait preference. */

const VIKING = 1;
const WAIT_ACTION = 2;
const BASE_WAIT_ACTION = 7;

describe('gfxAtomicProgramsByAction', () => {
  it("carries the length of the clip the tribe binds the record's job and action to, its base jobs' where the job binds none", () => {
    const ir: ContentIr = {
      jobs: [
        { typeId: 6, allowedAtomics: [10, 12] },
        { typeId: 31, baseJob: 6 },
        { typeId: 40, baseJob: 31 },
      ],
      gfxAtomics: [
        { tribe: VIKING, job: 6, action: 10, bodySeq: 'eat', dirFrames: [[0, 1]], mode: 0 },
        { tribe: VIKING, job: 31, action: 10, bodySeq: 'soldier_eat', dirFrames: [[0, 1]], mode: 0 },
        { tribe: VIKING, job: 40, action: 10, bodySeq: 'bow_eat', dirFrames: [[0, 1]], mode: 0 },
        { tribe: VIKING, job: 6, action: 12, bodySeq: 'pray', dirFrames: [[2, 2, 3]], mode: 0 },
        { tribe: VIKING, job: 40, action: 12, bodySeq: 'bow_pray', dirFrames: [[2, 3]], mode: 0 },
        { tribe: 2, job: 6, action: 10, bodySeq: 'eat', dirFrames: [[7]], mode: 0 },
      ],
      tribes: [
        {
          typeId: VIKING,
          atomicBindings: [
            { jobType: 6, atomicId: 10, animation: 'civilist_eat' },
            { jobType: 31, atomicId: 10, animation: 'soldier_eat' },
            { jobType: 6, atomicId: 12, animation: 'civilist_pray' },
            { jobType: 40, atomicId: 12, animation: 'bow_pray_unauthored' },
          ],
        },
        { typeId: 2, atomicBindings: [{ jobType: 6, atomicId: 10, animation: 'frank_eat' }] },
      ],
      atomicAnimations: [
        { name: 'civilist_eat', length: 50 },
        { name: 'soldier_eat', length: 40 },
        { name: 'frank_eat', length: 60 },
      ],
    };
    const byAction = gfxAtomicProgramsByAction(ir, VIKING);
    expect(byAction.get(10)?.get('eat')?.ticks).toBe(50);
    expect(byAction.get(10)?.get('soldier_eat')?.ticks).toBe(40);
    expect(byAction.get(10)?.get('bow_eat')?.ticks).toBe(40); // job 40 binds none: its base soldier's clip
    expect(byAction.get(12)?.get('pray')).toEqual({ dirFrames: [[2, 2, 3]], mode: 0 }); // no clip length
    // A bound clip the IR carries no length for runs at the simulation's own default: no civilian fallback.
    expect(byAction.get(12)?.get('bow_pray')).toEqual({ dirFrames: [[2, 3]], mode: 0 });
    expect(gfxAtomicProgramsByAction(ir, 2).get(10)?.get('eat')?.ticks).toBe(60);
    // A tribe's own record for a job carries the clip ticks of the look's first job, an inherited record too.
    const own = tribeJobSeqs(ir, VIKING, [31]);
    expect(own.atomics.get(10)?.map((clip) => [clip.seq, clip.program.ticks])).toEqual([
      ['soldier_eat', 40],
      ['eat', 40],
    ]);
    const bow = tribeJobSeqs(ir, VIKING, [40]);
    expect(bow.atomics.get(10)?.map((clip) => [clip.seq, clip.program.ticks])).toEqual([
      ['bow_eat', 40],
      ['soldier_eat', 40],
      ['eat', 40],
    ]);
  });
});

describe('inHouseProgramLookup', () => {
  const PUMP = 44;
  const CIVILIST = 6;
  const CARRIER = 24;
  const BAKER = 20;
  const pump = (job: number, x: number) => ({
    tribe: VIKING,
    job,
    action: PUMP,
    entries: [{ kind: 'walk' as const, dir: 5, goodType: 0, x, y: 10, from: 0, to: 0 }],
  });

  it("gives a job with no program of its own for an action the civilian's, as its clips fall back", () => {
    const lookup = inHouseProgramLookup({ gfxInHousePrograms: [pump(CIVILIST, 18), pump(BAKER, 4)] }, []);
    expect(lookup(VIKING, CARRIER, PUMP)?.entries[0]).toMatchObject({ x: 18 });
    expect(lookup(VIKING, BAKER, PUMP)?.entries[0]).toMatchObject({ x: 4 });
    expect(lookup(2, CARRIER, PUMP)).toBeUndefined();
  });
});

describe('gfxWaitProgramsBySeq', () => {
  it('prefers the gfxanimmode-1 base wait over the one-shot fidgets, regardless of row order', () => {
    const ir: ContentIr = {
      gfxAtomics: [
        { tribe: VIKING, job: 6, action: WAIT_ACTION, bodySeq: 'wait', dirFrames: [[9]], mode: 0 },
        { tribe: VIKING, job: 6, action: BASE_WAIT_ACTION, bodySeq: 'wait', dirFrames: [[0, 0, 1]], mode: 1 },
        { tribe: VIKING, job: 6, action: 5, bodySeq: 'wait', dirFrames: [[4]], mode: 0 }, // after the base
      ],
    };
    expect(gfxWaitProgramsBySeq(ir, VIKING).get('wait')).toEqual({ dirFrames: [[0, 0, 1]], mode: 1 });
  });
});

describe('tribeJobSeqs', () => {
  const ATTACK_ACTION = 81;
  const FIDGET_ACTION = 5;
  const EAT_ACTION = 10;
  const CHEST_ACTION = 91;
  const UNLOADED = 0;
  const CIVILIST = 6;
  const SOLDIER = 31;
  const LONGBOWMAN = 41;
  const HEROINE = 47;

  const ir: ContentIr = {
    jobs: [
      { typeId: CIVILIST },
      { typeId: SOLDIER, baseJob: CIVILIST },
      { typeId: LONGBOWMAN, baseJob: SOLDIER },
      { typeId: HEROINE, baseJob: LONGBOWMAN },
    ],
    gfxWalkAtomics: [
      { tribe: VIKING, job: LONGBOWMAN, goodType: UNLOADED, bodySeq: 'longbow_walk' },
      { tribe: VIKING, job: LONGBOWMAN, goodType: 3, bodySeq: 'longbow_walk_wood' },
      { tribe: VIKING, job: SOLDIER, goodType: UNLOADED, bodySeq: 'soldier_walk' },
      { tribe: 2, job: LONGBOWMAN, goodType: UNLOADED, bodySeq: 'frank_longbow_walk' },
    ],
    gfxAtomics: [
      {
        tribe: VIKING,
        job: LONGBOWMAN,
        action: FIDGET_ACTION,
        bodySeq: 'longbow_fidget',
        dirFrames: [[0]],
        mode: 0,
      },
      {
        tribe: VIKING,
        job: LONGBOWMAN,
        action: BASE_WAIT_ACTION,
        bodySeq: 'longbow_wait',
        dirFrames: [[1]],
        mode: 1,
      },
      { tribe: VIKING, job: LONGBOWMAN, action: ATTACK_ACTION, bodySeq: 'longbow_attack', dirFrames: [[2]] },
      {
        tribe: VIKING,
        job: LONGBOWMAN,
        action: ATTACK_ACTION,
        bodySeq: 'longbow_attack_2',
        dirFrames: [[3]],
      },
      { tribe: VIKING, job: LONGBOWMAN, action: CHEST_ACTION, bodySeq: 'longbow_pick_up', dirFrames: [[4]] },
      {
        tribe: VIKING,
        job: LONGBOWMAN,
        action: CHEST_ACTION,
        bodySeq: 'longbow_pick_up_2',
        dirFrames: [[5]],
      },
      { tribe: VIKING, job: SOLDIER, action: CHEST_ACTION, bodySeq: 'soldier_pick_up', dirFrames: [[6]] },
      { tribe: VIKING, job: SOLDIER, action: EAT_ACTION, bodySeq: 'soldier_eat', dirFrames: [[7]] },
      { tribe: VIKING, job: SOLDIER, action: ATTACK_ACTION, bodySeq: 'soldier_punch', dirFrames: [[11]] },
      { tribe: VIKING, job: CIVILIST, action: EAT_ACTION, bodySeq: 'civilist_eat', dirFrames: [[8]] },
      {
        tribe: VIKING,
        job: CIVILIST,
        action: BASE_WAIT_ACTION,
        bodySeq: 'civilist_wait',
        dirFrames: [[9]],
        mode: 1,
      },
      // An indoor sub-clip is choreography, not an action clip.
      { tribe: VIKING, job: SOLDIER, action: 60, subId: 1, bodySeq: 'soldier_craft', dirFrames: [[10]] },
    ],
  };

  it('lists one job own unloaded gait, base wait, attacks and every action record ahead of its base jobs', () => {
    expect(tribeJobSeqs(ir, VIKING, [LONGBOWMAN])).toEqual({
      walk: ['longbow_walk', 'soldier_walk'],
      gaits: ['longbow_walk', 'soldier_walk'],
      heads: new Map(),
      wait: ['longbow_wait', 'civilist_wait'],
      attack: ['longbow_attack', 'soldier_punch'],
      // The strike rolls only among the nearest authoring job's records, never its base job's.
      attacks: [
        { seq: 'longbow_attack', program: { dirFrames: [[2]] } },
        { seq: 'longbow_attack_2', program: { dirFrames: [[3]] } },
      ],
      // A job's several records for one action all stay, in file order, each with its own frame lists;
      // the wait ladder's records are actions of their own besides electing the base wait.
      atomics: new Map([
        [FIDGET_ACTION, [{ seq: 'longbow_fidget', program: { dirFrames: [[0]], mode: 0 } }]],
        [
          BASE_WAIT_ACTION,
          [
            { seq: 'longbow_wait', program: { dirFrames: [[1]], mode: 1 } },
            { seq: 'civilist_wait', program: { dirFrames: [[9]], mode: 1 } },
          ],
        ],
        [
          CHEST_ACTION,
          [
            { seq: 'longbow_pick_up', program: { dirFrames: [[4]] } },
            { seq: 'longbow_pick_up_2', program: { dirFrames: [[5]] } },
            { seq: 'soldier_pick_up', program: { dirFrames: [[6]] } },
          ],
        ],
        [
          EAT_ACTION,
          [
            { seq: 'soldier_eat', program: { dirFrames: [[7]] } },
            { seq: 'civilist_eat', program: { dirFrames: [[8]] } },
          ],
        ],
      ]),
    });
  });

  it('resolves a job that authors nothing through its baseJob chain, the way the original falls back', () => {
    expect(tribeJobSeqs(ir, VIKING, [HEROINE])).toEqual(tribeJobSeqs(ir, VIKING, [LONGBOWMAN]));
  });

  it('omits what the tribe does not author rather than borrowing another job or tribe', () => {
    const none = {
      walk: [],
      gaits: [],
      wait: [],
      attack: [],
      attacks: [],
      atomics: new Map(),
      heads: new Map(),
    };
    expect(tribeJobSeqs(ir, VIKING, [34])).toEqual(none);
    expect(tribeJobSeqs(ir, 3, [LONGBOWMAN])).toEqual(none);
    expect(tribeJobSeqs(null, VIKING, [LONGBOWMAN])).toEqual(none);
    // A loaded gait is not the job's walk: only the `logicgoodtype 0` row is.
    const frankWalk = ['frank_longbow_walk'];
    expect(tribeJobSeqs(ir, 2, [LONGBOWMAN])).toEqual({ ...none, walk: frankWalk, gaits: frankWalk });
  });

  it('maps a body clip to the head clip the first record naming it overlays', () => {
    const headed: ContentIr = {
      jobs: ir.jobs ?? [],
      gfxWalkAtomics: [
        { tribe: VIKING, job: LONGBOWMAN, goodType: UNLOADED, bodySeq: 'walk', headSeq: 'sword_walk' },
        // A loaded gait's head counts too, and naming the clip itself keeps the body's own frames.
        { tribe: VIKING, job: LONGBOWMAN, goodType: 3, bodySeq: 'walk_wood', headSeq: 'walk' },
        { tribe: VIKING, job: LONGBOWMAN, goodType: 4, bodySeq: 'walk_stone', headSeq: 'walk_stone' },
      ],
      gfxAtomics: [
        { tribe: VIKING, job: LONGBOWMAN, action: 81, bodySeq: 'shot', dirFrames: [[0]] },
        // The base job's later record for the same clip does not override the nearer job's.
        { tribe: VIKING, job: SOLDIER, action: 81, bodySeq: 'shot', headSeq: 'other_shot', dirFrames: [[0]] },
        { tribe: VIKING, job: SOLDIER, action: 8, bodySeq: 'nap', headSeq: 'longbow_nap', dirFrames: [[0]] },
        {
          tribe: 2,
          job: LONGBOWMAN,
          action: 5,
          bodySeq: 'fidget',
          headSeq: 'frank_fidget',
          dirFrames: [[0]],
        },
      ],
    };
    expect(tribeJobSeqs(headed, VIKING, [LONGBOWMAN]).heads).toEqual(
      new Map([
        ['walk', 'sword_walk'],
        ['walk_wood', 'walk'],
        ['nap', 'longbow_nap'],
      ]),
    );
  });
});

describe('figureClips', () => {
  it('names the clips of one body alone, since the same name lies elsewhere in another', () => {
    const table = (figure: string, start: number) => ({
      imagelib: figureLayerRef(figure, 'body'),
      sequences: [{ name: 'soldier/spear/walk', start, length: 2 }],
    });
    const ir: ContentIr = {
      bobSequences: [table('people/north/soldier', 4), table('people/north/soldier_spear', 0)],
    };
    expect(figureClips(ir, 'people/north/soldier_spear/body').get('soldier/spear/walk')?.start).toBe(0);
    expect(figureClips(ir, 'animals/bear/body').size).toBe(0);
  });
});
