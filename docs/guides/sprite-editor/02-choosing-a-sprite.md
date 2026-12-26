# Choosing a sprite

**Goal:** bring up the exact frame you want to edit.

## Find the figure

A *figure* is a folder of the pack's `sprites/` that holds the clips of one thing: a settler's body with its
heads, an animal, a building, the trees.

1. Press `/` and type a part of its folder or of a use, such as a tribe, a job, a building or a tree.
2. Click the figure.

![The list filtered by "house"](images/filter.webp)

*no rule names it* marks a figure drawn by no rule the editor knows: it opens clip by clip, with a guessed
palette.

## Choose what it shows

![The Frame section](images/section-frame.webp)

1. **used as:** the settlers, buildings or landscape objects the rules draw from this figure. Each use
   brings its own palette, clips and layers. **every clip as it is stored** shows the figure's own clips, one
   for each folder of its files.
2. **head:** the head drawn on a settler's body. To paint the head, choose its layer.
3. **clip:** an animation, a building level or a landscape object's frames.
4. **facing:** a direction, for clips drawn in several.
5. **frame:** step with ◀ and ▶, or type a frame's number in its clip into the box at the right. The line
   below names the clip's folder and the frame, as the pack's own tool does.

The demo walk's eight facings, and its four frames from the front:

![The demo walk in its eight facings](images/facings.webp)

![The four frames of the demo walk](images/walk-frames.webp)

### From the keyboard

| Key | Effect |
| --- | --- |
| ← → or `,` `.` | Previous, next frame (wraps around) |
| Home, End | First, last frame |
| ↑ ↓ | Next, previous facing |
| `G` | Spread the frames over the canvas; click one to go to it |
| Shift+wheel over the canvas | Preview frames; see [Checking the animation](07-animation-checks.md#preview-a-neighbouring-frame) |

![The frames of a figure spread over the canvas](images/frame-grid.webp)

The mouse wheel over a list steps through it without opening it.

## Return to a frame

The address names what you see, such as
`?sprite&figure=people/demo/worker&as=look-1-6&clip=0&dir=6&frame=walk:24`.
Reloading returns there, and the link works for everyone with the same pack.

**Next:** [Navigating the canvas](03-navigating-the-canvas.md)
