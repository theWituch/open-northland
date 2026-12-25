# Sprite editor

The `?sprite` entry ([usage](../../BROWSER-DEVELOPMENT.md#sprite-editor),
[guides](../../guides/sprite-editor/README.md)) edits the sprite libraries of a data pack folder.

## Decisions

- **Audience:** the project's own artists and developers, in a browser. It may expose bands, ids and file
  paths; its UI is in English, and no menu of the game leads to it.
- **Source and output:** the `.bmd` files of an unpacked data pack folder, read and rewritten in place. The
  repository never holds original or derived game graphics (`docs/LEGAL.md`), so the folder lies outside it.
- **Painting model:** tools address band and shade, not raw indices.

## Open

- [Round trip and checks](03-round-trip.md): indexed PNG import and export, several palettes side by side,
  lint.

## Not planned

- New libraries, ground textures and other `.pcx` pictures.
- A desktop or packaged version for modders.
