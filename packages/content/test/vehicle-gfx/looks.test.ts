import type { VehicleGraphics } from '@open-northland/data';
import { GFX_DIR_TO_FACING, VEHICLE_ATTACK_TICKS } from '@open-northland/render';
import { describe, expect, it } from 'vitest';
import {
  buildVehicleBinding,
  type DrawableFrames,
  vehicleAtlasStems,
  vehicleLook,
  vehicleOwnerFamily,
} from '../../src/vehicle-gfx/index.js';

/**
 * The vehicle-look join over the IR's `vehicleGraphics` rows, and the fallbacks the shipped data's holes
 * need (docs/formats/VEHICLES.md "Graphics"): a tribe with no rows draws the base tribe's, a clip whose
 * frames the baked body lacks is dropped so its state falls back, a wait with no drive borrows the base
 * tribe's drive over the same atlas.
 */

const VIKING = 1;
const FRANK = 2;
const BYZANTINE = 3;
const OXCART = 2;
const SHIP_BIG = 4;
const CATAPULT = 5;
const WOOD = 5;
const WAIT = 2;
const SECOND_HULL = 4;
const ATTACK = 81;
const DIRS = 8;

const CART_BODY = 'sprites/vehicles/cart/body.bmd';
const BIG_SHIP_BODY = 'sprites/vehicles/longship_large/body.bmd';

/** Per-`<dir>` lists `base + dir` (one frame each). */
const perDir = (base: number): number[][] => Array.from({ length: DIRS }, (_, d) => [base + d]);
/** Per-`<dir>` lists of `frames` frames laid back-to-back from `base`, the clip layout. */
const perDirStrip = (base: number, frames: number): number[][] =>
  Array.from({ length: DIRS }, (_, d) => Array.from({ length: frames }, (_, i) => base + d * frames + i));

const row = (
  fields: Partial<VehicleGraphics> & Pick<VehicleGraphics, 'tribe' | 'vehicleType'>,
): VehicleGraphics => ({
  job: fields.vehicleType + 49,
  body: CART_BODY,
  bodyPalette: 'oxcart',
  clips: [],
  gaits: [],
  ...fields,
});

const vikingOxcart = row({
  tribe: VIKING,
  vehicleType: OXCART,
  clips: [{ action: WAIT, dirFrames: perDir(0) }],
  gaits: [{ goodType: 0, dirFrames: perDirStrip(48, 12) }],
});
/** A wait but no drive, the shipped byzantine cart. */
const byzantineOxcart = row({
  tribe: BYZANTINE,
  vehicleType: OXCART,
  clips: [{ action: WAIT, dirFrames: perDir(0) }],
});
/** A drive but no wait. */
const driveOnly = row({
  tribe: FRANK,
  vehicleType: OXCART,
  gaits: [{ goodType: 0, dirFrames: perDirStrip(48, 12) }],
});
const catapult = row({
  tribe: VIKING,
  vehicleType: CATAPULT,
  bodyPalette: 'goods_bow',
  clips: [
    { action: WAIT, dirFrames: perDir(0) },
    { action: ATTACK, dirFrames: perDirStrip(145, 40) },
  ],
});
/** The big ship with a loaded hull its atlas lacks. */
const vikingBigShip = row({
  tribe: VIKING,
  vehicleType: SHIP_BIG,
  body: BIG_SHIP_BODY,
  bodyPalette: 'human_ship01',
  shadowBody: 'sprites/vehicles/longship_large/shadow.bmd',
  playerPalettes: ['human_ship01', 'human_ship02', 'human_ship03'],
  clips: [
    { action: WAIT, dirFrames: perDir(0) },
    { action: SECOND_HULL, dirFrames: perDir(0) },
  ],
  gaits: [
    { goodType: 0, dirFrames: perDir(0) },
    { goodType: WOOD, dirFrames: perDir(66) },
  ],
});

const drawable = (stem: string, ids: Iterable<number>): DrawableFrames => new Map([[stem, new Set(ids)]]);
const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i);
const CART_FRAMES = range(512);

