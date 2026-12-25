# Alpha and building stages

**Goal:** edit the second byte some frames keep for each pixel.

Frames of buildings, trees, smoke and some others store two bytes per pixel: the palette index and a second
byte. For most of them it is the pixel's **alpha**, 0 invisible to 255 solid. For buildings it is the
**build time**, the moment of a construction stage at which the pixel appears. The editor takes the meaning
from the rules. For a library no rule names, the **2nd byte** list chooses it.

## See and paint it

1. Press `V`, or click **alpha** or **build time** after *paint*. The canvas
   shows the second byte from blue (0) to yellow (255).
2. Set the value with the slider under the swatches.
3. Paint with the pencil. Only the second byte changes, and only where a pixel is drawn. Lighten and darken
   step it.
4. Press `V` again to paint colours. A colour stroke over an empty pixel gives it the slider's value.

![A puff of smoke in colour, and its alpha](images/alpha.webp)

## Building stages

A building's layers are the finished house and its stages, each with the share of the construction it takes:

![The layers of the demo house](images/house-layers.webp)

1. Move the **built** slider to see the building at that point. **finished** shows it complete.

   ![The demo house at 15, 50, 75 and 100 percent](images/build-progress.webp)

2. Click a stage to paint it. The slider goes to the end of that stage, so it is whole.
3. Press `V` to see its build times: a blue pixel appears early in the stage, a yellow one
   late.

   ![The first stage in colour, and its build times](images/build-time.webp)

The readout gives the moment as a share of the whole construction: `time 48, appears at 51%`.

A stage and the finished house can share one frame. Then a change to one shows in both.

**Next:** [Shortcuts by task](10-shortcuts.md)
