import { expect, it } from 'vitest';
import { Playback } from '../../../../src/entries/sprite/workspace/playback.js';

it('keeps the shown step when the speed changes and stands still when stopped', () => {
  const playback = new Playback();
  playback.toggleLoop(1000);
  expect(playback.stepAt(1000 + 5 * 134)).toBe(5);
  playback.changeSpeed(1, 1000 + 5 * 134);
  expect(playback.speed).toBe(2);
  expect(playback.stepAt(1000 + 5 * 134)).toBe(5);
  playback.toggleLoop(5000);
  expect(playback.stepAt(9000)).toBe(0);
});
