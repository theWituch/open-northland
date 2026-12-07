# Build a sprite editor proof of concept that paints frames in memory

**Area:** app, render, tooling · **Focus:** sprite editor · **Priority:** P3

Whether band-and-shade editing of animation frames is comfortable is unproven, and the saving path
([Saving and applying edits](02-saving.md)) depends on the answer. This proof of concept answers it
without touching the asset pipeline, the sim or the desktop shell: it edits the atlas the game already
serves and keeps edits in the browser.

The `?anim` gallery (`packages/app/src/entries/anim/`) already plays character clips through
per-human palettes and loads an `indexed` variant (`INDEXED_CHARACTER_PALETTE` in
`packages/app/src/catalog/roster.ts`). The paletted-sprite atlas stores palette index in red and
coverage in green (`packages/render/src/gpu/paletted-sprite/shader.ts`), so a CPU copy of a frame's
rectangle can be edited and re-uploaded and still draws through the game's shader and palettes.

## Scope

- A `?sprite` entry under `packages/app/src/entries/sprite/` and one route in `routes.ts`; share
  helpers with `entries/anim/` only where both call them.
- Selection of character (body and head composed as in game), animation, direction and frame.
- Palette setup: body and head bases, player colour, one `gfxpaletterandom` recipe chosen explicitly,
  armor for soldiers.
- Colour view and index view (a distinct colour per band, brightness by shade); hover reports layer,
  band, shade and raw index.
- The Space gesture as the [epic map](README.md#shared-decisions) defines it.
- Tools on the frame's existing atlas rectangle: pencil and eraser by band and shade, recolour band
  keeping shade, lighten/darken within a band, eyedropper; undo/redo; onion skin of the neighbouring
  frames; toggle to the unedited frame.
- Edits persist across reloads in IndexedDB, keyed by atlas stem and frame; a reset discards them.
- The editor owns its textures. Stems with identical sheets share one served image, and loaded pages
  are memoized and shared (`loadLayerBody`), so it never writes a page the loaders hand out: it reads
  the indexed sheet's pixels with `fetchImageData` (served as lossless WebP with `exact`, so indices
  survive) and uploads its own copy. Each frame already has its own rectangle (`shelfPack` places
  every frame separately).
- List `?sprite` and its controls in the entry table of `docs/BROWSER-DEVELOPMENT.md`; add
  `sprite/` to the `entries/` line of `packages/app/AGENTS.md` and `gpu/sprite-editor/` to the folder
  table of `packages/render/AGENTS.md`.

Not in scope: growing a frame or moving its anchor, writing `.bmd` or any file the game reads,
applying edits in game, shadow and two-byte frames, non-human sprites, changes to existing modules
outside `packages/app` beyond a texture re-upload hook in `render` if one is missing.

## Structure

Drawing follows the `?anim` split: Pixi code in `packages/render/src/gpu/sprite-editor/`, assembly,
logic and DOM in `packages/app/src/entries/sprite/`, loaded only through its `routes.ts` thunk.

- `render/src/gpu/sprite-editor/`: one view built on `PalettedQuad` that draws the magnified body and
  head frame, onion skin and pixel grid, re-uploads a given pixel rectangle and draws with a given LUT
  row. Its LUT is its own `PaletteLut` texture (`gpu/textures/sprite-sheet.ts`: a source and a row
  count) holding the composed body and head rows and the index-view row; `HumanPaletteLut` is not
  needed.
- `entries/sprite/index.ts`: loads content through `content/ir/load.ts` and
  `content/sprite-sheet/human-palettes.ts`, wires the parts, mounts the page.
- `selection.ts`, `palette-setup.ts` (composed LUT rows), `index-palette.ts`, `space-gesture.ts`,
  `edit-store.ts` (IndexedDB).
- `frame/`: `buffer.ts` (CPU copy of index and coverage, dirty rectangle), `tools.ts`,
  `history.ts`.
- `panel/`: DOM selectors, palette controls, tool bar, hover readout.

Everything except `index.ts`, `panel/` and the render view is free of DOM and Pixi, so the gesture,
tools and palettes test headlessly under the mirrored `packages/app/test/entries/sprite/` paths.
The index view is one more LUT row holding the false-colour palette: the Space toggle switches rows,
with no second shader or atlas.

## Verify

- Unit tests: Space gesture state machine (tap, hold, release, key repeat, blur), band/shade tool
  operations and undo on a synthetic frame, index-view colour mapping.
- Browser on a worktree preview: paint a frame, hold Space to play from it and confirm return, toggle
  views, reload and see the edit kept; screenshots of both views; no console errors.
- `npm test`, `npm run check`, `npm run build`.
- Human: the user tries the editor and judges whether editing is comfortable; that verdict, and
  whether frames must grow, decide [Saving and applying edits](02-saving.md).
