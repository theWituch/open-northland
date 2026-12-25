# Choosing a sprite

**Goal:** bring up the exact frame you want to edit.

## Find the library

1. Press `/` and type a part of a file name or of a use, such as a tribe, a job, a building or a tree.
2. Click the library.

![The list filtered by "house"](images/filter.webp)

A library under *not named by a rule* is drawn by no rule the editor knows: it opens by frame number,
with a guessed palette.

## Choose what it shows

![The Frame section](images/section-frame.webp)

1. **used as:** the settlers, buildings or landscape objects the rules draw from this library. Each use
   brings its own palette, clips and layers. **every frame by id** shows the library as it is stored.
2. **head:** for a settler's body, the head drawn on it. To paint the head, choose its layer.
3. **clip:** an animation, a building level or a landscape object's frames.
4. **facing:** a direction, for clips drawn in several.
5. **frame:** step with ◀ and ▶, or type a frame's id into the box at the right.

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

![The frames of a library spread over the canvas](images/frame-grid.webp)

The mouse wheel over a list steps through it without opening it.

## Return to a frame

The address names what you see, such as `?sprite&lib=…/cr_hum_body_demo.bmd&as=look-1-6&dir=6&bob=24`.
Reloading returns there, and the link works for everyone with the same pack.

**Next:** [Navigating the canvas](03-navigating-the-canvas.md)
