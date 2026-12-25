import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BOB_ATLASES_PATH, BobAtlasSet, bobAtlasSet } from '@open-northland/data';
import { decodeBmd, encodeBmd } from '@open-northland/formats/bmd/index';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { sampleBmdBytes } from '../../../packages/formats/test/fixtures/bmd.js';
import { samplePcx } from '../../../packages/formats/test/fixtures/pcx.js';
import { convertLibraries, type LibraryIr, pickLibraries, replaceStems } from '../src/convert-libraries.js';
import { writeJsonFile } from '../src/stages/content-tree.js';
import { BOBS_INDEX_FILE, bobsIndexEntries } from '../src/stages/listings.js';
import { type GameOutTemp, makeGameOutTemp } from './support/game-tree.js';

const BOBS = 'data/engine2d/bin/bobs';

describe('pickLibraries', () => {
  const known = [
    `${BOBS}/ls_trees.bmd`,
    `${BOBS}/eng/logo.bmd`,
    `${BOBS}/pol/logo.bmd`,
    'data/a/ls_trees.pcx',
  ];

  it('takes a file name in any case, with or without .bmd, once', () => {
    expect(pickLibraries(['LS_Trees', 'ls_trees.bmd'], known)).toEqual([`${BOBS}/ls_trees.bmd`]);
  });

  it('asks for more of the path where two folders hold the name', () => {
    expect(() => pickLibraries(['logo'], known)).toThrow(/names .*eng.* and .*pol/);
    expect(pickLibraries(['pol\\logo'], known)).toEqual([`${BOBS}/pol/logo.bmd`]);
  });

  it('refuses a name no whole file name matches', () => {
    expect(() => pickLibraries(['trees'], known)).toThrow(/no sprite library "trees"/);
  });
});

describe('convertLibraries and replaceStems', () => {
  const ir: LibraryIr = {
    landscape: [],
    landscapeGfx: [],
    bobSequences: [],
    goods: [],
    buildings: [],
    buildingBobs: [],
    vehicles: [],
    vehicleGraphics: [],
    animals: [],
    tribes: [],
  };
  let temp: GameOutTemp;
  let content: string;

  /** The sample library with `index` in its second pixel, which gives it a sheet of its own. */
  function library(index: number): Uint8Array {
    return encodeBmd({
      ...decodeBmd(sampleBmdBytes()),
      packedLineData: Uint8Array.from([0x02, 4, index, 0x00]),
    });
  }

  async function convertInto(out: string, names: readonly string[]) {
    return convertLibraries({ data: temp.game }, names, ir, join(temp.root, out));
  }

  beforeEach(async () => {
    temp = await makeGameOutTemp('libraries');
    content = join(temp.root, 'content');
    const animals = ['Lion', 'Bear'].map(
      (name) => `[jobgraphics]\ngfxbobmanagerbody "Data\\Bobs\\${name}.bmd"\ngfxpalettebody "Fur01"\n`,
    );
    await temp.write('Data/engine2d/inis/animals/jobgraphics.ini', Buffer.from(animals.join('')));
    await temp.write(
      'Data/engine2d/inis/palettes/palettes.ini',
      Buffer.from('[GfxPalette256]\neditname "Fur01"\ngfxfile "Data\\Pal\\fur.pcx"\n'),
    );
    await temp.write('Data/Pal/fur.pcx', samplePcx().bytes);
    await temp.write('Data/Bobs/Lion.bmd', library(8));
    await temp.write('Data/Bobs/Bear.bmd', library(8));
    const stems = await convertInto('content', ['lion', 'bear']);
    expect([...stems.keys()].sort()).toEqual(['bear.fur01', 'lion.fur01']);
    await writeJsonFile(content, BOB_ATLASES_PATH, bobAtlasSet(stems));
    await writeJsonFile(content, BOBS_INDEX_FILE, await bobsIndexEntries(content));
  });

  afterEach(async () => {
    await temp.cleanup();
  });

  const sheets = async () => (await readdir(join(content, 'bobs'))).filter((name) => name !== 'atlases.json');
  const served = async () =>
    BobAtlasSet.parse(JSON.parse(await readFile(join(content, BOB_ATLASES_PATH), 'utf8')));

  it('replaces the edited library alone and drops a sheet once nothing names it', async () => {
    const [shared] = await sheets();
    expect(await sheets()).toEqual([shared]);
    await temp.write('Data/Bobs/Lion.bmd', library(9));
    const lion = await convertInto('next', ['lion']);
    expect(await replaceStems(content, join(temp.root, 'next'), lion)).toEqual({
      changed: ['lion.fur01'],
      unchanged: [],
    });

    const { stems } = await served();
    expect(stems['bear.fur01']?.image).toBe(shared);
    expect((await sheets()).sort()).toEqual([shared, stems['lion.fur01']?.image].sort());
    const listed = JSON.parse(await readFile(join(content, BOBS_INDEX_FILE), 'utf8'));
    expect(listed).toEqual(await bobsIndexEntries(content));
    expect(listed).toHaveLength(2);

    await temp.write('Data/Bobs/Bear.bmd', library(9));
    await replaceStems(content, join(temp.root, 'last'), await convertInto('last', ['bear', 'lion']));
    expect(await sheets()).toEqual([stems['lion.fur01']?.image]);
  });

  it('refuses a library whose atlases are not the ones the content has', async () => {
    const stems = new Map(await convertInto('next', ['lion']));
    const [lion] = stems.values();
    if (lion === undefined) throw new Error('no lion');
    stems.set('lion.fur02', lion);
    const before = await served();
    await expect(replaceStems(content, join(temp.root, 'next'), stems)).rejects.toThrow(
      /other atlases.*fur02/,
    );
    expect(await served()).toEqual(before);
  });
});
