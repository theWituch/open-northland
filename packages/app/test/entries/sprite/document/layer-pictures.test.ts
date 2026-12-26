import { expect, it } from 'vitest';
import { movedPicture } from '../../../../src/entries/sprite/document/picture.js';
import { DOUBLE, layerOf, PLAIN } from '../support/clip.js';

it('numbers the frames of its clips one after another and changes the file a frame lies in', () => {
  const layer = layerOf({ stand: [PLAIN], turn: null, walk: [PLAIN, DOUBLE] });
  expect([0, 1, 3, 4].map((bob) => layer.placeOf(bob))).toEqual([
    { clip: 'stand', frame: 0 },
    { clip: 'turn', frame: 0 },
    { clip: 'walk', frame: 1 },
    null,
  ]);
  expect([layer.bobAt({ clip: 'walk', frame: 1 }), layer.bobAt({ clip: 'walk', frame: 2 })]).toEqual([
    3,
    null,
  ]);
  expect([0, 1, 2].map((bob) => layer.has(bob))).toEqual([true, false, true]);

  layer.put(3, movedPicture(DOUBLE, 1, 0));
  expect(layer.changedBobs).toEqual([3]);
  expect(layer.files.map((file) => file.changedFrames)).toEqual([[], [1]]);
});
