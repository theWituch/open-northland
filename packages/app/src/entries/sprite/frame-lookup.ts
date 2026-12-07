import type { EditorFrame, EditorFrameLayer, GalleryClip } from '@open-northland/render';
import type { EditableLayer } from './editable-layer.js';
import type { FrameBuffer } from './frame/buffer.js';
import type { EditLayer } from './panel/toolbar.js';
import { frameBobs, type SpriteSelection } from './selection.js';

/** The edited character's atlases: a body, and a head unless the body has it baked in. */
export interface EditorLayers {
  readonly body: EditableLayer;
  readonly head: EditableLayer | null;
}

/** A frame's body and head bob ids. */
export interface FrameBobs {
  readonly body: number;
  readonly head: number;
}

export function layerOf(layers: EditorLayers, which: EditLayer): EditableLayer | null {
  return which === 'body' ? layers.body : layers.head;
}

/** The bobs `offset` frames along the selected facing's strip from the selected frame. */
export function shownBobs(
  clips: readonly GalleryClip[],
  selection: SpriteSelection,
  offset = 0,
): FrameBobs | null {
  const clip = clips[selection.clip];
  return clip === undefined ? null : frameBobs(clip, selection.dir, selection.frame + offset);
}

/** The frame to draw: the working pages, or the served ones while `unedited` shows. */
export function composeFrame(layers: EditorLayers, bobs: FrameBobs | null, unedited: boolean): EditorFrame {
  if (bobs === null) return {};
  const layerFrame = (layer: EditableLayer | null, bob: number): EditorFrameLayer | undefined => {
    const frame = layer?.atlas.frames.get(bob);
    if (layer === null || frame === undefined || frame.width === 0 || frame.height === 0) return undefined;
    return { page: unedited ? layer.pristine : layer.working, frame };
  };
  const body = layerFrame(layers.body, bobs.body);
  const head = layerFrame(layers.head, bobs.head);
  return { ...(body !== undefined ? { body } : {}), ...(head !== undefined ? { head } : {}) };
}

/** A layer's texel under a native position from the feet anchor, in frame-local coordinates. */
export interface LayerTexel {
  readonly which: EditLayer;
  readonly layer: EditableLayer;
  readonly bob: number;
  readonly buffer: FrameBuffer;
  readonly x: number;
  readonly y: number;
}

/** `which` layer's texel at native `(x, y)`, inside its frame's rectangle or not. */
export function layerTexel(
  layers: EditorLayers,
  which: EditLayer,
  bobs: FrameBobs | null,
  at: { readonly x: number; readonly y: number },
  unedited = false,
): LayerTexel | null {
  const layer = layerOf(layers, which);
  if (layer === null || bobs === null) return null;
  const bob = which === 'body' ? bobs.body : bobs.head;
  const frame = layer.atlas.frames.get(bob);
  const buffer = unedited ? layer.pristineBuffer(bob) : layer.buffer(bob);
  if (frame === undefined || buffer === null) return null;
  return { which, layer, bob, buffer, x: at.x - frame.offsetX, y: at.y - frame.offsetY };
}

/** The covered texel drawn on top at native `(x, y)`: the head over the body. */
export function topTexel(
  layers: EditorLayers,
  bobs: FrameBobs | null,
  at: { readonly x: number; readonly y: number },
  unedited: boolean,
): LayerTexel | null {
  for (const which of ['head', 'body'] as const) {
    const texel = layerTexel(layers, which, bobs, at, unedited);
    if (texel === null) continue;
    const { buffer, x, y } = texel;
    if (buffer.contains(x, y) && buffer.coverage(x, y) > 0) return texel;
  }
  return null;
}
