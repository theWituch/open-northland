import { type Picture, type SecondByte, shows, texelOf } from '../document/picture.js';
import { indexViewPalette } from '../index-palette.js';
import { drawsShadow, type FrameLayer, type Progress, timeAt } from '../view/layers.js';
import {
  type Box,
  boundsOf,
  emptyRaster,
  paintPicture,
  RAW_SHADOW_PALETTE,
  type Raster,
  SHADOW_PALETTE,
  secondBytePalette,
} from '../view/raster.js';

/** How dark the game lays a shadow, near enough to judge its shape. */
const SHADOW_OPACITY = 0.45;
const ONION_OPACITY = 0.25;

/** The palettes a sprite draws in, 256 RGB triples each. */
export interface SpriteColours {
  readonly body: Uint8Array;
  readonly head: Uint8Array;
  /** The raw view's false colours. */
  readonly raw: Uint8Array;
}

export interface ComposeStyle {
  readonly colours: SpriteColours;
  /** Show indices, or second bytes when those are painted, instead of colours. */
  readonly raw: boolean;
  readonly bySecond: boolean;
  readonly ghosts: boolean;
  readonly progress: Progress;
}

/** A layer with the picture it shows now. */
export interface DrawnLayer {
  readonly layer: FrameLayer;
  readonly picture: Picture;
}

export const INDEX_PALETTE = indexViewPalette();
const SECOND_PALETTE = secondBytePalette();

/** Draw `drawn` bottom first over the faint `onion`; null when nothing has pixels. */
export function compose(
  drawn: readonly DrawnLayer[],
  onion: readonly DrawnLayer[],
  style: ComposeStyle,
): Raster | null {
  const box: Box | null = boundsOf([...drawn, ...onion].map(({ picture }) => picture));
  if (box === null) return null;
  const raster = emptyRaster(box);
  for (const one of onion) paintLayer(raster, one, style, ONION_OPACITY);
  for (const one of drawn) paintLayer(raster, one, style, 1);
  return raster;
}

function paintLayer(
  raster: Raster,
  { layer, picture }: DrawnLayer,
  { colours, raw, bySecond, ghosts, progress }: ComposeStyle,
  opacity: number,
): void {
  const shadow = drawsShadow(layer);
  const second = raw && bySecond && picture.second !== undefined;
  const palette =
    shadow && !second
      ? raw
        ? RAW_SHADOW_PALETTE
        : SHADOW_PALETTE
      : second
        ? SECOND_PALETTE
        : raw
          ? colours.raw
          : layer.role === 'head'
            ? colours.head
            : colours.body;
  paintPicture(raster, picture, {
    palette,
    by: second ? 'second' : 'index',
    meaning: layer.meaning,
    time: timeAt(layer, progress),
    opacity: shadow && !raw ? opacity * SHADOW_OPACITY : opacity,
    ghosts,
  });
}

export interface TopPixel {
  readonly layer: FrameLayer;
  readonly index: number;
  readonly second?: { readonly value: number; readonly meaning: SecondByte };
}

/** The pixel seen at `(x, y)` from the anchor, or null. */
export function topPixel(
  drawn: readonly DrawnLayer[],
  progress: Progress,
  x: number,
  y: number,
): TopPixel | null {
  for (const { layer, picture } of [...drawn].reverse()) {
    const at = texelOf(picture, x, y);
    if (!shows(picture, at, layer.meaning)) continue;
    const value = picture.second?.[at];
    if (layer.meaning === 'time' && (value ?? 0) > timeAt(layer, progress)) continue;
    return {
      layer,
      index: picture.pixels[at] ?? 0,
      ...(value === undefined ? {} : { second: { value, meaning: layer.meaning } }),
    };
  }
  return null;
}
