import { describe, expect, it } from 'vitest';
import { WheelPreview } from '../../../src/entries/sprite/wheel-preview.js';

describe('WheelPreview', () => {
  it("returns a channel to where its hold began when that channel's modifier is released", () => {
    const p = new WheelPreview();
    p.begin('frame', 3);
    p.begin('frame', 4);
    p.begin('player', 0);
    expect(p.release('Control')).toEqual([{ channel: 'player', origin: 0 }]);
    expect(p.release('Shift')).toEqual([{ channel: 'frame', origin: 3 }]);
    expect(p.active).toBe(false);
  });

  it('restores nothing once the hold is kept, and ends every channel on a blur', () => {
    const p = new WheelPreview();
    p.begin('frame', 3);
    expect(p.keep()).toBe(true);
    expect(p.release('Shift')).toEqual([]);
    expect(p.keep()).toBe(false);
    p.begin('player', 2);
    expect(p.release(null)).toEqual([{ channel: 'player', origin: 2 }]);
  });
});
