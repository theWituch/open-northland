import {
  indexAtlasFrames,
  type SpriteAtlas,
  type SpriteLayer,
  type TextureSource,
} from '@open-northland/render';
import { describe, expect, it } from 'vitest';
import { OPEN_CHEST_ATOMIC } from '../../src/catalog/atomics.js';
import {
  JOB_BABY_MALE,
  JOB_CIVILIST,
  JOB_HERO_SWORD,
  JOB_HEROINE_BOW,
  JOB_SCOUT,
  JOB_SOLDIER_SPEAR,
  JOB_SOLDIER_SPEAR_WOODEN,
  JOB_SOLDIER_SWORD,
  JOB_SOLDIER_UNARMED,
  JOB_WOMAN,
} from '../../src/catalog/jobs.js';
import type { BobSeqRow, ContentIr, JobGraphicsRow } from '../../src/ir/rows.js';
import { CHARACTER_SPECS, tribeLooks } from '../../src/settler-gfx/index.js';
import type { LoadedLook, ResolvedLook } from '../../src/sprite-sheet/character-looks.js';
import { tribeCharacters } from '../../src/sprite-sheet/tribe-characters.js';

/**
 * One civilization's character table: which body each spec ends on, and what it borrows from the base
 * tribe. A tribe authors only part of the roster - the weresnake and the werewolf author a soldier and
 * nothing else - so the merge decides what the other jobs wear.
 */

const VIKING = 1;
const FRANK = 2;
const WERESNAKE = 5;
const BOBS = 'sprites';

const CIVILIAN_SEQS = ['man/common/walk', 'man/common/wait'];
const WARRIOR_SEQS = ['soldier/unarmed/walk', 'soldier/unarmed/wait'];

function row(tribe: number, job: number, body: string): JobGraphicsRow {
  return { tribe, job, body: `${BOBS}/${body}.bmd`, heads: [], randomPalettes: [] };
}

const ir: ContentIr = {
  jobGraphics: [
    row(VIKING, JOB_CIVILIST, 'people/viking/man/body'),
    row(VIKING, JOB_SOLDIER_UNARMED, 'people/viking/soldier/body'),
    row(VIKING, JOB_HERO_SWORD, 'people/viking/soldier_bjarni/body'),
    row(FRANK, JOB_CIVILIST, 'people/frank/man/body'),
    row(FRANK, JOB_SOLDIER_UNARMED, 'people/frank/soldier_unarmed/body'),
    // The weresnake authors a soldier and no civilian at all.
    row(WERESNAKE, JOB_SOLDIER_UNARMED, 'people/monsters/weresnake/body'),
  ],
};

const source = {} as TextureSource;
function layer(): SpriteLayer {
  const atlas: SpriteAtlas = indexAtlasFrames(64, 64, [
    { bobId: 0, rect: { x: 0, y: 0, width: 8, height: 8 }, offsetX: 0, offsetY: 0 },
  ]);
  return { source, atlas };
}
function seqs(names: readonly string[]): Map<string, BobSeqRow> {
  return new Map(names.map((name, i) => [name, { name, start: i * 8, length: 8 }]));
}

/** Every look the tribe resolves, with the bodies named in `decoded` loaded and the rest missing. */
function inputsFor(
  tribe: number,
  decoded: readonly string[],
  names = [...CIVILIAN_SEQS, ...WARRIOR_SEQS],
  source: ContentIr = ir,
) {
  const looks = new Map<string, ResolvedLook[]>();
  for (const [specId, chain] of tribeLooks(source, tribe)) {
    looks.set(
      specId,
      chain.map((look) => ({ ...look, bodyStem: look.bodyBmd, headStems: [], indexed: true })),
    );
  }
  const layersByBody = new Map<string, LoadedLook>(
    decoded.map((stem) => [stem, { body: layer(), headsByStem: new Map() }]),
  );
  const sequencesByBody = new Map(decoded.map((stem) => [stem, seqs(names)]));
  return { looks: looks as never, layersByBody, sequencesByBody };
}

