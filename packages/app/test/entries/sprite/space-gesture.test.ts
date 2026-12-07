import { describe, expect, it } from 'vitest';
import { SPACE_HOLD_MS, SpaceGesture } from '../../../src/entries/sprite/space-gesture.js';

describe('SpaceGesture', () => {
  it('toggles the view when a press is released before the hold threshold', () => {
    const g = new SpaceGesture();
    g.keyDown(0, false);
    expect(g.tick(SPACE_HOLD_MS - 1)).toBeNull();
    expect(g.keyUp(SPACE_HOLD_MS - 1)).toBe('toggle-view');
    expect(g.playing).toBe(false);
  });

  it('plays once the press is held past the threshold and stops on release without toggling', () => {
    const g = new SpaceGesture();
    g.keyDown(0, false);
    expect(g.tick(SPACE_HOLD_MS)).toBe('play-start');
    expect(g.playing).toBe(true);
    expect(g.tick(SPACE_HOLD_MS + 500)).toBeNull();
    expect(g.keyUp(SPACE_HOLD_MS + 500)).toBe('play-stop');
    expect(g.playing).toBe(false);
  });

  it('ignores key repeat, so a held key neither restarts the press nor toggles', () => {
    const g = new SpaceGesture();
    g.keyDown(0, false);
    g.keyDown(SPACE_HOLD_MS - 10, true);
    expect(g.tick(SPACE_HOLD_MS)).toBe('play-start');
    g.keyDown(SPACE_HOLD_MS + 30, true);
    expect(g.playing).toBe(true);
  });

  it('treats a window blur as a release', () => {
    const tap = new SpaceGesture();
    tap.keyDown(0, false);
    expect(tap.blur(50)).toBe('toggle-view');
    const hold = new SpaceGesture();
    hold.keyDown(0, false);
    hold.tick(SPACE_HOLD_MS);
    expect(hold.blur(SPACE_HOLD_MS + 1)).toBe('play-stop');
    expect(hold.keyUp(SPACE_HOLD_MS + 2)).toBeNull();
  });
});
