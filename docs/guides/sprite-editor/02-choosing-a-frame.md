# Choosing a frame

**Goal:** bring up the exact frame you want to edit.

**Open:** `?sprite&source=synthetic`

The Frame section chooses in two steps: *what character* (tribe, look, head), then *which frame of
it* (clip, facing, frame).

## Choose the character

![Tribe, look and head reload the page](images/frame-reload-rows.webp)

1. **tribe:** pick a civilization. Only tribes with human looks are listed.
2. **look:** pick a look of that tribe. A look is one `[jobbasegraphics]` record: a body, its heads
   and its palettes. Jobs that draw the same look share one entry, named after the first job, with
   `+n` for the others, and the body atlas after the dot.
3. **head:** pick one of the look's heads.

These three load other atlases, so the page reloads. Edits already made are kept first. They change
only on a click: the mouse wheel over them does nothing, so a scroll cannot reload the page by
accident.

## Choose the frame

![Clip, facing and frame change at once](images/frame-live-rows.webp)

1. **clip:** pick an animation the game plays on this body, such as a walk. Changing it goes to its
   first frame.
2. **facing:** pick a direction. A clip drawn for eight directions lists them with their block
   number, `SW (0)` to `N (7)`; a clip drawn once shows `single`.
3. **frame:** step with ◀ and ▶. The counter shows the frame within the facing, `1 / 4`.

The demo walk's eight facings:

![The demo walk in its eight facings](images/facings.webp)

And its four frames from the front:

![The four frames of the demo walk](images/walk-frames.webp)

### From the keyboard

| Key | Effect |
| --- | --- |
| ← → or `,` `.` | Previous, next frame (wraps around) |
| Home, End | First, last frame |
| ↑ ↓ | Next, previous facing |
| Shift+wheel over the canvas | Preview frames; see [Checking the animation](07-animation-checks.md#preview-a-neighbouring-frame) |

The mouse wheel over the clip or facing list steps through it without opening it.

## Share or return to a frame

The address always names what you see, such as
`?sprite&tribe=1&look=6&head=0&clip=0&dir=6&frame=2` for the Viking civilian, or
`?sprite&source=synthetic&tribe=1&look=1&head=0&clip=0&dir=6&frame=2` for the demo figure.
Reloading returns to the same frame, and the same link opens it on another machine with the same
content. An unknown tribe or look opens the first one; a head, clip, facing or frame past the end of
its list opens the last one.

**Next:** [Navigating the canvas](03-navigating-the-canvas.md)
