import { BuildingType, figureLayerRef } from '@open-northland/data';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { bobFrames } from '../../../../../packages/formats/test/fixtures/bmd.js';
import { BUILDING_GRAPHICS_FILE, MAP_HOUSE_GRAPHICS_FILE } from '../../../src/data-layout.js';
import { resolveGraphicsBindings } from '../../../src/stages/bmd/bindings.js';
import { applyBuildingGraphicsOverlays } from '../../../src/stages/ir/building-overlays.js';
import { resolveIniSources } from '../../../src/stages/ir/sources.js';
import { extractIniTables } from '../../../src/stages/ir/tables.js';
import { type GameOutTemp, makeGameOutTemp } from '../../support/game-tree.js';

const SARACEN = 4;
const TENT = 2;
const PALACE = 7;

const RULE_TENT = 'buildings/south/tent';
const BASE_PALACE = 'buildings/south/palace';
const RULE_TENT_BMD = figureLayerRef(RULE_TENT, 'body');
const BASE_PALACE_BMD = figureLayerRef(BASE_PALACE, 'body');

/** One `[GfxHouse]` record, as both tables write it. */
function houseLines(name: string, typeId: number, figure: string): string[] {
  return [
    '[GfxHouse]',
    `EditName "${name}"`,
    `LogicTribeType ${SARACEN}`,
    `LogicType 0 ${typeId}`,
    'logichitpoints 0 20000',
    'LogicConstructionGoods 0 3 3',
    'LogicWalkBlockArea 0 0 0 2',
    'LogicDoorPoint 0 1 1',
    `figure "${figure}"`,
    'GfxPalette "house01"',
    'GfxBobId 0 "finished"',
    'GfxBobConstructionLayer 0 0 "stage_1" "" 0 100',
    'GfxFlagPoint 0 12 34',
    '',
  ];
}

describe('houses only maps place', () => {
  let tree: GameOutTemp;

  beforeEach(async () => {
    tree = await makeGameOutTemp('map-houses');
    const put = (file: string, lines: string[]) =>
      tree.write(file, new TextEncoder().encode(lines.join('\r\n')));
    for (const figure of [RULE_TENT, BASE_PALACE])
      for (const clip of ['finished', 'stage_1'])
        await tree.write(`sprites/${figure}/${clip}/body.bmd`, bobFrames(1));
    await put(BUILDING_GRAPHICS_FILE, houseLines('saracen tent', TENT, RULE_TENT));
    await put(MAP_HOUSE_GRAPHICS_FILE, houseLines('saracen palace', PALACE, BASE_PALACE));
  });

  afterEach(async () => {
    await tree.cleanup();
  });

  it('join after the rule table, stamped base', async () => {
    const roots = { data: tree.game };
    const tables = await extractIniTables(roots, await resolveIniSources(roots));

    expect(tables.buildingBobs.map((b) => [b.editName, b.bmd, b.source?.layer])).toEqual([
      ['saracen tent', RULE_TENT_BMD, 'mod'],
      ['saracen palace', BASE_PALACE_BMD, 'base'],
    ]);
    expect(tables.buildingBobs[1]?.source?.file).toBe(MAP_HOUSE_GRAPHICS_FILE);
    expect(tables.constructionLayers.map((l) => [l.editName, l.bmd])).toEqual([
      ['saracen tent', RULE_TENT_BMD],
      ['saracen palace', BASE_PALACE_BMD],
    ]);
    expect(tables.buildingFlagPoints.map((p) => [p.editName, p.typeId])).toEqual([
      ['saracen tent', TENT],
      ['saracen palace', PALACE],
    ]);

    const [, palace] = applyBuildingGraphicsOverlays(
      [
        BuildingType.parse({ typeId: TENT, id: 'tent', kind: 'home' }),
        BuildingType.parse({ typeId: PALACE, id: 'palace', kind: 'home' }),
      ],
      tables.buildingGraphicsOverlays,
    );
    expect(palace?.construction).toEqual([{ goodType: 3, amount: 2 }]);
    const record = (name: string) => tables.houseRecords.find((row) => row.editName === name);
    expect(record('saracen tent')?.hitpoints.get(0)).toBe(20000);
    expect(record('saracen palace')?.hitpoints.get(0)).toBe(20000);
    expect(record('saracen palace')?.footprints.get(0)?.door).toEqual({ dx: 1, dy: 1 });
  });

  it('bind and bake their art', async () => {
    const { bindings, buildTimeBmds } = await resolveGraphicsBindings({ data: tree.game });
    const bmds = bindings.map((b) => b.bmd);
    expect(bmds).toContain(BASE_PALACE_BMD);
    expect(buildTimeBmds.has(BASE_PALACE_BMD)).toBe(true);
  });
});
