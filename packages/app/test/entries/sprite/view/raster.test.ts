import { BOB_TYPE_DOUBLE8BIT } from '@open-northland/formats/bmd/index';
import { describe, expect, it } from 'vitest';
import {
  boundsOf,
  emptyRaster,
  type PaintStyle,
  paintPicture,
} from '../../../../src/entries/sprite/view/raster.js';
import { picture } from '../support/library.js';

const palette = new Uint8Array(768);
palette.set([200, 100, 0], 1 * 3);
palette.set([0, 0, 255], 2 * 3);
const STYLE: PaintStyle = { palette, by: 'index', meaning: 'alpha', time: 255, opacity: 1, ghosts: false };

/** One row at the anchor: index 1 whole, index 2 half there, index 1 stored with nothing to show. */
const ROW = picture(BOB_TYPE_DOUBLE8BIT, 0, 0, 3, [
  [1, 255],
  [2, 128],
  [1, 0],
]);

function painted(style: Partial<PaintStyle>, times = 1): number[][] {
  const raster = emptyRaster({ x: 0, y: 0, width: 3, height: 1 });
  for (let i = 0; i < times; i++) paintPicture(raster, ROW, { ...STYLE, ...style });
  return [0, 4, 8].map((at) => [...raster.rgba.slice(at, at + 4)]);
}

describe('paintPicture', () => {
  it('lays alpha over what is there and leaves an alpha of 0 out', () => {
    expect(painted({})).toEqual([
      [200, 100, 0, 255],
      [0, 0, 255, 128],
      [0, 0, 0, 0],
    ]);
    expect(painted({}, 2)[1]).toEqual([0, 0, 255, 192]);
  });

  it('draws a build time whole once it has come', () => {
    expect(painted({ meaning: 'time', time: 128 }).map(([, , , alpha]) => alpha)).toEqual([0, 255, 255]);
  });

  it('draws what does not show faintly when asked', () => {
    const [, , hidden] = painted({ ghosts: true });
    expect(hidden?.[3]).toBeGreaterThan(0);
    expect(hidden?.[3]).toBeLessThan(128);
  });

  it('cuts a picture that reaches out of the raster', () => {
    const raster = emptyRaster({ x: 1, y: 0, width: 1, height: 1 });
    paintPicture(raster, ROW, STYLE);
    expect([...raster.rgba]).toEqual([0, 0, 255, 128]);
  });
});

describe('boundsOf', () => {
  it('holds every box with pixels and ignores empty ones', () => {
    const boxes = [
      { x: -2, y: 1, width: 3, height: 1 },
      { x: 4, y: -1, width: 1, height: 1 },
      { x: 90, y: 90, width: 0, height: 0 },
    ];
    expect(boundsOf(boxes)).toEqual({ x: -2, y: -1, width: 7, height: 3 });
    expect(boundsOf(boxes.slice(2))).toBeNull();
  });
});
