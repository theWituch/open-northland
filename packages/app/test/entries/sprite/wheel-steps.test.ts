import { describe, expect, it } from 'vitest';
import { WheelSteps } from '../../../src/entries/sprite/wheel-steps.js';

const PIXEL = 0;
const LINE = 1;

describe('WheelSteps', () => {
  it('steps once per mouse notch whatever its size, in pixels or lines', () => {
    const w = new WheelSteps();
    expect(w.take({ deltaX: 0, deltaY: 125, deltaMode: PIXEL }, 0)).toBe(1);
    expect(w.take({ deltaX: 0, deltaY: 125, deltaMode: PIXEL }, 50)).toBe(1);
    expect(w.take({ deltaX: 0, deltaY: -3, deltaMode: LINE }, 100)).toBe(-1);
  });

  it('reads a sideways delta only where asked, as a Shift+wheel turns into one', () => {
    expect(new WheelSteps().take({ deltaX: 100, deltaY: 0, deltaMode: PIXEL }, 0, true)).toBe(1);
    expect(new WheelSteps().take({ deltaX: 100, deltaY: 0, deltaMode: PIXEL }, 0)).toBe(0);
  });

  it('adds a touchpad stream up to whole steps and drops a leftover after a pause', () => {
    const w = new WheelSteps();
    const steps = [20, 20, 20, 20, 20].map((d, i) =>
      w.take({ deltaX: 0, deltaY: d, deltaMode: PIXEL }, i * 16),
    );
    expect(steps).toEqual([0, 0, 1, 0, 1]);
    expect(w.take({ deltaX: 0, deltaY: 40, deltaMode: PIXEL }, 1000)).toBe(0);
  });
});
