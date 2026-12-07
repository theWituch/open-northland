/** Bytes per page texel: palette index, coverage. */
export const TEXEL_BYTES = 2;
const COVERAGE_BYTE = 1;
/** Coverage of a painted texel; 0 is transparent. */
export const FULL_COVERAGE = 255;

/** A rectangle of a page in texels. */
export interface PageRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * One frame's rectangle of an indexed page held CPU-side (palette index then coverage per texel),
 * addressed in frame-local texels, with the rectangle written since the last {@link takeDirty}.
 */
export class FrameBuffer {
  private dirty: { x0: number; y0: number; x1: number; y1: number } | null = null;

  constructor(
    readonly pixels: Uint8Array,
    readonly pageWidth: number,
    readonly rect: PageRect,
  ) {}

  get width(): number {
    return this.rect.width;
  }

  get height(): number {
    return this.rect.height;
  }

  contains(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.rect.width && y < this.rect.height;
  }

  index(x: number, y: number): number {
    return this.pixels[this.offset(x, y)] ?? 0;
  }

  coverage(x: number, y: number): number {
    return this.pixels[this.offset(x, y) + COVERAGE_BYTE] ?? 0;
  }

  /** Write one texel inside the frame; false when it already held these bytes or lies outside. */
  set(x: number, y: number, index: number, coverage: number): boolean {
    if (!this.contains(x, y)) return false;
    const at = this.offset(x, y);
    if (this.pixels[at] === index && this.pixels[at + COVERAGE_BYTE] === coverage) return false;
    this.pixels[at] = index;
    this.pixels[at + COVERAGE_BYTE] = coverage;
    this.markDirty(x, y, 1, 1);
    return true;
  }

  /** The frame's bytes, row-major, {@link TEXEL_BYTES} a texel. */
  read(): Uint8Array {
    const { width, height } = this.rect;
    const out = new Uint8Array(width * height * TEXEL_BYTES);
    const rowBytes = width * TEXEL_BYTES;
    for (let y = 0; y < height; y++) {
      const at = this.offset(0, y);
      out.set(this.pixels.subarray(at, at + rowBytes), y * rowBytes);
    }
    return out;
  }

  /** Replace the frame's bytes with `data`, as {@link read} returns them. */
  write(data: Uint8Array): void {
    const { width, height } = this.rect;
    const rowBytes = width * TEXEL_BYTES;
    if (data.length !== height * rowBytes) {
      throw new Error(`frame buffer: ${data.length} bytes for ${width}x${height}`);
    }
    for (let y = 0; y < height; y++) {
      this.pixels.set(data.subarray(y * rowBytes, (y + 1) * rowBytes), this.offset(0, y));
    }
    this.markDirty(0, 0, width, height);
  }

  /** The page rectangle written since the last call, or null. */
  takeDirty(): PageRect | null {
    const d = this.dirty;
    if (d === null) return null;
    this.dirty = null;
    return { x: this.rect.x + d.x0, y: this.rect.y + d.y0, width: d.x1 - d.x0, height: d.y1 - d.y0 };
  }

  private offset(x: number, y: number): number {
    return ((this.rect.y + y) * this.pageWidth + this.rect.x + x) * TEXEL_BYTES;
  }

  private markDirty(x: number, y: number, width: number, height: number): void {
    const d = this.dirty;
    if (d === null) {
      this.dirty = { x0: x, y0: y, x1: x + width, y1: y + height };
      return;
    }
    d.x0 = Math.min(d.x0, x);
    d.y0 = Math.min(d.y0, y);
    d.x1 = Math.max(d.x1, x + width);
    d.y1 = Math.max(d.y1, y + height);
  }
}

/** Whether two frame byte copies are equal. */
export function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}
