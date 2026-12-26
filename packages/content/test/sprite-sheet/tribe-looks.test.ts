import { describe, expect, it } from 'vitest';
import {
  JOB_CIVILIST,
  JOB_DRUID,
  JOB_SOLDIER_SPEAR_WOODEN,
  JOB_SOLDIER_UNARMED,
} from '../../src/catalog/jobs.js';
import type { ContentIr, JobGraphicsRow } from '../../src/ir/rows.js';
import { tribeLooks } from '../../src/settler-gfx/index.js';
import { resolveLooks } from '../../src/sprite-sheet/character-looks.js';

/**
 * The per-tribe `[jobbasegraphics]` join: which bob sets each civilization composes a character look from.
 * A spec names the jobs whose record draws it, best first, so a tribe that authors no record for a soldier
 * class degrades to its plain soldier rather than to another tribe's body.
 */

const VIKING = 1;
const FRANK = 2;

const BOBS = 'sprites';

function row(tribe: number, job: number, body: string, over: Partial<JobGraphicsRow> = {}): JobGraphicsRow {
  return { tribe, job, body: `${BOBS}/${body}.bmd`, heads: [], randomPalettes: [], ...over };
}

const ir: ContentIr = {
  jobGraphics: [
    row(VIKING, JOB_CIVILIST, 'people/viking/man/body', {
      heads: [
        `${BOBS}/people/viking/man/head_ponytail_beard.bmd`,
        `${BOBS}/people/viking/man/head_ponytail.bmd`,
      ],
      bodyPalette: 'test_human_00',
      headPalette: 'test_human_00',
    }),
    row(VIKING, JOB_SOLDIER_UNARMED, 'people/viking/soldier/body'),
    // The druid record: the civilian body under the capped heads.
    row(VIKING, JOB_DRUID, 'people/viking/man/body', {
      heads: [
        `${BOBS}/people/viking/man/head_druid_ponytail_beard.bmd`,
        `${BOBS}/people/viking/man/head_druid_ponytail.bmd`,
      ],
      bodyPalette: 'test_human_00',
      headPalette: 'test_human_00',
    }),
    row(FRANK, JOB_CIVILIST, 'people/frank/man/body', {
      // The source repeats a head slot per variant; the join keeps one entry per distinct look.
      heads: [
        `${BOBS}/people/frank/man/head_long_hair.bmd`,
        `${BOBS}/people/frank/man/head_bald.bmd`,
        `${BOBS}/people/frank/man/head_long_hair.bmd`,
      ],
    }),
    row(FRANK, JOB_SOLDIER_UNARMED, 'people/frank/soldier_unarmed/body'),
    row(FRANK, JOB_SOLDIER_SPEAR_WOODEN, 'people/frank/soldier_spear/body', { headPalette: 'human_special' }),
  ],
};

describe('tribeLooks', () => {
  it('resolves a soldier class to its own record, then degrades to the tribe plain soldier', () => {
    const frank = tribeLooks(ir, FRANK);
    // The frank spearman has its own record; the chain still carries the plain soldier behind it, which
    // the loader falls to when the first body has no decoded atlas.
    expect(frank.get('warrior-spear')?.map((l) => l.bodyBmd)).toEqual([
      'people/frank/soldier_spear/body',
      'people/frank/soldier_unarmed/body',
    ]);
    // No frank record for the archer class (`logicjob 40`), so it draws the plain soldier body.
    expect(frank.get('warrior-shortbow')?.map((l) => l.bodyBmd)).toEqual([
      'people/frank/soldier_unarmed/body',
    ]);
  });

  it('composes the druid from its own head record, then the civilian behind it', () => {
    const viking = tribeLooks(ir, VIKING).get('druid');
    expect(viking?.map((l) => l.headBmds)).toEqual([
      ['people/viking/man/head_druid_ponytail_beard', 'people/viking/man/head_druid_ponytail'],
      ['people/viking/man/head_ponytail_beard', 'people/viking/man/head_ponytail'],
    ]);
    // A tribe with no druid record has only its civilian in the chain, so its druids read as civilians.
    expect(
      tribeLooks(ir, FRANK)
        .get('druid')
        ?.map((l) => l.headBmds),
    ).toEqual([['people/frank/man/head_long_hair', 'people/frank/man/head_bald']]);
  });

  it('keeps an animal-body look assigned to a monster soldier job, and every monster look its own skin', () => {
    const monsterIr: ContentIr = {
      tribes: [{ typeId: 5, ownSkin: true }],
      jobGraphics: [
        row(5, JOB_SOLDIER_UNARMED, 'people/monsters/weresnake/body', { bodyPalette: 'house_byzantine01' }),
        row(5, 35, 'animals/bear/body', { bodyPalette: 'bear01' }),
      ],
    };
    const monster = tribeLooks(monsterIr, 5);
    expect(monster.get('warrior-broadsword')?.[0]).toMatchObject({
      bodyBmd: 'animals/bear/body',
      bodyPalette: 'bear01',
    });
    const looks = resolveLooks(monsterIr, [5], 'indexed');
    expect(looks.get(5)?.get('warrior-broadsword')?.[0]?.bodyStem).toBe('animals/bear/body.bear01');
    expect(looks.get(5)?.get('warrior')?.[0]?.bodyStem).toBe(
      'people/monsters/weresnake/body.house_byzantine01',
    );
  });

  it('loads a look indexed or baked as one, the heads following the body', () => {
    const mixedIr: ContentIr = {
      jobGraphics: [
        // The frank spearman: a default-skinned body under heads authored on another palette.
        row(FRANK, JOB_SOLDIER_SPEAR_WOODEN, 'people/frank/soldier_spear/body', {
          heads: [`${BOBS}/people/frank/soldier_spear/head_open_helmet.bmd`],
          bodyPalette: 'test_human_00',
          headPalette: 'human_special',
        }),
        // An animal body under human heads, which only its baked skins can draw.
        row(FRANK, JOB_SOLDIER_UNARMED, 'animals/bear/body', {
          heads: [`${BOBS}/people/byzantine/soldier_spear/head_round_helmet.bmd`],
          bodyPalette: 'bear01',
          headPalette: 'test_human_00',
        }),
      ],
    };
    const looks = resolveLooks(mixedIr, [FRANK], 'indexed').get(FRANK);
    expect(looks?.get('warrior-spear')?.[0]).toMatchObject({
      bodyStem: 'people/frank/soldier_spear/body.indexed',
      headStems: ['people/frank/soldier_spear/head_open_helmet.indexed'],
      indexed: true,
    });
    expect(looks?.get('warrior')?.[0]).toMatchObject({
      bodyStem: 'animals/bear/body.bear01',
      headStems: ['people/byzantine/soldier_spear/head_round_helmet.test_human_00'],
      indexed: false,
    });
    const baked = resolveLooks(mixedIr, [FRANK], undefined).get(FRANK)?.get('warrior-spear')?.[0];
    expect(baked).toMatchObject({
      bodyStem: 'people/frank/soldier_spear/body.test_human_00',
      headStems: ['people/frank/soldier_spear/head_open_helmet.human_special'],
      indexed: false,
    });
  });
});
