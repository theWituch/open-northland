# Checking the animation

**Goal:** see an edit in motion, and line it up with the neighbouring frames.

**Open:** `?sprite&source=synthetic&dir=6`

## Play while Space is held

1. Hold Space longer than about 200 ms. The clip plays the selected facing from the frame you edit,
   in the view you are in, and the readout says `playing`.
2. Release Space. The edited frame and the same view come back.

![The readout while the clip plays](images/playing.webp)

A shorter tap switches the colour and index views instead (see
[Palettes, bands and shades](04-palettes-bands-shades.md#switch-between-colour-and-index-view)).
Painting is off while the clip plays.

## Loop and change the speed

1. Press Enter. The clip loops without holding a key.
2. Press Shift+`.` for faster and Shift+`,` for slower playback, from 0.25x to 4x. The readout shows
   any speed other than the normal one, here four times the normal: `playing at 4x`. At the normal
   speed each frame shows for 8/60 of a second, as in the `?anim` gallery.
3. Press Enter again to stop and return to the edited frame.

![The readout while looping at 4x](images/loop-speed.webp)

## Onion skin

Press `O`, or click **onion**, to draw the previous and next frames of the facing faintly behind
the edited one. Use it to keep a moving part's path smooth from frame to frame. It is hidden while
the clip plays; press `O` again to turn it off.

![Onion skin from the side: the neighbouring frames' legs show either side](images/onion.webp)

## Preview a neighbouring frame

1. Hold Shift and turn the wheel over the canvas. Each notch shows the next or previous frame, and
   the readout says `preview: click or Enter keeps it`.
2. Release Shift to return to the frame you edit, or click the canvas or press Enter while Shift is
   still held to stay on the previewed frame. That click paints nothing.

![A Shift+wheel preview: the frame counter shows 2 / 4 and the readout offers to keep it](images/frame-preview.webp)

**Next:** [Comparing, undoing and resetting](08-comparing-undo-reset.md)
