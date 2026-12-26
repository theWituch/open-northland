import { parseIniSections } from '@open-northland/formats/ini';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { bobFrames } from '../../../../packages/formats/test/fixtures/bmd.js';
import { readDrawnTable } from '../../src/stages/drawn-clips.js';
import { type GameOutTemp, makeGameOutTemp } from '../support/game-tree.js';

const TABLE = 'rules/table.ini';

describe('tables that name the clips of a figure', () => {
  let tree: GameOutTemp;
  beforeEach(async () => {
    tree = await makeGameOutTemp('drawn-clips');
    // In the bob set the clips follow each other by name: finished 0, sails 1 to 3, stage_1 4.
    for (const [clip, colours] of [
      ['level_1/stage_1', [1]],
      ['level_1/finished', [2]],
      ['level_1/sails', [3, 4, 5]],
    ] as const) {
      await tree.write(`sprites/buildings/north/mill/${clip}/body.bmd`, bobFrames(...colours));
    }
    await tree.write('sprites/buildings/north/mill/level_1/finished/shadow.bmd', bobFrames(9));
    await tree.write('sprites/objects/trees/yew/still/body.bmd', bobFrames(1, 2));
  });
  afterEach(() => tree.cleanup());

  /** The lines of `rules` as the extractors get them. */
  const read = async (...rules: string[]): Promise<string[]> => {
    await tree.write(TABLE, new TextEncoder().encode(rules.join('\n')));
    const sections = (await readDrawnTable({ data: tree.game }, TABLE)) ?? [];
    return sections.flatMap(({ props }) => props.map(({ key, values }) => [key, ...values].join(' ')));
  };

  it('gets the bob sets and frame numbers of a house', async () => {
    const lines = await read(
      '[GfxHouse]',
      'EditName "mill"',
      'figure "buildings/north/mill"',
      'GfxBobId 0 "level_1/finished"',
      'GfxBobConstructionLayer 0 0 "level_1/stage_1" "" 0 60',
      'GfxBobConstructionLayer 0 0 "" "level_1/stage_1" 0 60',
      'Gfxdoorbobid 0 1 "level_1/stage_1"',
      'GfxOverlay 0 4 1 0 0 1 "level_1/sails"',
      'GfxOverlay 0 4 1 0 0 1 "level_1/sails" 2 0',
      'GfxOverlay 0 3 1 9 9 0',
      'GfxFlagPoint 0 1 2',
    );
    expect(lines).toEqual([
      'EditName mill',
      'GfxBobLibs sprites/buildings/north/mill/body.bmd sprites/buildings/north/mill/shadow.bmd',
      'GfxBobId 0 0',
      'GfxBobConstructionLayer 0 0 4 -1 0 60',
      'GfxBobConstructionLayer 0 0 5 4 0 60',
      'Gfxdoorbobid 0 1 4',
      'GfxOverlay 0 4 1 0 0 1 1 2 3',
      'GfxOverlay 0 4 1 0 0 1 3 1',
      'GfxOverlay 0 3 1 9 9 0',
      'GfxFlagPoint 0 1 2',
    ]);
  });

  it('gets no shadow where the figure or the record has none, and nothing for an empty name', async () => {
    const mill = ['[GfxHouse]', 'EditName "mill"', 'figure "buildings/north/mill"', 'noshadow'];
    expect(await read(...mill)).toEqual([
      'EditName mill',
      'GfxBobLibs sprites/buildings/north/mill/body.bmd',
    ]);
    const yew = ['[GfxLandscape]', 'EditName "yew"', 'figure "objects/trees"'];
    expect(await read(...yew, 'GfxFrames 1 "yew/still"', 'GfxFrames 2 ""')).toEqual([
      'EditName yew',
      'GfxBobLibs sprites/objects/trees/body.bmd',
      'GfxFrames 1 0 1',
      'GfxFrames 2 2',
    ]);
  });

  it('gets the bob set and frames of a particle, whose record has no edit name', async () => {
    const lines = [
      '[Particel]',
      'name "leaf"',
      'figure "objects/trees"',
      'gfxframes 3 "yew/still" 1 0',
      'animloop 1',
    ];
    expect(await read(...lines)).toEqual([
      'name leaf',
      'bobmanager sprites/objects/trees/body.bmd',
      'gfxframes 3 1 0',
      'animloop 1',
    ]);
  });

  it('numbers the bodies chimneys stand on', async () => {
    const lines = [
      '[GfxChimneys]',
      'figure "buildings/north/mill"',
      'GfxChimneyPoint "level_1/stage_1" 5 6 1',
    ];
    expect(await read(...lines)).toEqual([
      'GfxBobLib sprites/buildings/north/mill/body.bmd',
      'GfxChimneyPoint 4 5 6 1',
    ]);
  });

  it('leaves a record that names its libraries alone', async () => {
    const lines = ['[GfxHouse]', 'EditName "cart"', 'GfxBobLibs "old_carts.bmd"', 'GfxBobId 0 7'];
    expect(await read(...lines)).toEqual(
      parseIniSections(lines.join('\n'))[0]?.props.map(({ key, values }) => [key, ...values].join(' ')),
    );
  });

  it('refuses a figure, a clip and a frame the pack does not have', async () => {
    const mill = ['[GfxHouse]', 'EditName "mill"', 'figure "buildings/north/mill"'];
    await expect(read('[GfxHouse]', 'figure "buildings/north/barn"')).rejects.toThrow(/no sprites of/);
    await expect(read(...mill, 'GfxBobId 0 "level_9/finished"')).rejects.toThrow(/has no clip "level_9/);
    await expect(read(...mill, 'GfxOverlay 0 4 1 0 0 1 "level_1/sails" 3')).rejects.toThrow(/no frame 3/);
  });
});
