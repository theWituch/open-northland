# Sprite editor guides

The sprite editor (`?sprite`) opens the figures of an unpacked data pack, whose clips are one `.bmd` file per
layer, and paints their frames pixel by pixel: settlers, animals, vehicles, buildings, trees, smoke, interface pictures
and shadows. A pixel of these frames holds no colour of its own: it names one of 256 palette entries,
arranged as 16 *bands* of 16 *shades*, and the game colours it through a palette. The editor reads the
pack's rules, so it shows each figure in the palettes, clips and building stages the game uses.

It edits the frames of existing clips. It makes no new clips or layers, and ground textures and other
pictures do not open in it.

![The sprite editor with its parts numbered](images/layout.webp)

## Open the editor

1. Start the app: `npm run dev` (see [DEVELOPMENT.md](../../DEVELOPMENT.md)). The editor itself needs
   no generated content.
2. Open `http://127.0.0.1:5173/?sprite` in Chrome or Edge. Other browsers cannot write into a folder.
3. Drag the folder that holds `base` and `manifest.json` from the file manager onto the page. Allow the
   browser to change files in it. The editor has no button to pick a folder, because Chrome and Edge hide
   `.ini` files, and with them the pack's rules, in a folder picked that way.

![The opening card](images/opening.webp)

The browser remembers the folder: next time the editor opens it by itself, or offers **Open "…"** when the
browser wants to ask for permission once more. It also remembers the `.ini` files as they were, so after a
change to one, drop the folder on the page again. That works while the editor is open, too.

The pictures in these guides show a small made-up pack the project draws in code, so your pack has other
names and many more figures.

## Where edits go

Changes stay in the page until you save (`Ctrl+S`). Saving rewrites the changed `.bmd` files in the
dropped folder and nothing else; `manifest.json` keeps the old checksums until the pack is built again.
See [Comparing, undoing and saving](08-comparing-undo-saving.md).

## Guides

1. [Screen layout](01-screen-layout.md): what each part of the screen shows
2. [Choosing a sprite](02-choosing-a-sprite.md): figure, use, clip, facing and frame
3. [Navigating the canvas](03-navigating-the-canvas.md): zoom, pan, layers and the pointer readout
4. [Palettes, bands and shades](04-palettes-bands-shades.md): views, palettes, team colours
5. [Painting](05-painting.md): the tools, the brush, growing and moving a frame
6. [Recolouring whole bands](06-recolouring-bands.md): one frame or a whole clip at once
7. [Checking the animation](07-animation-checks.md): playback, speed, onion skin, frame preview
8. [Comparing, undoing and saving](08-comparing-undo-saving.md), and seeing the result in the game
9. [Alpha and building stages](09-alpha-and-building-stages.md): the second byte of a pixel
10. [Shortcuts by task](10-shortcuts.md)

## Keeping these guides current

A change to the editor's controls or panels updates the guide that describes it, and regenerates the
screenshots from a preview of the checkout:

```bash
npm run docs:sprite-shots -- --url http://127.0.0.1:5175
```

`--channel chrome` uses an installed Chrome instead of Playwright's Chromium, and `--only <names>`
captures some shots. The shots are listed in `scripts/docs/sprite-editor/shots.mjs`.
