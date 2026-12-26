import type { Figure } from '@open-northland/formats/figures';
import type { LayerPictures } from '../document/layer-pictures.js';
import type { SecondByte } from '../document/picture.js';
import { everyClip, type SpriteClip } from '../rules/clips.js';
import type { PackRules } from '../rules/pack-rules.js';
import type { SpriteUse } from '../rules/uses.js';
import type { LayerSources } from '../view/layers.js';
import type { LayerShelf } from './layer-shelf.js';

/** A figure on the canvas, through one of its uses or clip by clip. */
export interface OpenSprite {
  readonly figure: Figure<string>;
  readonly uses: readonly SpriteUse[];
  /** Null shows the figure's own clips. */
  readonly use: SpriteUse | null;
  readonly clips: readonly SpriteClip[];
  readonly sources: LayerSources;
  /** The layers it may wear as a head. */
  readonly heads: readonly string[];
  /** The one it wears. */
  readonly head: string | null;
  /** Layers the rules name and the figure does not have, or whose files do not open. */
  readonly missing: readonly string[];
}

/** What a rule cannot say of a figure's second byte, as the person set it, by the layer's path. */
export type MeaningChoices = ReadonlyMap<string, SecondByte>;

/** Which use to show: one by its key, the figure's own clips (`null`), or the usual use. */
export type UseChoice = { readonly key: string | null } | 'usual';

export async function openSprite(
  shelf: LayerShelf,
  rules: PackRules,
  figure: Figure<string>,
  uses: readonly SpriteUse[],
  choice: UseChoice,
  wantedHead: string | null,
  meanings: MeaningChoices,
): Promise<OpenSprite> {
  const use = (choice === 'usual' ? uses[0] : uses.find((one) => one.key === choice.key)) ?? null;
  const missing: string[] = [];
  const companion = async (layer: string | undefined): Promise<LayerPictures | null> => {
    if (layer === undefined) return null;
    try {
      return await shelf.layer(figure, layer);
    } catch (err) {
      missing.push(err instanceof Error ? err.message : String(err));
      return null;
    }
  };
  const heads = use?.heads ?? figure.layers.filter((layer) => layer.startsWith('head_'));
  const headLayer = heads.find((one) => one === wantedHead) ?? heads[0];
  const castsShadow = figure.layers.includes('shadow') && use?.shadow !== false;
  const [body, head, shadow] = await Promise.all([
    shelf.layer(figure, 'body'),
    companion(headLayer),
    companion(castsShadow ? 'shadow' : undefined),
  ]);
  const clips = use?.clips?.({ body, head }) ?? [];
  return {
    figure,
    uses,
    use,
    // Some records name no frame of the figure they draw.
    clips: clips.length > 0 ? clips : everyClip(figure),
    sources: {
      body,
      head,
      shadow,
      meaningOf: ({ path }, bob) => meanings.get(path) ?? ruledMeaning(rules, path, bob),
    },
    heads,
    head: head?.layer ?? null,
    missing,
  };
}

/** Houses rise by their second byte, except the frames a landscape record draws; elsewhere it is alpha. */
function ruledMeaning({ bindings }: PackRules, path: string, bob: number): SecondByte {
  const rises = bindings.buildTimeBmds.has(path) && bindings.coverageBobs.get(path)?.has(bob) !== true;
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
