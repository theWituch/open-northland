import type { ClipPlace } from '../document/layer-pictures.js';
import type { UseChoice } from './open-sprite.js';

/** What the address names: a figure, the way it shows and the frame. */
export interface SpriteTarget {
  /** The figure's folder below `sprites/`. */
  readonly figure: string;
  readonly use: UseChoice;
  /** The layer worn as the head; null for the usual one. */
  readonly head: string | null;
  readonly clip: number;
  readonly dir: number;
  /** The shown frame of the body, by the clip it lies in. */
  readonly at: ClipPlace | undefined;
  readonly palette: string | null;
}

/** The `as` of a figure shown clip by clip. */
const OWN_CLIPS = 'clips';

/** The address's target, or null when it names no figure. */
export function parseTarget(params: URLSearchParams): SpriteTarget | null {
  const figure = params.get('figure');
  if (figure === null || figure === '') return null;
  const use = params.get('as');
  return {
    figure,
    use: use === null ? 'usual' : { key: use === OWN_CLIPS ? null : use },
    head: params.get('head'),
    clip: count(params.get('clip')) ?? 0,
    dir: count(params.get('dir')) ?? 0,
    at: placeOf(params.get('frame')),
    palette: params.get('pal'),
  };
}

/** The search string that opens `target` again. */
export function targetSearch({ figure, use, head, clip, dir, at, palette }: SpriteTarget): string {
  const params = new URLSearchParams({ figure });
  if (use !== 'usual') params.set('as', use.key ?? OWN_CLIPS);
  if (head !== null) params.set('head', head);
  params.set('clip', String(clip));
  params.set('dir', String(dir));
  if (at !== undefined) params.set('frame', `${at.clip}:${at.frame}`);
  if (palette !== null) params.set('pal', palette);
  // Slashes and colons read better than %2F and %3A, and a query may hold them.
  return `?sprite&${params.toString().replaceAll('%2F', '/').replaceAll('%3A', ':')}`;
}

function placeOf(raw: string | null): ClipPlace | undefined {
  const [, clip, frame] = /^(.+):(\d+)$/.exec(raw ?? '') ?? [];
  return clip === undefined ? undefined : { clip, frame: Number(frame) };
}

function count(raw: string | null): number | undefined {
  return raw !== null && /^\d+$/.test(raw) ? Number(raw) : undefined;
}
