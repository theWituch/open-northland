import type { Picture } from '../document/picture.js';
import { putRaster } from '../view/stage.js';
import { compose, type DrawnLayer, type SpriteColours } from './composer.js';

const KEPT = 400;

interface Thumbnail {
  readonly pictures: readonly Picture[];
  readonly colours: SpriteColours;
  readonly canvas: HTMLCanvasElement;
}

/** Frames drawn finished and in colour for the sheet, kept until their pixels or palette change. */
export class Thumbnails {
  private readonly held = new Map<string, Thumbnail>();

  /** The frame `drawn` makes, or null when it has no pixels. */
  of(drawn: readonly DrawnLayer[], colours: SpriteColours): HTMLCanvasElement | null {
    const key = drawn.map(({ layer }) => `${layer.pictures.path}#${layer.bob}`).join(' ');
    const held = this.held.get(key);
    // A picture is never written once made, so the same ones draw the same.
    if (held?.colours === colours && drawn.every(({ picture }, at) => picture === held.pictures[at]))
      return held.canvas;
    const raster = compose(drawn, [], {
      colours,
      raw: false,
      bySecond: false,
      ghosts: false,
      progress: null,
    });
    if (raster === null) return null;
    const canvas = document.createElement('canvas');
    putRaster(canvas, raster);
    this.held.delete(key);
    this.held.set(key, { pictures: drawn.map(({ picture }) => picture), colours, canvas });
    for (const oldest of this.held.keys()) {
      if (this.held.size <= KEPT) break;
      this.held.delete(oldest);
    }
    return canvas;
  }
}
