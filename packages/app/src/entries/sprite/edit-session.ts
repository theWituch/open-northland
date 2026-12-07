import { type FrameBuffer, type PageRect, sameBytes } from './frame/buffer.js';
import { EditHistory, type FrameChange, type HistoryEntry } from './frame/history.js';
import { applyTool, type BandShade, lineTexels, recolourBand, type ToolId } from './frame/tools.js';

/** The frames of one atlas stem: the copy being edited and the served one. */
export interface LayerFrames {
  readonly stem: string;
  buffer(bob: number): FrameBuffer | null;
  pristineBuffer(bob: number): FrameBuffer | null;
}

/** Where a committed frame goes: its bytes, or null once it matches the served frame again. */
export type PersistFrame = (stem: string, bob: number, bytes: Uint8Array | null) => void;

interface Stroke {
  readonly layer: LayerFrames;
  readonly bob: number;
  readonly buffer: FrameBuffer;
  readonly before: Uint8Array;
  /** Texels this stroke has applied its tool to (`y * width + x`): a shade step lands once a stroke. */
  readonly visited: Set<number>;
  lastX: number;
  lastY: number;
}

/**
 * The edits of one editor page: strokes on a frame of a layer, whole-frame operations, undo and redo,
 * each committed change handed to `persist`. Frame-local texel coordinates throughout.
 */
export class EditSession {
  readonly history = new EditHistory();
  private stroke: Stroke | null = null;
  /** Buffers written since the last {@link takeWritten}, by stem. */
  private readonly written = new Map<FrameBuffer, string>();
  private readonly byStem: ReadonlyMap<string, LayerFrames>;

  constructor(
    layers: readonly LayerFrames[],
    private readonly persist: PersistFrame,
  ) {
    this.byStem = new Map(layers.map((l) => [l.stem, l]));
  }

  get stroking(): boolean {
    return this.stroke !== null;
  }

  /** Start a stroke on `layer`'s frame `bob` at `(x, y)`; false when the frame is absent. */
  beginStroke(
    layer: LayerFrames,
    bob: number,
    x: number,
    y: number,
    tool: ToolId,
    brush: BandShade,
  ): boolean {
    this.endStroke();
    const buffer = layer.buffer(bob);
    if (buffer === null) return false;
    const stroke: Stroke = {
      layer,
      bob,
      buffer,
      before: buffer.read(),
      visited: new Set(),
      lastX: x,
      lastY: y,
    };
    this.stroke = stroke;
    this.paint(stroke, x, y, tool, brush);
    return true;
  }

  /** Continue the stroke to `(x, y)`, painting every texel on the way. */
  strokeTo(x: number, y: number, tool: ToolId, brush: BandShade): void {
    const stroke = this.stroke;
    if (stroke === null) return;
    lineTexels(stroke.lastX, stroke.lastY, x, y, (tx, ty) => this.paint(stroke, tx, ty, tool, brush));
    stroke.lastX = x;
    stroke.lastY = y;
  }

  endStroke(): void {
    const stroke = this.stroke;
    if (stroke === null) return;
    this.stroke = null;
    this.commit(stroke.layer, stroke.bob, stroke.buffer, stroke.before);
  }

  /** Move every texel of band `from` in each of `bobs` to band `to`, as one undo step. */
  recolourBand(layer: LayerFrames, bobs: readonly number[], from: number, to: number): void {
    this.endStroke();
    const changes: FrameChange[] = [];
    for (const bob of new Set(bobs)) {
      const buffer = layer.buffer(bob);
      if (buffer === null) continue;
      const before = buffer.read();
      if (!recolourBand(buffer, from, to)) continue;
      this.noteWritten(buffer, layer.stem);
      changes.push(this.persistChange(layer, bob, buffer, before));
    }
    if (changes.length > 0) this.history.push(changes);
  }

  /** Put the served frames back, all of them one undo step. */
  resetFrames(frames: readonly { readonly layer: LayerFrames; readonly bob: number }[]): void {
    this.endStroke();
    const changes: FrameChange[] = [];
    for (const { layer, bob } of frames) {
      const buffer = layer.buffer(bob);
      const pristine = layer.pristineBuffer(bob);
      if (buffer === null || pristine === null) continue;
      const before = buffer.read();
      const served = pristine.read();
      if (sameBytes(before, served)) continue;
      buffer.write(served);
      this.noteWritten(buffer, layer.stem);
      changes.push(this.persistChange(layer, bob, buffer, before));
    }
    if (changes.length > 0) this.history.push(changes);
  }

  undo(): void {
    this.endStroke();
    this.restore(this.history.undo(), 'before');
  }

  redo(): void {
    this.endStroke();
    this.restore(this.history.redo(), 'after');
  }

  /** The page rectangles written since the last call, by stem. */
  takeWritten(): { readonly stem: string; readonly rect: PageRect }[] {
    const out: { stem: string; rect: PageRect }[] = [];
    for (const [buffer, stem] of this.written) {
      const rect = buffer.takeDirty();
      if (rect !== null) out.push({ stem, rect });
    }
    this.written.clear();
    return out;
  }

  private paint(stroke: Stroke, x: number, y: number, tool: ToolId, brush: BandShade): void {
    const { buffer, visited } = stroke;
    if (!buffer.contains(x, y)) return;
    const key = y * buffer.width + x;
    if (visited.has(key)) return;
    visited.add(key);
    if (applyTool(buffer, tool, x, y, brush)) this.noteWritten(buffer, stroke.layer.stem);
  }

  private noteWritten(buffer: FrameBuffer, stem: string): void {
    this.written.set(buffer, stem);
  }

  private commit(layer: LayerFrames, bob: number, buffer: FrameBuffer, before: Uint8Array): void {
    if (sameBytes(before, buffer.read())) return;
    this.history.push([this.persistChange(layer, bob, buffer, before)]);
  }

  private persistChange(
    layer: LayerFrames,
    bob: number,
    buffer: FrameBuffer,
    before: Uint8Array,
  ): FrameChange {
    const after = buffer.read();
    this.persistFrame(layer, bob, after);
    return { stem: layer.stem, bob, before, after };
  }

  private restore(entry: HistoryEntry | null, side: 'before' | 'after'): void {
    for (const change of entry ?? []) {
      const { stem, bob } = change;
      const layer = this.byStem.get(stem);
      const buffer = layer?.buffer(bob) ?? null;
      if (layer === undefined || buffer === null) continue;
      const bytes = change[side];
      buffer.write(bytes);
      this.noteWritten(buffer, stem);
      this.persistFrame(layer, bob, bytes);
    }
  }

  private persistFrame(layer: LayerFrames, bob: number, bytes: Uint8Array): void {
    const pristine = layer.pristineBuffer(bob);
    const served = pristine !== null && sameBytes(pristine.read(), bytes);
    this.persist(layer.stem, bob, served ? null : bytes);
  }
}
