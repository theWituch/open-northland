import { describe, expect, it } from 'vitest';
import { ownerPaletteBmds } from '../../src/stages/player-colors.js';

const WALL = 82;
const STONE_WALL = 88;
const TREE = 7;

describe('ownerPaletteBmds', () => {
  it('bakes the guidepost and every bob of a playeridallowed landscape but the stone walls, once each', () => {
    const bmds = ownerPaletteBmds({
      landscape: [
        { typeId: WALL, id: 'wall', playerIdAllowed: true },
        { typeId: STONE_WALL, id: 'stone_wall', playerIdAllowed: true },
        { typeId: TREE, id: 'tree', playerIdAllowed: false },
      ],
      landscapeGfx: [
        { logicType: WALL, bmd: 'sprites/objects/walls/body.bmd' },
        { logicType: WALL, bmd: 'sprites/objects/walls/body.bmd' },
        { logicType: STONE_WALL, bmd: 'sprites/objects/dungeon/body.bmd' },
        { logicType: TREE, bmd: 'sprites/objects/trees/body.bmd' },
      ],
    });
    expect(bmds).toEqual(['sprites/objects/signpost/body.bmd', 'sprites/objects/walls/body.bmd']);
  });
});