/** An attack clip longer than the original's 48 ticks. */
const LONG_SHOT_TICKS = 78;

describe('the vehicle look join', () => {
  it('names every body atlas and shadow twin the rows draw from, one bake per body whatever the owner', () => {
    const { stems, shadowByStem } = vehicleAtlasStems([vikingOxcart, catapult, vikingBigShip]);
    expect([...stems].sort()).toEqual([
      'vehicles/cart/body.goods_bow',
      'vehicles/cart/body.oxcart',
      'vehicles/longship_large/body.human_ship01',
    ]);
    expect(shadowByStem.get('vehicles/longship_large/body.human_ship01')).toBe(
      'vehicles/longship_large/shadow.shadow',
    );
    expect(shadowByStem.has('vehicles/cart/body.oxcart')).toBe(false);
  });

  it('binds the wait and the drive in render-facing order over the loaded body', () => {
    const look = vehicleLook(
      vikingOxcart,
      new Set(['vehicles/cart/body.oxcart']),
      drawable('vehicles/cart/body.oxcart', CART_FRAMES),
    );
    expect(look?.layer).toBe('vehicles/cart/body.oxcart');
    const idle = look?.idle;
    if (idle === undefined || typeof idle === 'number' || !('frameLists' in idle))
      throw new Error('wait is a frame list');
    // `<dir>` 0 (E) lands on render facing GFX_DIR_TO_FACING[0].
    expect(idle.frameLists[GFX_DIR_TO_FACING[0]]).toEqual([0]);
    expect(idle.frameLists[GFX_DIR_TO_FACING[5]]).toEqual([5]);
    expect(idle.loop).toBe(true);
    const moving = look?.moving;
    if (moving === undefined || typeof moving === 'number' || !('frameLists' in moving))
      throw new Error('drive is a frame list');
    expect(moving.frameLists[GFX_DIR_TO_FACING[1]]).toHaveLength(12);
    expect(moving.frameLists[GFX_DIR_TO_FACING[1]]?.[0]).toBe(48 + 12);
    expect(look?.loadedMoving).toBeUndefined();
    expect(look?.attack).toBeUndefined();
  });

  it('leaves a wait-only row with no drive, and stands a drive-only row on its first frame', () => {
    const frames = drawable('vehicles/cart/body.oxcart', CART_FRAMES);
    const loaded = new Set(['vehicles/cart/body.oxcart']);
    expect(vehicleLook(byzantineOxcart, loaded, frames)?.moving).toBeUndefined();
    const standing = vehicleLook(driveOnly, loaded, frames);
    expect(standing?.moving).toBeDefined();
    const idle = standing?.idle;
    if (idle === undefined || typeof idle === 'number' || !('frameLists' in idle))
      throw new Error('idle is a frame list');
    expect(idle.frameLists.every((list) => list.length === 1)).toBe(true);
  });

  it('stretches the catapult shot so its 40 frames fill one attack clip, the content length or 48 ticks', () => {
    const shot = (attackTicks?: number) => {
      const stem = 'vehicles/cart/body.goods_bow';
      const attack = vehicleLook(
        catapult,
        new Set([stem]),
        drawable(stem, CART_FRAMES),
        undefined,
        attackTicks,
      )?.attack;
      if (attack === undefined || typeof attack === 'number' || !('frameLists' in attack))
        throw new Error('shot is a frame list');
      return attack;
    };
    expect(shot().ticks).toBe(VEHICLE_ATTACK_TICKS);
    expect(shot().loop).toBeUndefined();
    expect(shot().frameLists[GFX_DIR_TO_FACING[0]]).toHaveLength(40);
    expect(shot(LONG_SHOT_TICKS).ticks).toBe(LONG_SHOT_TICKS);
  });

  it('binds the indexed body of the rows in the palette family whose owner LUT loaded', () => {
    const family = vehicleOwnerFamily([vikingOxcart, vikingBigShip]);
    expect(family).toBe('human_ship01');
    expect(vehicleOwnerFamily([vikingOxcart, catapult])).toBeUndefined();

    const { stems, shadowByStem } = vehicleAtlasStems([vikingOxcart, vikingBigShip], family);
    expect([...stems].sort()).toEqual(['vehicles/cart/body.oxcart', 'vehicles/longship_large/body.indexed']);
    expect(shadowByStem.get('vehicles/longship_large/body.indexed')).toBe(
      'vehicles/longship_large/shadow.shadow',
    );

    const stem = 'vehicles/longship_large/body.indexed';
    const look = vehicleLook(vikingBigShip, new Set([stem]), drawable(stem, range(32)), family);
    expect(look).toMatchObject({ layer: stem, indexed: true });
    const baked = 'vehicles/longship_large/body.human_ship01';
    expect(vehicleLook(vikingBigShip, new Set([baked]), drawable(baked, range(32)))?.indexed).toBeUndefined();
    // A cart outside the family keeps its baked palette whatever LUT loaded.
    const cartStem = 'vehicles/cart/body.oxcart';
    const cart = vehicleLook(vikingOxcart, new Set([cartStem]), drawable(cartStem, CART_FRAMES), family);
    expect(cart).toMatchObject({ layer: cartStem });
    expect(cart?.indexed).toBeUndefined();
  });

  it('drops a loaded hull whose bobs the atlas lacks, and keeps the rest', () => {
    const stem = 'vehicles/longship_large/body.human_ship01';
    const look = vehicleLook(vikingBigShip, new Set([stem]), drawable(stem, range(32)));
    expect(look?.layer).toBe(stem);
    expect(look?.moving).toBeDefined();
    expect(look?.loadedMoving).toBeUndefined();
    expect(look?.movingByGood).toBeUndefined();
    expect(look?.mooredIdle).toBeDefined();
  });

  it('keys the binding by tribe with the base tribe as the fallback for a tribe with no rows', () => {
    const loaded = new Set(['vehicles/cart/body.oxcart', 'vehicles/cart/body.goods_bow']);
    const frames: DrawableFrames = new Map([
      ['vehicles/cart/body.oxcart', new Set(CART_FRAMES)],
      ['vehicles/cart/body.goods_bow', new Set(CART_FRAMES)],
    ]);
    const binding = buildVehicleBinding([vikingOxcart, byzantineOxcart, catapult], loaded, frames, VIKING);
    expect(binding?.fallbackTribe).toBe(VIKING);
    expect(
      Object.keys(binding?.byTribe ?? {})
        .map(Number)
        .sort(),
    ).toEqual([VIKING, BYZANTINE]);
    expect(
      Object.keys(binding?.byTribe[VIKING] ?? {})
        .map(Number)
        .sort(),
    ).toEqual([OXCART, CATAPULT]);
    // A type named as a ship rides the swell; the rest stand rigid.
    const afloat = buildVehicleBinding([vikingOxcart, catapult], loaded, frames, VIKING, {
      ships: new Set([OXCART]),
    });
    expect(afloat?.byTribe[VIKING]?.[OXCART]?.afloat).toBe(true);
    expect(afloat?.byTribe[VIKING]?.[CATAPULT]?.afloat).toBeUndefined();
  });

  it('lends the base tribe’s drive to a wait-only look over the same atlas, keeping its own wait', () => {
    const stem = 'vehicles/cart/body.oxcart';
    const binding = buildVehicleBinding(
      [vikingOxcart, byzantineOxcart],
      new Set([stem]),
      drawable(stem, CART_FRAMES),
      VIKING,
    );
    const byzantine = binding?.byTribe[BYZANTINE]?.[OXCART];
    expect(byzantine?.moving).toBe(binding?.byTribe[VIKING]?.[OXCART]?.moving);
    expect(byzantine?.idle).toEqual(
      vehicleLook(byzantineOxcart, new Set([stem]), drawable(stem, CART_FRAMES))?.idle,
    );
  });
});
