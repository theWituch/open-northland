/** `WheelEvent.deltaMode` values: pixels, lines, pages. */
const DOM_DELTA_LINE = 1;
const DOM_DELTA_PAGE = 2;
/** Screen px a line or page of wheel delta stands for (Firefox reports a notch as 3 lines). */
const LINE_PX = 33;
const PAGE_PX = 400;
/** A delta this large in one event is a mouse notch: it steps once, or more for a merged notch. */
const NOTCH_MIN_PX = 50;
const NOTCH_PX = 100;
/** A touchpad's small deltas add up to one step per this many px. */
const SMOOTH_STEP_PX = 50;
/** A pause this long drops a touchpad's leftover delta. */
const IDLE_MS = 200;

/**
 * Turns wheel events into whole steps (positive for wheel down or right), so a mouse notch is one step
 * and a touchpad's stream of small deltas does not race through the values.
 */
export class WheelSteps {
  private pending = 0;
  private lastMs = Number.NEGATIVE_INFINITY;

  /** `horizontal` also reads a sideways delta, which Chrome on Windows turns a Shift+wheel into. */
  take(
    event: Pick<WheelEvent, 'deltaX' | 'deltaY' | 'deltaMode'>,
    nowMs: number,
    horizontal = false,
  ): number {
    const raw = event.deltaY !== 0 || !horizontal ? event.deltaY : event.deltaX;
    const px =
      event.deltaMode === DOM_DELTA_LINE
        ? raw * LINE_PX
        : event.deltaMode === DOM_DELTA_PAGE
          ? raw * PAGE_PX
          : raw;
    if (nowMs - this.lastMs > IDLE_MS) this.pending = 0;
    this.lastMs = nowMs;
    if (Math.abs(px) >= NOTCH_MIN_PX) {
      this.pending = 0;
      return Math.sign(px) * Math.max(1, Math.round(Math.abs(px) / NOTCH_PX));
    }
    this.pending += px;
    const steps = Math.trunc(this.pending / SMOOTH_STEP_PX);
    this.pending -= steps * SMOOTH_STEP_PX;
    return steps;
  }
}
