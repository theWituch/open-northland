# Sprite editor guides

The sprite editor (`?sprite`) repaints the frames of a human character, a settler's body and head,
pixel by pixel. A pixel of these frames holds no colour of its own: it names one of 256 palette
entries, arranged as 16 *bands* of 16 *shades*, and the game colours it through the palette it
composes for each settler (base colours, the player's team colour, a random recipe and armor). The
editor lets you choose which band and shade a pixel uses while you watch the result in those same
palettes.

These guides walk through every function step by step. The controls table in
[BROWSER-DEVELOPMENT.md](../../BROWSER-DEVELOPMENT.md#sprite-editor) is the one-page reference.

![The sprite editor: the frame on the canvas (1), and the Frame (2), Palette (3) and Tools (4) sections and the readout (5) in the panel](images/layout.webp)

## Open the editor

1. Start the app: `npm run dev` (see [DEVELOPMENT.md](../../DEVELOPMENT.md) for setup and generated
   content).
2. Open `http://127.0.0.1:5173/?sprite` in the browser. The editor opens the Viking civilian, or the
   look the URL names.
3. To follow these guides exactly, open `http://127.0.0.1:5173/?sprite&source=synthetic&dir=6`
   instead. It shows the *demo figure*: a mannequin and palettes the project draws itself. Every
   screenshot here shows it, and its texels match the steps. The demo figure also opens when no
   generated content is served; the panel then says why.

A built app serves the same entry: add `?sprite` to its address.

## Where edits go

Every change is kept in this browser's IndexedDB (`open-northland-sprite-edits`) as soon as it
lands, per atlas and frame, and comes back when you reopen the editor. Nothing the game reads is
written: the game still draws the original frames. Edits of the demo figure are kept apart from
edits of the game's atlases. Several tribes' looks can share one atlas, so an edit shows in each.

## Guides

1. [Screen layout](01-screen-layout.md): what each part of the screen shows
2. [Choosing a frame](02-choosing-a-frame.md): tribe, look, head, clip, facing and frame
3. [Navigating the canvas](03-navigating-the-canvas.md): zoom, pan, fit and the pointer readout
4. [Palettes, bands and shades](04-palettes-bands-shades.md): views, palette setup, team colours
5. [Painting](05-painting.md): the six tools, the brush and the paint target
6. [Recolouring whole bands](06-recolouring-bands.md): one frame or a whole clip at once
7. [Checking the animation](07-animation-checks.md): playback, speed, onion skin, frame preview
8. [Comparing, undoing and resetting](08-comparing-undo-reset.md): served frame, undo, reset
9. [Shortcuts by task](09-shortcuts.md)

## Keeping these guides current

A change to the editor's controls or panel updates the guide that describes it, and regenerates the
screenshots from a preview of the checkout:

```bash
npm run docs:sprite-shots -- --url http://127.0.0.1:5175
```

`--channel chrome` uses an installed Chrome instead of Playwright's Chromium, and `--only <names>`
captures some shots. The shots are listed in `scripts/docs/sprite-editor/shots.mjs`; two runs on the
same browser write identical files.
