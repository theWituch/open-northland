import { loadServedBobAtlas } from '@open-northland/content/bob-atlases';
import { fetchImageData } from '@open-northland/content/net';
import { atlasImagePath } from '@open-northland/content/url';
import { type BobAtlasFrame, decodeAtlasFrames } from '@open-northland/data';
import { diag } from '@open-northland/platform/log';
import { EditablePageSource, indexAtlasFrames, lookupFrame, type SpriteAtlas } from '@open-northland/render';
import { deleteFrameEdit, loadStemEdits } from './edit-store.js';
import { FrameBuffer, TEXEL_BYTES } from './frame/buffer.js';

const RGBA = 4;
const GREEN = 1;

/**
 * The editor's loader, which fetches and builds Pixi pages, and so lives beside the assembly rather
 * than among the DOM- and Pixi-free parts. One indexed atlas stem as the editor holds it: the frames' geometry, the sheet's bytes as served
 * (`pristine`) and the copy it edits (`working`), each with a page of its own. Pages the content
 * loaders hand out are shared and memoized, so the editor never writes one of those.
 */
export interface EditableLayer {
  readonly stem: string;
  readonly atlas: SpriteAtlas;
  readonly working: EditablePageSource;
  readonly pristine: EditablePageSource;
  /** The working bytes of frame `bob`, or null for an absent or empty frame. */
  buffer(bob: number): FrameBuffer | null;
  /** The served bytes of frame `bob`, never written. */
  pristineBuffer(bob: number): FrameBuffer | null;
}

/**
 * Load `stem`'s indexed sheet (served as lossless WebP, so its index and coverage bytes read back
 * exactly) and apply the edits kept for it. Null when the stem or its sheet is not served; a stem
 * with an RGB palette of its own is no indexed human sheet and throws.
 */
export async function loadEditableLayer(stem: string): Promise<EditableLayer | null> {
  const served = await loadServedBobAtlas(stem);
  if (served === null) return null;
  const { sheet, geometry } = served;
  if (sheet.palette !== undefined) throw new Error(`sprite editor: ${stem} is not an indexed sheet`);
  const image = await fetchImageData(atlasImagePath(sheet.image));
  if (image === null) return null;
  if (image.width !== geometry.width || image.height !== geometry.height) {
    throw new Error(
      `sprite editor: ${stem} sheet is ${image.width}x${image.height}, not its manifest's size`,
    );
  }
  return editableLayerFrom(stem, {
    width: geometry.width,
    height: geometry.height,
    frames: decodeAtlasFrames(geometry),
    bytes: indexCoverageBytes(image),
  });
}

/** An indexed sheet as the editor reads it: its frames and {@link TEXEL_BYTES} a texel. */
export interface IndexedSheet {
  readonly width: number;
  readonly height: number;
  readonly frames: readonly BobAtlasFrame[];
  readonly bytes: Uint8Array;
}

/** `sheet` as `stem`'s editable layer, with the edits kept for that stem applied. */
export async function editableLayerFrom(stem: string, sheet: IndexedSheet): Promise<EditableLayer> {
  const { width, height } = sheet;
  if (sheet.bytes.length !== width * height * TEXEL_BYTES) {
    throw new Error(`sprite editor: ${stem} holds ${sheet.bytes.length} bytes for ${width}x${height}`);
  }
  const pristineBytes = sheet.bytes;
  const workingBytes = pristineBytes.slice();
  const atlas = indexAtlasFrames(width, height, sheet.frames);
  const buffers = new Map<number, FrameBuffer>();
  const pristineBuffers = new Map<number, FrameBuffer>();
  const bufferOf = (cache: Map<number, FrameBuffer>, bytes: Uint8Array, bob: number): FrameBuffer | null => {
    const held = cache.get(bob);
    if (held !== undefined) return held;
    const frame = lookupFrame(atlas, bob);
    if (frame === null) return null;
    const buffer = new FrameBuffer(bytes, width, frame);
    cache.set(bob, buffer);
    return buffer;
  };
  const layer: EditableLayer = {
    stem,
    atlas,
    working: new EditablePageSource(workingBytes, width, height),
    pristine: new EditablePageSource(pristineBytes, width, height),
    buffer: (bob) => bufferOf(buffers, workingBytes, bob),
    pristineBuffer: (bob) => bufferOf(pristineBuffers, pristineBytes, bob),
  };
  const kept = await loadStemEdits(stem).catch((err: unknown) => {
    diag.warn('sprite-editor', `kept edits of ${stem} could not be read; opening without them`, err);
    return { edits: [], unreadable: [] };
  });
  const dropped = [...kept.unreadable];
  for (const edit of kept.edits) {
    const buffer = layer.buffer(edit.bob);
    if (buffer !== null && buffer.width === edit.width && buffer.height === edit.height) {
      buffer.write(edit.bytes);
      buffer.takeDirty();
    } else {
      // The frame changed shape since the edit was made: it no longer applies.
      dropped.push(edit.bob);
    }
  }
  for (const bob of dropped) await deleteFrameEdit(stem, bob);
  return layer;
}

/** The sheet's red (palette index) and green (coverage) channels, two bytes a texel. */
function indexCoverageBytes(image: ImageData): Uint8Array {
  const texels = image.width * image.height;
  const out = new Uint8Array(texels * TEXEL_BYTES);
  for (let i = 0; i < texels; i++) {
    out[i * TEXEL_BYTES] = image.data[i * RGBA] ?? 0;
    out[i * TEXEL_BYTES + 1] = image.data[i * RGBA + GREEN] ?? 0;
  }
  return out;
}
