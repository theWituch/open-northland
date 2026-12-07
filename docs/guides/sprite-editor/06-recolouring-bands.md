# Recolouring whole bands

**Goal:** move every texel of one band to another band at once, in one frame or in a whole clip,
keeping all shading.

**Open:** `?sprite&source=synthetic&dir=6`

Use this when a part of the character should take its colour from another band, for example clothes
that should follow the team colour, or two parts that share a band and should be told apart.

## In the shown frame

1. Press `R` for the recolour tool.
2. Click the swatch of the band to move to. Only its column counts; the shade you click does not.
3. Hold Shift and click a texel of the band to move.

Every texel of that band in the frame, in the paint target's layer, moves to the brush's band, each
keeping its shade and opacity.

![Shift+click on the trousers moves their band to a red one](images/recolour-band-frame.webp)

## In the whole clip

1. As above, with Ctrl+Shift+click instead of Shift+click.

The band moves in every frame of every facing of the clip, as one undo step. Step through the frames
to check them:

![After Ctrl+Shift+click, the four front frames of the walk all have red trousers](images/recolour-band-clip.webp)

Other clips of the same body keep the old band; recolour each one you need.

## Undo

Ctrl+Z undoes the whole recolouring, every frame it changed, in one step.

**Next:** [Checking the animation](07-animation-checks.md)
