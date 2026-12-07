/**
 * The Space gesture of the sprite editor (docs/tickets/sprite-editor/README.md, shared decisions): a
 * tap toggles the view on release; a hold past {@link SPACE_HOLD_MS} plays the animation until
 * release. Key repeat is ignored and a window blur counts as a release.
 */

/** A press released sooner than this is a tap. */
export const SPACE_HOLD_MS = 200;

export type SpaceEffect = 'toggle-view' | 'play-start' | 'play-stop';

type SpaceState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'pressed'; readonly since: number }
  | { readonly kind: 'playing' };

export class SpaceGesture {
  private state: SpaceState = { kind: 'idle' };

  constructor(private readonly holdMs = SPACE_HOLD_MS) {}

  get playing(): boolean {
    return this.state.kind === 'playing';
  }

  keyDown(nowMs: number, repeat: boolean): SpaceEffect | null {
    if (repeat || this.state.kind !== 'idle') return null;
    this.state = { kind: 'pressed', since: nowMs };
    return null;
  }

  /** Called every frame: a press held past the threshold starts playing. */
  tick(nowMs: number): SpaceEffect | null {
    if (this.state.kind !== 'pressed' || nowMs - this.state.since < this.holdMs) return null;
    this.state = { kind: 'playing' };
    return 'play-start';
  }

  keyUp(nowMs: number): SpaceEffect | null {
    const state = this.state;
    this.state = { kind: 'idle' };
    if (state.kind === 'playing') return 'play-stop';
    if (state.kind !== 'pressed') return null;
    // A hold no frame ticked through still played nothing: it ends without toggling.
    return nowMs - state.since < this.holdMs ? 'toggle-view' : null;
  }

  blur(nowMs: number): SpaceEffect | null {
    return this.keyUp(nowMs);
  }
}