describe('tribeCharacters', () => {
  it('keeps wooden and iron spear bodies distinct by job and by equipped weapon', () => {
    const tribe = 3;
    const woodenGood = 139;
    const ironGood = 140;
    const spearIr: ContentIr = {
      jobGraphics: [
        row(tribe, JOB_CIVILIST, 'people/byzantine/man/body'),
        row(tribe, JOB_SOLDIER_SPEAR_WOODEN, 'people/byzantine/soldier_spear_wooden/body'),
        row(tribe, JOB_SOLDIER_SPEAR, 'people/byzantine/soldier_spear/body'),
      ],
    };
    const inputs = inputsFor(
      tribe,
      [
        'people/byzantine/man/body',
        'people/byzantine/soldier_spear_wooden/body',
        'people/byzantine/soldier_spear/body',
      ],
      [...CIVILIAN_SEQS, 'soldier/spear/walk', 'soldier/spear/wait'],
      spearIr,
    );
    const table = tribeCharacters(
      spearIr,
      [
        { typeId: woodenGood, id: 'spear_wooden' },
        { typeId: ironGood, id: 'spear_iron' },
      ],
      tribe,
      inputs,
    );
    if (table === undefined) throw new Error('the spear bodies must bind');
    const woodenBody = inputs.layersByBody.get('people/byzantine/soldier_spear_wooden/body')?.body;
    const ironBody = inputs.layersByBody.get('people/byzantine/soldier_spear/body')?.body;
    expect(table.byJob[JOB_SOLDIER_SPEAR_WOODEN]?.body).toBe(woodenBody);
    expect(table.byJob[JOB_SOLDIER_SPEAR]?.body).toBe(ironBody);
    // Equipment takes precedence over the job, so its table must preserve the distinction too.
    expect(table.byWeaponGood?.[woodenGood]?.body).toBe(woodenBody);
    expect(table.byWeaponGood?.[ironGood]?.body).toBe(ironBody);
  });

  it('builds each spec on the body its own tribe names', () => {
    const vikingIn = inputsFor(VIKING, ['people/viking/man/body', 'people/viking/soldier/body']);
    const frankIn = inputsFor(FRANK, ['people/frank/man/body', 'people/frank/soldier_unarmed/body']);
    const viking = tribeCharacters(ir, [], VIKING, vikingIn);
    const frank = tribeCharacters(ir, [], FRANK, frankIn);
    // The civilian record's body backs the default look, and the soldier record's the soldier jobs.
    expect(viking?.default.body).toBe(vikingIn.layersByBody.get('people/viking/man/body')?.body);
    expect(viking?.byJob[JOB_SOLDIER_UNARMED]?.body).toBe(
      vikingIn.layersByBody.get('people/viking/soldier/body')?.body,
    );
    expect(frank?.default.body).toBe(frankIn.layersByBody.get('people/frank/man/body')?.body);
    expect(frank?.byJob[JOB_SOLDIER_UNARMED]?.body).toBe(
      frankIn.layersByBody.get('people/frank/soldier_unarmed/body')?.body,
    );
  });

  it('pins a hero job to its unique decoded body ahead of equipped weapon looks', () => {
    const inputs = inputsFor(VIKING, [
      'people/viking/man/body',
      'people/viking/soldier/body',
      'people/viking/soldier_bjarni/body',
    ]);
    const sequencesByBody = new Map(inputs.sequencesByBody);
    sequencesByBody.set('people/viking/soldier_bjarni/body', seqs(['hero_walk', 'hero_wait']));
    const heroIr: ContentIr = {
      ...ir,
      gfxWalkAtomics: [
        {
          tribe: VIKING,
          job: JOB_HERO_SWORD,
          goodType: 0,
          bodySeq: 'hero_walk',
          dirFrames: Array.from({ length: 8 }, () => [0]),
        },
      ],
      gfxAtomics: [
        {
          tribe: VIKING,
          job: JOB_HERO_SWORD,
          action: 2,
          bodySeq: 'hero_wait',
          mode: 1,
          dirFrames: [[0]],
        },
      ],
    };
    const table = tribeCharacters(heroIr, [], VIKING, { ...inputs, sequencesByBody });
    const uniqueBody = inputs.layersByBody.get('people/viking/soldier_bjarni/body')?.body;

    expect(table?.byJob[JOB_HERO_SWORD]?.body).toBe(uniqueBody);
    expect(table?.fixedByJob?.[JOB_HERO_SWORD]?.body).toBe(uniqueBody);
  });

  it('lights every hero glow but the Frankish heroine slot, which draws Santa Claus', () => {
    const heroes = [JOB_HERO_SWORD, JOB_HEROINE_BOW];
    const bodies = ['people/viking/soldier_bjarni/body', 'people/byzantine/soldier_xena/body'];
    const heroIr: ContentIr = {
      jobGraphics: [...(ir.jobGraphics ?? []), ...heroes.map((job, i) => row(VIKING, job, bodies[i] ?? ''))],
      gfxWalkAtomics: heroes.map((job) => ({
        tribe: VIKING,
        job,
        goodType: 0,
        bodySeq: 'hero_walk',
        dirFrames: Array.from({ length: 8 }, () => [0]),
      })),
      gfxAtomics: heroes.map((job) => ({
        tribe: VIKING,
        job,
        action: 2,
        bodySeq: 'hero_wait',
        mode: 1,
        dirFrames: [[0]],
      })),
    };
    const inputs = inputsFor(
      VIKING,
      ['people/viking/man/body', 'people/viking/soldier/body', ...bodies],
      undefined,
      heroIr,
    );
    const sequencesByBody = new Map(inputs.sequencesByBody);
    for (const body of bodies) sequencesByBody.set(body, seqs(['hero_walk', 'hero_wait']));
    const viking = tribeCharacters(heroIr, [], VIKING, { ...inputs, sequencesByBody });
    // The Franks author neither hero here, so both slots inherit the viking looks.
    const frank = tribeCharacters(
      heroIr,
      [],
      FRANK,
      inputsFor(FRANK, ['people/frank/man/body', 'people/frank/soldier_unarmed/body'], undefined, heroIr),
      viking,
    );

    expect(viking?.fixedByJob?.[JOB_HERO_SWORD]?.glow).toBe('always');
    expect(viking?.fixedByJob?.[JOB_HEROINE_BOW]?.glow).toBe('always');
    expect(frank?.fixedByJob?.[JOB_HERO_SWORD]?.glow).toBe('always');
    expect(frank?.fixedByJob?.[JOB_HEROINE_BOW]?.glow).toBe('never');
  });

  it('resolves a hero that authors no action rows through its baseJob chain, on its own body', () => {
    const inputs = inputsFor(VIKING, [
      'people/viking/man/body',
      'people/viking/soldier/body',
      'people/viking/soldier_bjarni/body',
    ]);
    const sequencesByBody = new Map(inputs.sequencesByBody);
    sequencesByBody.set(
      'people/viking/soldier_bjarni/body',
      seqs(['hero_walk', 'hero_wait', 'civilist_pick_up']),
    );
    // The chest bend sits on the civilian, which the hero's `gfxJobs` never name: only the
    // `baseJob` chain 44 -> 34 -> 31 -> 6 reaches it, and the hero's own body draws that clip.
    const jobs = [
      { typeId: JOB_HERO_SWORD, baseJob: JOB_SOLDIER_SWORD },
      { typeId: JOB_SOLDIER_SWORD, baseJob: JOB_SOLDIER_UNARMED },
      { typeId: JOB_SOLDIER_UNARMED, baseJob: JOB_CIVILIST },
      { typeId: JOB_CIVILIST },
    ];
    const chainIr: ContentIr = {
      ...ir,
      jobs,
      gfxWalkAtomics: [{ tribe: VIKING, job: JOB_HERO_SWORD, goodType: 0, bodySeq: 'hero_walk' }],
      gfxAtomics: [
        { tribe: VIKING, job: JOB_HERO_SWORD, action: 2, bodySeq: 'hero_wait', mode: 1, dirFrames: [[0]] },
        {
          tribe: VIKING,
          job: JOB_CIVILIST,
          action: OPEN_CHEST_ATOMIC,
          bodySeq: 'civilist_pick_up',
          dirFrames: [[0, 1]],
        },
      ],
    };
    const chest = (content: ContentIr) =>
      tribeCharacters(content, [], VIKING, { ...inputs, sequencesByBody })?.byJob[JOB_HERO_SWORD]?.binding
        .byAtomic?.[OPEN_CHEST_ATOMIC];
    expect(chest(chainIr)).toEqual({ start: 16, frameLists: [[0, 1]] });
    // Cut the chain below the unarmed soldier and the civilian's record is out of reach.
    const cut = jobs.map((job) => (job.typeId === JOB_SOLDIER_UNARMED ? { typeId: job.typeId } : job));
    expect(chest({ ...chainIr, jobs: cut })).toBeUndefined();
  });

  it('leaves unseen the adult jobs whose baseJob chain reaches no record of the tribe', () => {
    const jobs = [
      { typeId: JOB_WOMAN },
      { typeId: JOB_CIVILIST },
      { typeId: JOB_SCOUT, baseJob: JOB_CIVILIST },
      { typeId: JOB_SOLDIER_UNARMED, baseJob: JOB_CIVILIST },
      { typeId: JOB_SOLDIER_SWORD, baseJob: JOB_SOLDIER_UNARMED },
    ];
    const chainIr: ContentIr = { ...ir, jobs };
    const base = tribeCharacters(
      chainIr,
      [],
      VIKING,
      inputsFor(VIKING, ['people/viking/man/body', 'people/viking/soldier/body']),
    );
    // The weresnake has a soldier and no civilian: its soldiers draw, its woman and scout draw nothing.
    const snake = tribeCharacters(
      chainIr,
      [],
      WERESNAKE,
      inputsFor(WERESNAKE, ['people/monsters/weresnake/body']),
      base,
    );
    expect(snake?.byJob[JOB_SOLDIER_UNARMED]).not.toBe(base?.byJob[JOB_SOLDIER_UNARMED]);
    expect([...(snake?.unseenJobs ?? [])].sort((a, b) => a - b)).toEqual([
      JOB_WOMAN,
      JOB_CIVILIST,
      JOB_SCOUT,
    ]);
  });

  it('advances the look chain past a body that decoded but binds nothing', () => {
    // The frank spearman chain is [own body, plain soldier]; a first body whose pool draws no walk and no
    // wait must fall through to the next entry rather than dropping the spec to the civilian.
    const inputs = inputsFor(FRANK, ['people/frank/man/body', 'people/frank/soldier_unarmed/body']);
    const unbindable = new Map(inputs.sequencesByBody);
    unbindable.set('people/frank/soldier_unarmed/body', seqs(['unrelated_clip']));
    const table = tribeCharacters(ir, [], FRANK, { ...inputs, sequencesByBody: unbindable });
    // Job 31's own body binds nothing, so the spec takes the civilian body behind it in the chain.
    expect(table?.byJob[JOB_SOLDIER_UNARMED]).toBeUndefined();
    expect(table?.default).toBeDefined();
  });

  it('reads a head clip of a figure from its own clips, not from a library of the same names', () => {
    const body = 'sprites/people/frank/man/body.bmd';
    const clip = (name: string, start: number): BobSeqRow => ({ name, start, length: 8 });
    const figureIr: ContentIr = {
      jobGraphics: [{ ...row(FRANK, JOB_CIVILIST, ''), body }],
      gfxWalkAtomics: [
        {
          tribe: FRANK,
          job: JOB_CIVILIST,
          goodType: 0,
          bodySeq: 'man/common/walk',
          headSeq: 'man/common/walk_stooped',
          dirFrames: [],
        },
      ],
      bobSequences: [
        { imagelib: 'sprites/people/viking/man/body.bmd', sequences: [clip('man/common/walk_stooped', 800)] },
        {
          imagelib: body,
          sequences: [
            clip('man/common/wait', 0),
            clip('man/common/walk', 8),
            clip('man/common/walk_stooped', 16),
          ],
        },
      ],
    };
    const inputs = inputsFor(FRANK, ['people/frank/man/body'], CIVILIAN_SEQS, figureIr);
    const headed = new Map(
      [...(inputs.looks as ReadonlyMap<string, ResolvedLook[]>)].map(([spec, looks]) => [
        spec,
        looks.map((look) => ({ ...look, headStems: ['head'] })),
      ]),
    );
    inputs.layersByBody.set('people/frank/man/body', {
      body: layer(),
      headsByStem: new Map([['head', layer()]]),
    });
    const moving = tribeCharacters(figureIr, [], FRANK, { ...inputs, looks: headed as never })?.default
      .headBinding?.moving;
    expect(moving).toMatchObject({ start: 16 });
  });

  it('drops a feet-calibrated body and its silhouette by the same shift', () => {
    // The baby lib's authored hotspots float its sprite above the anchor, so its spec declares a shift.
    // Body and silhouette print from one anchor, so a twin left unshifted would float at the head.
    const shift = CHARACTER_SPECS.baby.feetShiftY;
    const babyIr: ContentIr = {
      jobGraphics: [...(ir.jobGraphics ?? []), row(VIKING, JOB_BABY_MALE, 'people/shared/baby/body')],
    };
    const inputs = inputsFor(
      VIKING,
      ['people/viking/man/body', 'people/shared/baby/body'],
      ['baby/crouch', 'baby/wait', ...CIVILIAN_SEQS],
      babyIr,
    );
    const shadow = layer();
    const body = inputs.layersByBody.get('people/shared/baby/body');
    if (body === undefined) throw new Error('the baby body must be loaded');
    inputs.layersByBody.set('people/shared/baby/body', { ...body, body: { ...body.body, shadow } });

    const baby = tribeCharacters(babyIr, [], VIKING, inputs)?.youngByJob?.[JOB_BABY_MALE];

    const bodyOffset = baby?.body.atlas.frames.get(0)?.offsetY;
    const shadowOffset = baby?.body.shadow?.atlas.frames.get(0)?.offsetY;
    expect(shift).toBeGreaterThan(0);
    expect(bodyOffset).toBe(shift);
    expect(shadowOffset).toBe(shift);
    // An uncalibrated look keeps both layers verbatim.
    const civilian = tribeCharacters(babyIr, [], VIKING, inputs)?.default;
    expect(civilian?.body.atlas.frames.get(0)?.offsetY).toBe(0);
  });
});
