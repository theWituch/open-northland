# Save sprite editor edits and apply them in game

**Area:** app, tooling, pipeline · **Focus:** sprite editor · **Priority:** P3
**Needs user:** the output and source choices below, after trying the proof of concept
**Blocked by:** the user's verdict on the `?sprite` proof of concept
([usage](../../BROWSER-DEVELOPMENT.md#sprite-editor)): is editing comfortable, and must frames grow?

The proof of concept keeps edits in the browser. Using them in game needs a saved form and a way to
apply it, and the output must stay outside the repository ([epic non-goals](README.md#non-goals)).
Technical users run packaged builds without a checkout, so applying an edit cannot depend on running
the asset pipeline from source. Served content holds packed atlases (`bobs/atlases.json`, read by
`loadServedBobAtlas`), not `.bmd` files; `packages/formats/src/bmd/` decodes and encodes `.bmd`
(`encodeBmd`).

## Decisions to take with the user

- **Output:** a data-pack mod applied at content conversion (`docs/DATA-PACK.md`), or an override
  layer the app loads at startup and patches into served atlases.
- **Source:** the served atlas (works in a browser, but a frame cannot outgrow its rectangle), or
  `.bmd` from a data pack (exact records and growable frames; reading an owned installation must
  respect the evidence-only rule in `AGENTS.md`).

Whether the proof of concept showed that frames must grow decides the source.

## Scope

- Save and load the chosen output, through the desktop bridge (a validated, narrow IPC per
  `packages/desktop/AGENTS.md`) or a browser download.
- Apply saved edits in game by the chosen path.
- If the source is `.bmd`: resize a frame's area and move its anchor.

## Verify

- Unit tests: saved output round-trips (through `decodeBmd`/`encodeBmd` for `.bmd`); applying it
  changes exactly the edited frames.
- A packaged desktop build without a checkout shows an edited frame in game.
- `npm run check:assets` stays clean.
