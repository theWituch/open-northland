# Navigating the canvas

**Goal:** get close to the texels you edit, and read exactly what is under the pointer.

**Open:** `?sprite&source=synthetic&dir=6`

## Zoom, pan and fit

1. Turn the mouse wheel over the canvas: up zooms in, down zooms out, keeping the texel under the
   pointer in place. Each notch moves one zoom level (1x to 64x; every level keeps texels square).
2. Hold the middle mouse button and drag to move the frame.
3. Press `F` to fit the frame again. The editor opens fitted: the frame takes up to three quarters of
   the canvas height.

![The frame as opened, and three wheel notches in over the eye](images/zoom.webp)

The readout's second line shows the zoom: `colour view · editing · 12x zoom`.

## Read the texel under the pointer

Move the pointer over the frame. The readout's first line describes the texel the pointer is on:

![The readout over the eye, the trousers and empty space](images/hover.webp)

- `(-2, -40)` is the texel's position in native pixels from the character's feet (the anchor the
  game places on the map), x to the right and y down.
- `head` or `body` is the layer drawn on top there.
- `band 0 shade 1 index 1` is the palette entry: band × 16 + shade = index.
- `coverage 255` is how opaque the texel is, 0 to 255. Edge texels of the game's frames often have
  less.
- `transparent` means nothing is drawn there.

Use the readout to find which band a part of the character uses before you recolour it.

**Next:** [Palettes, bands and shades](04-palettes-bands-shades.md)
