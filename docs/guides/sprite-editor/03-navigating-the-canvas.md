# Navigating the canvas

**Goal:** get close to the pixels you edit, and read exactly what is under the pointer.

## Zoom, pan and fit

1. Turn the mouse wheel over the canvas: up zooms in, down zooms out, keeping the pixel under the
   pointer in place.
2. Hold the middle mouse button and drag to move the view.
3. Press `F` to fit the sprite again.

![The sprite as opened, and three wheel notches in over the eye](images/zoom.webp)

## Read the pixel under the pointer

![The readout over the eye, the trousers and empty space](images/hover.webp)

- `(-2, -40)` is the pixel's position from the anchor, x to the right and y down.
- `head` or `body` is the layer drawn on top there.
- `band 0 shade 1 index 1` is the palette entry: band × 16 + shade = index.
- `alpha` or `time` is the pixel's second byte, in frames that have one; see
  [Alpha and building stages](09-alpha-and-building-stages.md).

## Choose the layer

A settler is a shadow, a body and a head; a building has its stages, shadow and overlays. Strokes change
only the highlighted layer, even where another one is drawn on top. Click a layer, press `T` for the next
one, or Alt+click a pixel to take its layer and its colour. The dot before a layer hides it.

Each layer of a clip is a file of its own. Saving writes the files you changed.

`S` hides and shows all shadows. `H` shows pixels the frame stores but the game does not draw, faint:

![Pixels stored with alpha 0 under the tree](images/hidden-pixels.webp)

**Next:** [Palettes, bands and shades](04-palettes-bands-shades.md)
