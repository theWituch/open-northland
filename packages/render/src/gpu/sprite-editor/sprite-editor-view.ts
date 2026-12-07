import {
  type Application,
  BufferImageSource,
  Container,
  Graphics,
  Rectangle,
  Texture,
  type TextureSource,
} from 'pixi.js';
import type { AtlasFrame } from '../../data/sprites/index.js';
import { PalettedQuad } from '../paletted-sprite/index.js';
import { markPalettedTexture } from '../pixel-art/registry.js';
import { PALETTE_LUT_WIDTH } from '../textures/human-palette-lut.js';
import { bindWorldBatchPagesAndLut, installWorldBatcher, routeWorldBatches } from '../world-batch/batcher.js';

/** One layer of the shown frame: the page it is cut from and its rectangle there. */
export interface EditorFrameLayer {
  readonly page: TextureSource;
  readonly frame: AtlasFrame;
}

/** A body and head frame composed at the feet anchor, as a settler draws them. */
export interface EditorFrame {
  readonly body?: EditorFrameLayer;
  readonly head?: EditorFrameLayer;
}

/** The editor LUT's rows: the composed body and head palettes, and the index view's false colours. */
export const EDITOR_LUT_ROWS = { body: 0, head: 1, index: 2 } as const;
const LUT_ROWS = 3;

export type EditorViewMode = 'colour' | 'index';

const RGB = 3;
const RGBA = 4;
const OPAQUE = 255;
/** How strongly the neighbouring frames show under the edited one. */
const ONION_ALPHA = 0.3;
/** The pixel grid draws from this many screen px per native px. */
const GRID_MIN_SCALE = 6;
const BACKDROP_COLOUR = 0x2b2620;
const GRID_COLOUR = 0x000000;
const GRID_ALPHA = 0.25;
const BOUNDS_COLOUR = 0x8a7458;

interface LayerQuads {
  readonly body: PalettedQuad;
  readonly head: PalettedQuad;
}

/**
 * The sprite editor's magnified view of one composed frame: onion skins of its neighbours, a backdrop
 * and pixel grid over the frame's bounds, drawn through the game's world batch shader from pages and
 * a LUT the editor owns. The root's origin is the feet anchor; one root unit is one native pixel.
 */
export class SpriteEditorView {
  private readonly app: Application;
  private readonly root = new Container();
  private readonly backdrop = new Graphics();
  private readonly grid = new Graphics();
  private readonly onion: LayerQuads[] = [];
  private readonly main: LayerQuads;
  private readonly lutBytes = new Uint8Array(PALETTE_LUT_WIDTH * LUT_ROWS * RGBA);
  private readonly lut: BufferImageSource;
  private readonly textures = new WeakMap<TextureSource, Map<AtlasFrame, Texture>>();
  private mode: EditorViewMode = 'colour';
  private gridKey = '';
  private scale = 1;

  constructor(app: Application, onionCount: number) {
    this.app = app;
    installWorldBatcher();
    routeWorldBatches(app.renderer);
    bindWorldBatchPagesAndLut(app.renderer);
    this.lut = new BufferImageSource({
      resource: this.lutBytes,
      width: PALETTE_LUT_WIDTH,
      height: LUT_ROWS,
      format: 'rgba8unorm',
      scaleMode: 'nearest',
    });
    this.root.addChild(this.backdrop);
    for (let i = 0; i < onionCount; i++) this.onion.push(this.addQuads(ONION_ALPHA));
    this.main = this.addQuads(1);
    this.root.addChild(this.grid);
    app.stage.addChild(this.root);
  }

  /** Write the LUT rows from 256-entry RGB palettes. */
  setPalettes(body: Uint8Array, head: Uint8Array, index: Uint8Array): void {
    this.writeRow(EDITOR_LUT_ROWS.body, body);
    this.writeRow(EDITOR_LUT_ROWS.head, head);
    this.writeRow(EDITOR_LUT_ROWS.index, index);
    this.lut.update();
  }

  setMode(mode: EditorViewMode): void {
    this.mode = mode;
  }

  /** `scale` screen px per native px, the feet anchor at screen `(x, y)`. */
  setCamera(scale: number, x: number, y: number): void {
    this.scale = scale;
    this.root.scale.set(scale);
    this.root.position.set(x, y);
  }

