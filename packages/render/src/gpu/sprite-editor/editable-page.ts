import {
  BufferImageSource,
  ExtensionType,
  extensions,
  type GLTextureUploader,
  glUploadBufferImageResource,
} from 'pixi.js';
import { markIndexedSource } from '../pixel-art/registry.js';

const UPLOAD_METHOD = 'sprite-editor-page';
/** Bytes per texel: palette index, coverage. */
export const EDITABLE_PAGE_BYTES = 2;
/** WebGL's default row alignment; an RG8 row of odd width is not a multiple of it. */
const DEFAULT_UNPACK_ALIGNMENT = 4;
const WEBGL2 = 2;

/**
 * An indexed atlas page the sprite editor owns and writes: palette index then coverage, two bytes a
 * texel, uploaded as RG8. An upload after {@link markWritten} to a texture the GPU already holds copies
 * the rectangles written since the last upload instead of the whole page.
 */
export class EditablePageSource extends BufferImageSource {
  /** The union of the rectangles written since the last upload, or null for none. */
  private dirty: { x0: number; y0: number; x1: number; y1: number } | null = null;

  constructor(
    readonly pixels: Uint8Array,
    width: number,
    height: number,
  ) {
    super({
      resource: pixels,
      width,
      height,
      format: 'rg8unorm',
      scaleMode: 'nearest',
      // An RG page has no alpha to premultiply: uploaded as stored, as the served indexed pages are.
      alphaMode: 'premultiplied-alpha',
    });
    if (pixels.length !== width * height * EDITABLE_PAGE_BYTES) {
      throw new Error(`sprite editor page: ${pixels.length} bytes for ${width}x${height}`);
    }
    this.uploadMethodId = UPLOAD_METHOD;
    this.autoGarbageCollect = false;
    markIndexedSource(this);
  }

  /** Queue the page rectangle `(x, y, width, height)` for the next upload. */
  markWritten(x: number, y: number, width: number, height: number): void {
    const d = this.dirty;
    if (d === null) this.dirty = { x0: x, y0: y, x1: x + width, y1: y + height };
    else {
      d.x0 = Math.min(d.x0, x);
      d.y0 = Math.min(d.y0, y);
      d.x1 = Math.max(d.x1, x + width);
      d.y1 = Math.max(d.y1, y + height);
    }
    this.update();
  }

  /** The queued rectangle, cleared: the uploader's one read. */
  takeWritten(): { x0: number; y0: number; x1: number; y1: number } | null {
    const d = this.dirty;
    this.dirty = null;
    return d;
  }
}

const EDITABLE_PAGE_UPLOADER: GLTextureUploader = {
  id: UPLOAD_METHOD,
  upload(source, glTexture, gl, webGLVersion, targetOverride, forceAllocation) {
    const written = source instanceof EditablePageSource ? source.takeWritten() : null;
    const allocated = glTexture.width === source.pixelWidth && glTexture.height === source.pixelHeight;
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    try {
      if (
        !(source instanceof EditablePageSource) ||
        written === null ||
        !allocated ||
        webGLVersion !== WEBGL2 ||
        forceAllocation === true
      ) {
        glUploadBufferImageResource.upload(
          source,
          glTexture,
          gl,
          webGLVersion,
          targetOverride,
          forceAllocation,
        );
        return;
      }
      const gl2 = gl as WebGL2RenderingContext;
      const width = written.x1 - written.x0;
      const height = written.y1 - written.y0;
      gl2.pixelStorei(gl2.UNPACK_ROW_LENGTH, source.pixelWidth);
      gl2.pixelStorei(gl2.UNPACK_SKIP_PIXELS, written.x0);
      gl2.pixelStorei(gl2.UNPACK_SKIP_ROWS, written.y0);
      gl2.texSubImage2D(
        targetOverride ?? glTexture.target,
        0,
        written.x0,
        written.y0,
        width,
        height,
        glTexture.format,
        glTexture.type,
        source.pixels,
      );
      gl2.pixelStorei(gl2.UNPACK_ROW_LENGTH, 0);
      gl2.pixelStorei(gl2.UNPACK_SKIP_PIXELS, 0);
      gl2.pixelStorei(gl2.UNPACK_SKIP_ROWS, 0);
    } finally {
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, DEFAULT_UNPACK_ALIGNMENT);
    }
  },
};

let uploaderRegistered = false;

/** Teach WebGL renderers the editable page upload; a renderer copies its uploaders when it is built,
 *  so this runs before the editor's app is created. */
export function registerEditablePageUploader(): void {
  if (uploaderRegistered) return;
  uploaderRegistered = true;
  extensions.add({
    type: ExtensionType.TextureUploaderWebGL,
    name: UPLOAD_METHOD,
    ref: EDITABLE_PAGE_UPLOADER,
  });
}
