import { BuildingType } from '@open-northland/data';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BUILDING_GRAPHICS_FILE, MAP_HOUSE_GRAPHICS_FILE } from '../../../src/data-layout.js';
import { resolveGraphicsBindings } from '../../../src/stages/bmd/bindings.js';
import { applyBuildingGraphicsOverlays } from '../../../src/stages/ir/building-overlays.js';
import { resolveIniSources } from '../../../src/stages/ir/sources.js';
import { extractIniTables } from '../../../src/stages/ir/tables.js';
import { type GameOutTemp, makeGameOutTemp } from '../../support/game-tree.js';

const SARACEN = 4;
const TENT = 2;
const PALACE = 7;

const RULE_TENT_BMD = 'data/bobs/rule_tent.bmd';
const BASE_PALACE_BMD = 'data/bobs/base_palace.bmd';

/** One `[GfxHouse]` record, as both tables write it. */
function houseLines(name: string, typeId: number, bmd: string, bobId: number): string[] {
  return [
    '[GfxHouse]',
    `EditName "${name}"`,
    `LogicTribeType ${SARACEN}`,
    `LogicType 0 ${typeId}`,
    'logichitpoints 0 20000',
    'LogicConstructionGoods 0 3 3',
    'LogicWalkBlockArea 0 0 0 2',
    'LogicDoorPoint 0 1 1',
    `GfxBobLibs "${bmd}"`,
    'GfxPalette "house01"',
    `GfxBobId 0 ${bobId}`,
    'GfxBobConstructionLayer 0 0 5 -1 0 100',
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
    await put(BUILDING_GRAPHICS_FILE, houseLines('saracen tent', TENT, RULE_TENT_BMD, 1));
    await put(MAP_HOUSE_GRAPHICS_FILE, houseLines('saracen palace', PALACE, BASE_PALACE_BMD, 3));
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
