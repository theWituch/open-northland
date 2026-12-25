# Painting

**Goal:** change pixels with each of the tools.

## Before you paint

![The tools, the brush size and what to paint](images/tool-row.webp)

1. **Choose the layer** in the Layers section (`T` for the next one).
2. **Choose the brush.** Click a swatch. The label shows it: `band 10 shade 8 (#168)`. `-` and `=` step its
   shade, `X` swaps it with a second brush, and **brush size** makes it 1, 3 or 7 pixels wide.
3. **Choose the tool.** Click its button or press its key.

Paint by holding the left button and dragging. Each stroke is one undo step. A frame that several clips or
buildings use changes in all of them.

## The tools

### Pencil (`B`)

Paints the brush over anything, empty pixels included.

![A pencil stroke in a red band](images/tool-pencil.webp)

### Eraser (`E`)

Empties pixels.

![An eraser stroke](images/tool-eraser.webp)

### Recolour (`R`)

Moves a pixel to the brush's band and keeps its shade, so the light and shadow stay. It skips empty pixels.
Shift+click recolours a whole band at once; see [Recolouring whole bands](06-recolouring-bands.md).

![A recolour stroke into a red band keeps the shading](images/tool-recolour.webp)

### Lighten (`L`) and darken (`D`)

Step a pixel's shade within its band. A stroke steps each pixel once, however often it crosses it; stroke
again for another step.

![Four lighten strokes above, four darken strokes below](images/tool-lighten-darken.webp)

### Pick (`I`)

Takes the band and shade under the pointer as the brush. Alt+click does the same with any tool, and also
makes the pixel's layer the painted one.

![The brush before and after Alt+clicking the trousers](images/pick.webp)

### Move (`M`)

Drag to move the frame against its anchor, so the game draws it in another place; with Ctrl held, every
frame of the clip moves. Shift+arrows move the shown frame by one pixel while this tool is chosen.

![The body moved to the right under the head](images/move.webp)

## Paint past the edge

A frame grows when you paint outside its box, up to 32 pixels past its edge in one stroke. The anchor stays,
so the rest of the sprite does not move. Erasing does not make the box smaller.

![A stroke past the edge of the box](images/grow.webp)

## Make a frame in an empty slot

Some ids of a library hold no frame. Go to one with **every frame by id** and click **new frame here**
in the Tools section, then paint. An empty slot shows in the game only where the rules name its id.

## Troubleshooting

- **Nothing paints.** The clip is playing (Enter starts and stops it), the frame last saved is shown (`U`),
  the layer is hidden or the slot is empty. For all but the first, a message under the save button says so.
- **The stroke lands on the wrong part.** Check the highlighted layer.
- **A click only changed the colour or the frame.** A click during a wheel preview keeps the preview and
  paints nothing; click again.
- **The library only shows.** Its frames are stored in a form the editor cannot write, and a line in the
  Tools section says so.

**Next:** [Recolouring whole bands](06-recolouring-bands.md)
