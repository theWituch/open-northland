import type { LibraryDocument } from '../document/library-document.js';
import type { SecondByte } from '../document/picture.js';
import { type SpriteClip, wholeLibraryClip } from '../rules/clips.js';
import type { PackRules } from '../rules/pack-rules.js';
import { libraryKey, type SpriteUse } from '../rules/uses.js';
import type { LayerRole, LayerSources } from '../view/layers.js';
import type { LibraryShelf } from './library-shelf.js';

/** A library on the canvas, through one of its uses or frame by frame. */
export interface OpenSprite {
  /** The library the person opened: a use may show others around it. */
  readonly library: LibraryDocument;
  readonly uses: readonly SpriteUse[];
  /** Null shows the library's frames by id. */
  readonly use: SpriteUse | null;
  readonly clips: readonly SpriteClip[];
  readonly sources: LayerSources;
  /** The library drawn as the head, by its key. */
  readonly head: string | null;
  /** The layer the opened library draws, which painting starts in. */
  readonly layer: LayerRole;
  /** Companion libraries the rules name and the pack does not give. */
  readonly missing: readonly string[];
}

/** What a rule cannot say of a library's second byte, as the person set it. */
export type MeaningChoices = ReadonlyMap<string, SecondByte>;

/** Which use to show: one by its key, the frames by id (`null`), or the usual one. */
export type UseChoice = { readonly key: string | null } | 'usual';

export async function openSprite(
  shelf: LibraryShelf,
  rules: PackRules,
  uses: ReadonlyMap<string, readonly SpriteUse[]>,
  path: string,
  choice: UseChoice,
  head: string | null,
  meanings: MeaningChoices,
): Promise<OpenSprite> {
  const library = await shelf.library(path);
  const key = libraryKey(library.path);
  const own = uses.get(key) ?? [];
  const use = (choice === 'usual' ? own[0] : own.find((one) => one.key === choice.key)) ?? null;
  const role = roleIn(use ?? own[0] ?? null, key);
  const missing: string[] = [];
  const companion = async (wanted: string | undefined): Promise<LibraryDocument | null> => {
    if (wanted === undefined) return null;
    try {
      return await shelf.library(wanted);
    } catch (err) {
      missing.push(`${wanted}: ${err instanceof Error ? err.message : String(err)}`);
      return null;
    }
  };
  const meaningOf = (from: LibraryDocument, bob: number): SecondByte =>
    meanings.get(libraryKey(from.path)) ?? ruledMeaning(rules, libraryKey(from.path), bob);
  if (use === null) {
    const sources = { body: library, bodyRole: role, head: null, shadow: null, meaningOf };
    return {
      library,
      uses: own,
      use,
      clips: [wholeLibraryClip(library)],
      sources,
      head: null,
      layer: 'body',
      missing,
    };
  }
  const headKey = use.heads.includes(key)
    ? key
    : (use.heads.find((one) => one === head) ?? use.heads[0] ?? null);
  const [body, headLibrary, shadow] = await Promise.all([
    shelf.library(use.body),
    companion(headKey ?? undefined),
    companion(use.shadow),
  ]);
  const clips = use.clips({ body, head: headLibrary });
  return {
    library,
    uses: own,
    use,
    // Some records name no frame of the library they bind.
    clips: clips.length > 0 ? clips : [wholeLibraryClip(body)],
    sources: { body, bodyRole: 'body', head: headLibrary, shadow, meaningOf },
    head: headLibrary === null ? null : headKey,
    layer: role,
    missing,
  };
}

function roleIn(use: SpriteUse | null, key: string): LayerRole {
  if (use === null || use.body === key) return 'body';
  return use.heads.includes(key) ? 'head' : 'shadow';
}

/** Houses rise by their second byte, except the frames a landscape record draws; elsewhere it is alpha. */
function ruledMeaning({ bindings }: PackRules, key: string, bob: number): SecondByte {
  const rises = bindings.buildTimeBmds.has(key) && bindings.coverageBobs.get(key)?.has(bob) !== true;
  return rises ? 'time' : 'alpha';
}

/** Where in its clips a sprite shows. */
export interface FramePlace {
  readonly clip: number;
  readonly dir: number;
  readonly frame: number;
}

export function stripAt(
  clips: readonly SpriteClip[],
  { clip, dir }: FramePlace,
): SpriteClip['strips'][number] {
  return clips[clip]?.strips[dir] ?? [];
}

/** `place` brought into the ranges of `clips`; `bob` names the frame when the strip has it. */
export function placeIn(clips: readonly SpriteClip[], place: FramePlace, bob?: number): FramePlace {
  const clip = clamp(place.clip, clips.length);
  const dir = clamp(place.dir, clips[clip]?.strips.length ?? 0);
  const strip = stripAt(clips, { clip, dir, frame: 0 });
  const at = bob === undefined ? -1 : strip.findIndex((frame) => frame.bob === bob);
  return { clip, dir, frame: at >= 0 ? at : clamp(place.frame, strip.length) };
}

const clamp = (value: number, length: number): number =>
  Math.min(Math.max(0, value), Math.max(0, length - 1));
