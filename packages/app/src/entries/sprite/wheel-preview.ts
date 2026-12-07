/** What a modifier-held wheel previews: the frame under Shift, the player colour under Ctrl. */
export type PreviewChannel = 'frame' | 'player';

/** The modifiers (`KeyboardEvent.key`) whose release ends each channel's preview. */
const RELEASE_KEYS: Readonly<Record<PreviewChannel, readonly string[]>> = {
  frame: ['Shift'],
  player: ['Control', 'Meta'],
};

/**
 * Wheel changes made while a modifier is held are a preview: releasing the modifier returns each
 * changed value to where the hold started, unless {@link keep} ran during the hold.
 */
export class WheelPreview {
  private readonly origins = new Map<PreviewChannel, number>();

  /** Note `current` as the value to return to; only the hold's first change counts. */
  begin(channel: PreviewChannel, current: number): void {
    if (!this.origins.has(channel)) this.origins.set(channel, current);
  }

  get active(): boolean {
    return this.origins.size > 0;
  }

  /** Keep every previewed change; false when nothing was previewed. */
  keep(): boolean {
    const had = this.active;
    this.origins.clear();
    return had;
  }

  /** The values to restore for the previews `key`'s release ends; null ends them all. */
  release(key: string | null): { readonly channel: PreviewChannel; readonly origin: number }[] {
    const ended: { channel: PreviewChannel; origin: number }[] = [];
    for (const [channel, origin] of this.origins) {
      if (key !== null && !RELEASE_KEYS[channel].includes(key)) continue;
      this.origins.delete(channel);
      ended.push({ channel, origin });
    }
    return ended;
  }
}
