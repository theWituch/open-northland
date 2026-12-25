import type { UseChoice } from './open-sprite.js';

/** What the address names: a library, the way it shows and the frame. */
export interface SpriteTarget {
  readonly library: string;
  readonly use: UseChoice;
  readonly head: string | null;
  readonly clip: number;
  readonly dir: number;
  /** The shown body's bob id. */
  readonly bob: number | undefined;
  readonly palette: string | null;
}

/** The `as` of a library shown frame by frame. */
const BY_ID = 'id';

/** The address's target, or null when it names no library. */
export function parseTarget(params: URLSearchParams): SpriteTarget | null {
  const library = params.get('lib');
  if (library === null || library === '') return null;
  const use = params.get('as');
  return {
    library,
    use: use === null ? 'usual' : { key: use === BY_ID ? null : use },
    head: params.get('head'),
    clip: count(params.get('clip')) ?? 0,
    dir: count(params.get('dir')) ?? 0,
    bob: count(params.get('bob')),
    palette: params.get('pal'),
  };
}

/** The search string that opens `target` again. */
export function targetSearch({ library, use, head, clip, dir, bob, palette }: SpriteTarget): string {
  const params = new URLSearchParams({ lib: library });
  if (use !== 'usual') params.set('as', use.key ?? BY_ID);
  if (head !== null) params.set('head', head);
  params.set('clip', String(clip));
  params.set('dir', String(dir));
  if (bob !== undefined) params.set('bob', String(bob));
  if (palette !== null) params.set('pal', palette);
  // Slashes read better than %2F, and a query may hold them.
  return `?sprite&${params.toString().replaceAll('%2F', '/')}`;
}

function count(raw: string | null): number | undefined {
  return raw !== null && /^\d+$/.test(raw) ? Number(raw) : undefined;
}
