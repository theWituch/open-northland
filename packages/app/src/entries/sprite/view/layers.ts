import { BOB_TYPE_1BIT } from '@open-northland/formats/bmd/index';
import { buildTimeThreshold } from '@open-northland/render';
import type { LibraryDocument } from '../document/library-document.js';
import type { SecondByte } from '../document/picture.js';
import type { BuildStage, ClipFrame } from '../rules/clips.js';
import { LATEST_TIME } from './raster.js';

export type LayerRole = 'shadow' | 'body' | 'head';

/** One picture of what the canvas shows, bottom first. */
export interface FrameLayer {
  /** Stays the same over a clip's frames, so the layer picked for painting does. */
  readonly id: string;
  readonly label: string;
  readonly role: LayerRole;
  readonly library: LibraryDocument;
  readonly bob: number;
  readonly meaning: SecondByte;
  readonly stage?: BuildStage;
}

/** The open libraries a frame's pictures come from, and what the drawn library is in them. */
export interface LayerSources {
  readonly body: LibraryDocument;
  readonly bodyRole: LayerRole;
  readonly head: LibraryDocument | null;
  readonly shadow: LibraryDocument | null;
  meaningOf(library: LibraryDocument, bob: number): SecondByte;
}

/** Every picture that belongs to `frame`, the ones no progress shows at once included. */
export function layersOf(sources: LayerSources, frame: ClipFrame): FrameLayer[] {
  const { body, bodyRole, head, shadow } = sources;
  const layer = (
    id: string,
    label: string,
    role: LayerRole,
    library: LibraryDocument | null,
    bob: number | undefined,
    stage?: BuildStage,
  ): FrameLayer[] =>
    library === null || bob === undefined || !library.has(bob)
      ? []
      : [
          {
            id,
            label,
            role,
            library,
            bob,
            meaning: sources.meaningOf(library, bob),
            ...(stage === undefined ? {} : { stage }),
          },
        ];
  const stages = frame.stages ?? [];
  return [
    ...layer('shadow', 'shadow', 'shadow', shadow, frame.bob),
    ...stages.flatMap((stage, at) =>
      layer(`stage-${at}-shadow`, `stage ${at + 1} shadow`, 'shadow', shadow, stage.shadowBob, stage),
    ),
    ...layer('body', stages.length > 0 ? 'finished' : bodyRole, bodyRole, body, frame.bob),
    ...stages.flatMap((stage, at) =>
      layer(
        `stage-${at}`,
        `stage ${at + 1}, ${stage.fromPct}–${stage.toPct}%`,
        bodyRole,
        body,
        stage.bob,
        stage,
      ),
    ),
    ...layer('head', 'head', 'head', head, frame.head),
  ];
}

/** The build progress shown, 0 to 100; null shows the finished thing. */
export type Progress = number | null;

/**
 * The layers that draw at `progress`. A stage keeps drawing until every one above it has ended, as the
 * game stacks them; before the first window opens the earliest stage stands.
 */
export function layersAt(layers: readonly FrameLayer[], progress: Progress): readonly FrameLayer[] {
  const staged = layers.some(({ stage }) => stage !== undefined);
  if (!staged) return layers;
  if (progress === null) return layers.filter(({ stage }) => stage === undefined);
  const stages = layers.flatMap((layer) =>
    layer.stage === undefined || layer.role === 'shadow' ? [] : [layer.stage],
  );
  const standing = stages.filter((stage, at) => {
    const until = Math.max(...stages.slice(at).map(({ toPct }) => toPct));
    return progress >= stage.fromPct && progress <= until;
  });
  const earliest = stages.reduce((a, b) => (b.fromPct < a.fromPct ? b : a), stages[0] as BuildStage);
  const shown = standing.length > 0 ? standing : [earliest];
  return layers.filter(({ stage }) => stage !== undefined && shown.includes(stage));
}

/** The latest build time of `layer` that shows at `progress`. */
export function timeAt({ meaning, stage, role }: FrameLayer, progress: Progress): number {
  if (progress === null || meaning !== 'time' || role === 'shadow') return LATEST_TIME;
  return buildTimeThreshold(progress / 100, stage?.fromPct ?? 0, stage?.toPct ?? 100);
}

/** The build progress a pixel of `layer` with this time appears at. */
export function appearsAt({ stage }: FrameLayer, time: number): number {
  const from = stage?.fromPct ?? 0;
  const to = stage?.toPct ?? 100;
  return Math.round(from + ((to - from) * time) / LATEST_TIME);
}

/** Whether the layer draws as a flat shadow whatever palette is chosen. */
export function drawsShadow({ role, library, bob }: FrameLayer): boolean {
  return role === 'shadow' || library.picture(bob)?.type === BOB_TYPE_1BIT;
}
