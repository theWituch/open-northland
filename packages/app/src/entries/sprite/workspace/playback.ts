/** Playback holds each frame as long as the `?anim` gallery does: 8 frames of a 60 Hz display. */
const PLAY_FRAME_MS = (8 * 1000) / 60;
/** The speeds the keys step through; 1 is the gallery's. */
const PLAY_SPEEDS: readonly number[] = [0.25, 0.5, 1, 2, 4];

/** Which frame of a clip plays: while Space is held, or looped. */
export class Playback {
  private speedAt = PLAY_SPEEDS.indexOf(1);
  private startMs = 0;
  private held = false;
  private looping = false;

  get playing(): boolean {
    return this.held || this.looping;
  }

  get speed(): number {
    return PLAY_SPEEDS[this.speedAt] ?? 1;
  }

  setHeld(on: boolean, nowMs: number): void {
    if (on && !this.playing) this.startMs = nowMs;
    this.held = on;
  }

  toggleLoop(nowMs: number): void {
    this.looping = !this.looping;
    if (this.looping) this.startMs = nowMs;
  }

  /** The shown step stays put when the speed changes mid-play. */
  changeSpeed(step: number, nowMs: number): void {
    const at = this.stepAt(nowMs);
    this.speedAt = Math.min(PLAY_SPEEDS.length - 1, Math.max(0, this.speedAt + step));
    this.startMs = nowMs - at * this.frameMs;
  }

  /** Frames played since the start, 0 when still. */
  stepAt(nowMs: number): number {
    return this.playing ? Math.floor((nowMs - this.startMs) / this.frameMs) : 0;
  }

  private get frameMs(): number {
    return PLAY_FRAME_MS / this.speed;
  }
}
