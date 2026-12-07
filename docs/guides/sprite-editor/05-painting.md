# Painting

**Goal:** change texels with each of the six tools.

**Open:** `?sprite&source=synthetic&dir=6`

## Before you paint

![The tool buttons and the paint target, with the brush beside it](images/tool-row.webp)

1. **Choose the layer.** The body and the head are separate frames with separate palettes. Click
   **body** or **head** after *paint into*, or press `T` to switch. Strokes change only that layer,
   even where the other one is drawn on top.
2. **Choose the brush.** Click a swatch in the grid. The label beside the target shows the brush:
   `band 10 shade 8 (#168)`. `-` and `=` make its shade darker or brighter.
3. **Keep a second brush.** `X` swaps the brush with a second one, so you can switch between two
   colours with one key. The second brush starts as band 0, shade 8.
4. **Choose the tool.** Click its button or press its key.

Paint by holding the left button and dragging over the canvas. A fast drag still paints every texel
along its path. Only texels inside the layer's frame rectangle change: the editor never grows a
frame. Each stroke is one undo step and is kept as soon as you release the button.

## The tools

The before and after pictures below each show one stroke across the demo figure's chest.

### Pencil (`B`)

Paints the brush's band and shade, fully opaque, over anything, transparent texels included.

![A pencil stroke in a red band](images/tool-pencil.webp)

### Eraser (`E`)

Makes texels transparent.

![An eraser stroke](images/tool-eraser.webp)

### Recolour (`R`)

Moves a texel to the brush's band and keeps its shade and opacity, so the light and shadow drawn
into it stay. It skips transparent texels. Shift+click recolours a whole band at once; see
[Recolouring whole bands](06-recolouring-bands.md).

![A recolour stroke into a red band keeps the shading](images/tool-recolour.webp)

### Lighten (`L`) and darken (`D`)

Step a texel's shade one brighter or one darker within its band, keeping its band and opacity. A
stroke steps each texel once, however often it crosses it; stroke again for another step.

![Four lighten strokes above, four darken strokes below](images/tool-lighten-darken.webp)

### Pick (`I`)

A click takes the band and shade of the texel on top under the pointer as the brush, and makes its
layer the paint target. Alt+click does the same with any tool.

![The brush before and after Alt+clicking the trousers](images/pick.webp)

## Troubleshooting

- **Nothing paints.** The clip is playing (Enter starts and stops a loop), or the served frame is
  shown (the **unedited** button, `U`, or `` ` `` held). Painting is off in both.
- **The stroke lands on the wrong part.** Check *paint into*: a body stroke under the head changes the
  body, hidden behind the head.
- **A click only changed the colour.** A click while a wheel preview shows keeps the preview and
  paints nothing; click again.

**Next:** [Recolouring whole bands](06-recolouring-bands.md)
