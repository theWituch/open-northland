# Screen layout

**Goal:** know what each part of the editor shows before you change anything.

**Open:** `?sprite&source=synthetic&dir=6`

The canvas fills the window; the panel sits on the right.

![The canvas (1) and the panel's Frame (2), Palette (3), Tools (4) and readout (5)](images/layout.webp)

1. **Canvas.** The frame being edited, magnified so every texel is an even square, on a dark box
   that marks the frame's rectangle. The editor can paint only inside that rectangle. The head is
   drawn over the body, as in the game.
2. **Frame section.** Which character and which frame of which animation you edit.

   ![The Frame section](images/section-frame.webp)

3. **Palette section.** Which palettes colour the character: the body and head bases, the player
   colour, a random recipe and an armor tier. These change only how the frame looks; they never
   change the frame.

   ![The Palette section](images/section-palette.webp)

4. **Tools section.** The tools, the layer you paint into, the brush (band, shade and palette index),
   the swatch grid of the 256 palette entries, and the edit actions.

   ![The Tools section](images/section-tools.webp)

5. **Readout.** The first line describes the texel under the pointer; the second shows the view,
   whether the clip is playing, and the zoom.

   ![The readout over the demo figure's eye](images/readout.webp)

Below the readout the panel lists the keyboard shortcuts. The panel scrolls when the window is short.

**Next:** [Choosing a frame](02-choosing-a-frame.md)
