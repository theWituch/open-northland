# Sprite editor

A human bob cannot be edited as an RGB picture: each pixel stores a palette index, and the colour
comes from the per-human palette composed at runtime (`packages/render/src/data/palettes/human-palettes.ts`:
256 entries in 16 bands of 16 shades; body and head bobs draw through separate palettes built from
`gfxpalettebasebody`/`gfxpalettebasehead`, the player recipe, a rolled `gfxpaletterandom` recipe and,
for soldiers, armor). No tool lets a developer change which band and shade a pixel uses while seeing
the result in the game's own palettes. This epic adds that editor.

## Shared decisions

- **Audience:** developers first, then technically minded users who run a packaged build without a
  checkout. Not every modder or map maker: the editor may expose raw indices, bands and file paths,
  and needs a usage reference rather than in-game guidance.
- **Technology:** TypeScript in `packages/app`, as a developer entry beside `?anim` and `?sounds`
  (`packages/app/src/routes.ts`), drawing through the game's paletted-sprite shader
  (`packages/render/src/gpu/paletted-sprite/`) and the game's human palette composition. It runs in any browser the game
  runs in and inside the Electron shell; it is not reachable from the game's menus, but like `?anim`
  it ships in packaged builds and opens by URL parameter.
- **Selection:** tribe, character (body and head), animation, direction, frame, and palette setup
  (bases, player colour, random recipe, armor).
- **Views:** colour (palette applied) and index view (false colour per band, brightness by shade).
- **Space gesture:** a tap shorter than about 200 ms toggles colour/index view on release; holding
  past that threshold plays the animation from the edited frame in the current view, and releasing
  returns to the edited frame and the same view. Key repeat is ignored; window blur counts as a
  release; Space never activates a focused control except in text fields; painting is disabled while
  playing. Panning uses the middle mouse button, zoom the wheel.
- **Painting model:** tools address band and shade, not raw indices: recolour a band keeping shade,
  shift shade within a band, pick band and shade.

## Order

1. Proof of concept: the `?sprite` entry ([usage](../../BROWSER-DEVELOPMENT.md#sprite-editor),
   [guides](../../guides/sprite-editor/README.md)) paints frames in memory on the served atlas and
   keeps edits in IndexedDB. The user's verdict on it decides whether the rest goes ahead. A change
   to its controls or panel updates the guides and their screenshots.
2. [Saving and applying edits](02-saving.md): output format, source and in-game application, chosen
   with the user after the proof of concept.
3. [Round trip and checks](03-round-trip.md): indexed PNG import/export, multi-palette preview,
   lint.

## Non-goals

- Committing edited original art. Per `AGENTS.md` and `docs/LEGAL.md`, the repository never holds
  original or derived game graphics; edits leave the editor only as local files outside the checkout.
- Buildings, animals and GUI sheets, which use palette lookup textures rather than per-human palettes.
- A menu entry, translations or onboarding for general players, modders or map makers; the UI is in
  English.
