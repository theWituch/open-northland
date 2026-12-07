# Add indexed PNG round trip, multi-palette preview and lint to the sprite editor

**Area:** app, tooling · **Focus:** sprite editor · **Priority:** P3
**Blocked by:** [Saving and applying edits](02-saving.md)

Detailed pixel work is faster in an indexed-colour editor such as Aseprite or LibreSprite, which
cannot compose the body/head palettes and recipes. Mistakes such as a pixel in the team band or in a
band no recipe colours only show in some palette setups.

## Scope

- Export a frame or clip as an indexed PNG carrying a chosen composed palette; import one back,
  rejecting colours that are not palette entries instead of quantizing silently.
- Optional reload when the imported file changes on disk (desktop shell only).
- Preview one frame in every player colour, and in several recipes, side by side.
- Lint per frame: pixels in a band the character's recipes never patch, team-band pixels outside
  the body, coverage holes, shadow frame not matching the silhouette's extent.

## Verify

- Unit tests: PNG export/import round-trips indices exactly; a foreign colour is rejected; each lint
  rule fires on a synthetic frame and stays silent on a clean one.
- Browser: export, edit in an external indexed editor, import, see the change in all player colours.