  /** Show `frame` over `onion` (at most the count the view was built with; the rest hide). */
  show(frame: EditorFrame, onion: readonly (EditorFrame | null)[]): void {
    this.bind(this.main, frame);
    for (let i = 0; i < this.onion.length; i++) {
      const quads = this.onion[i];
      if (quads !== undefined) this.bind(quads, onion[i] ?? {});
    }
    this.drawBounds(frame);
  }

  render(): void {
    this.app.render();
  }

  private addQuads(alpha: number): LayerQuads {
    const quads = { body: new PalettedQuad(), head: new PalettedQuad() };
    for (const quad of [quads.body, quads.head]) {
      quad.alpha = alpha;
      quad.visible = false;
      this.root.addChild(quad);
    }
    return quads;
  }

  private bind(quads: LayerQuads, frame: EditorFrame): void {
    const index = this.mode === 'index';
    this.bindLayer(quads.body, frame.body, index ? EDITOR_LUT_ROWS.index : EDITOR_LUT_ROWS.body);
    this.bindLayer(quads.head, frame.head, index ? EDITOR_LUT_ROWS.index : EDITOR_LUT_ROWS.head);
  }

  private bindLayer(quad: PalettedQuad, layer: EditorFrameLayer | undefined, row: number): void {
    if (layer === undefined) {
      quad.visible = false;
      return;
    }
    quad.texture = this.textureOf(layer);
    quad.position.set(layer.frame.offsetX, layer.frame.offsetY);
    quad.lutRow = row;
    quad.visible = true;
  }

  private textureOf({ page, frame }: EditorFrameLayer): Texture {
    let byFrame = this.textures.get(page);
    if (byFrame === undefined) {
      byFrame = new Map();
      this.textures.set(page, byFrame);
    }
    let texture = byFrame.get(frame);
    if (texture === undefined) {
      texture = new Texture({
        source: page,
        frame: new Rectangle(frame.x, frame.y, frame.width, frame.height),
      });
      markPalettedTexture(texture, this.lut);
      byFrame.set(frame, texture);
    }
    return texture;
  }

  /** Backdrop and grid over the union of the frame's layers, redrawn when the bounds or grid change. */
  private drawBounds(frame: EditorFrame): void {
    const bounds = frameBounds(frame);
    const gridOn = this.scale >= GRID_MIN_SCALE;
    const key = bounds === null ? '' : `${bounds.x},${bounds.y},${bounds.width},${bounds.height},${gridOn}`;
    if (key === this.gridKey) return;
    this.gridKey = key;
    this.backdrop.clear();
    this.grid.clear();
    if (bounds === null) return;
    const { x, y, width, height } = bounds;
    this.backdrop.rect(x, y, width, height).fill({ color: BACKDROP_COLOUR });
    if (gridOn) {
      for (let col = 1; col < width; col++) this.grid.moveTo(x + col, y).lineTo(x + col, y + height);
      for (let row = 1; row < height; row++) this.grid.moveTo(x, y + row).lineTo(x + width, y + row);
      this.grid.stroke({ color: GRID_COLOUR, alpha: GRID_ALPHA, width: 1, pixelLine: true });
    }
    this.grid.rect(x, y, width, height).stroke({ color: BOUNDS_COLOUR, width: 1, pixelLine: true });
  }

  private writeRow(row: number, palette: Uint8Array): void {
    let at = row * PALETTE_LUT_WIDTH * RGBA;
    for (let i = 0; i < PALETTE_LUT_WIDTH * RGB; i += RGB, at += RGBA) {
      this.lutBytes[at] = palette[i] ?? 0;
      this.lutBytes[at + 1] = palette[i + 1] ?? 0;
      this.lutBytes[at + 2] = palette[i + 2] ?? 0;
      this.lutBytes[at + 3] = OPAQUE;
    }
  }
}

/** The union of the frame's layer rectangles relative to the feet anchor, or null when it has none. */
export function frameBounds(frame: EditorFrame): Rectangle | null {
  let bounds: Rectangle | null = null;
  for (const layer of [frame.body, frame.head]) {
    if (layer === undefined) continue;
    const { offsetX, offsetY, width, height } = layer.frame;
    if (bounds === null) bounds = new Rectangle(offsetX, offsetY, width, height);
    else {
      const x0 = Math.min(bounds.x, offsetX);
      const y0 = Math.min(bounds.y, offsetY);
      const x1 = Math.max(bounds.x + bounds.width, offsetX + width);
      const y1 = Math.max(bounds.y + bounds.height, offsetY + height);
      bounds = new Rectangle(x0, y0, x1 - x0, y1 - y0);
    }
  }
  return bounds;
}
