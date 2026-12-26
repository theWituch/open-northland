import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BOB_ATLASES_PATH, BobAtlasSet, bobAtlasSet } from '@open-northland/data';
import { decodeBmd, encodeBmd } from '@open-northland/formats/bmd/index';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { sampleBmdBytes } from '../../../packages/formats/test/fixtures/bmd.js';
import { samplePcx } from '../../../packages/formats/test/fixtures/pcx.js';
import { convertFigures, type FigureIr, pickLayers, replaceStems } from '../src/convert-figures.js';
import { writeJsonFile } from '../src/stages/content-tree.js';
import { BOBS_INDEX_FILE, bobsIndexEntries } from '../src/stages/listings.js';
import { type GameOutTemp, makeGameOutTemp } from './support/game-tree.js';

describe('pickLayers', () => {
  const known = [
    'sprites/objects/trees/body.bmd',
    'sprites/objects/trees/shadow.bmd',
    'sprites/people/north/man/body.bmd',
    'sprites/people/south/man/body.bmd',
    'sprites/people/south/man/head_bald.bmd',
    'data/a/trees.pcx',
  ];

  it('takes every layer of a figure, or one layer, in any case and once', () => {
    expect(pickLayers(['Trees', 'objects/trees/body.bmd'], known)).toEqual(known.slice(0, 2));
    expect(pickLayers(['south/man/head_bald'], known)).toEqual(['sprites/people/south/man/head_bald.bmd']);
  });

  it('asks for more of the path where two figures have the name', () => {
    expect(() => pickLayers(['man'], known)).toThrow(/names .*north.* and .*south/);
    expect(pickLayers(['north\\man'], known)).toEqual(['sprites/people/north/man/body.bmd']);
  });

  it('refuses a name that is no whole folder', () => {
    expect(() => pickLayers(['ees'], known)).toThrow(/no sprites of "ees"/);
  });
});

describe('convertFigures and replaceStems', () => {
  const ir: FigureIr = {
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

  /** The sample clip with `index` in its second pixel, which gives it a sheet of its own. */
  function clip(index: number): Uint8Array {
    return encodeBmd({
      ...decodeBmd(sampleBmdBytes()),
      packedLineData: Uint8Array.from([0x02, 4, index, 0x00]),
    });
  }

  async function convertInto(out: string, names: readonly string[]) {
    return convertFigures({ data: temp.game }, names, ir, join(temp.root, out));
  }

  beforeEach(async () => {
    temp = await makeGameOutTemp('libraries');
    content = join(temp.root, 'content');
    const animals = ['lion', 'bear'].map(
      (name) => `[jobgraphics]\nfigure "animals/${name}"\ngfxpalettebody "Fur01"\n`,
    );
    await temp.write('Data/engine2d/inis/animals/jobgraphics.ini', Buffer.from(animals.join('')));
    await temp.write(
      'Data/engine2d/inis/palettes/palettes.ini',
      Buffer.from('[GfxPalette256]\neditname "Fur01"\ngfxfile "Data\\Pal\\fur.pcx"\n'),
    );
    await temp.write('Data/Pal/fur.pcx', samplePcx().bytes);
    await temp.write('sprites/animals/lion/walk/body.bmd', clip(8));
    await temp.write('sprites/animals/bear/walk/body.bmd', clip(8));
    const stems = await convertInto('content', ['lion', 'bear']);
    expect([...stems.keys()].sort()).toEqual(['animals/bear/body.fur01', 'animals/lion/body.fur01']);
    await writeJsonFile(content, BOB_ATLASES_PATH, bobAtlasSet(stems));
    await writeJsonFile(content, BOBS_INDEX_FILE, await bobsIndexEntries(content));
  });

  afterEach(async () => {
    await temp.cleanup();
  });

  const sheets = async () => (await readdir(join(content, 'bobs'))).filter((name) => name !== 'atlases.json');
  const served = async () =>
    BobAtlasSet.parse(JSON.parse(await readFile(join(content, BOB_ATLASES_PATH), 'utf8')));

  it('replaces the edited figure alone and drops a sheet once nothing names it', async () => {
    const [shared] = await sheets();
    expect(await sheets()).toEqual([shared]);
    await temp.write('sprites/animals/lion/walk/body.bmd', clip(9));
    const lion = await convertInto('next', ['lion']);
    expect(await replaceStems(content, join(temp.root, 'next'), lion)).toEqual({
      changed: ['animals/lion/body.fur01'],
      unchanged: [],
    });

    const { stems } = await served();
    expect(stems['animals/bear/body.fur01']?.image).toBe(shared);
    expect((await sheets()).sort()).toEqual([shared, stems['animals/lion/body.fur01']?.image].sort());
    const listed = JSON.parse(await readFile(join(content, BOBS_INDEX_FILE), 'utf8'));
    expect(listed).toEqual(await bobsIndexEntries(content));
    expect(listed).toHaveLength(2);

    await temp.write('sprites/animals/bear/walk/body.bmd', clip(9));
    await replaceStems(content, join(temp.root, 'last'), await convertInto('last', ['bear', 'lion']));
    expect(await sheets()).toEqual([stems['animals/lion/body.fur01']?.image]);
  });

  it('refuses a figure whose atlases are not the ones the content has', async () => {
    const stems = new Map(await convertInto('next', ['lion']));
    const [lion] = stems.values();
    if (lion === undefined) throw new Error('no lion');
    stems.set('animals/lion/body.fur02', lion);
    const before = await served();
    await expect(replaceStems(content, join(temp.root, 'next'), stems)).rejects.toThrow(
      /other atlases.*fur02/,
    );
    expect(await served()).toEqual(before);
  });
});
