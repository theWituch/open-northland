# Asset pipeline contract

The pipeline converts an unpacked [source data pack](../../docs/DATA-PACK.md) into the local runtime content.

- The output is served as static files. Name a served directory once, after the URL root the app fetches it at
  (`stages/content-tree.ts` or the stage that owns it), write referenced files lower-cased like the
  references, and write only what the app fetches.
- Report a missing output with `reportMissing` and any other warning with `reportNote` (`src/report.ts`), not
  `console.warn`: the CLI fails on a missing output, so a partial tree never passes for a whole one.
- The decoders in `packages/formats` and the map conversion in `packages/map-import` also run in browsers.
  They take bytes and import no `node:` module.
- A claim about a binary format needs byte-level evidence from an owned copy. Write small fixtures for this
  repository instead of cutting them from game files.
- A `[StaticObjects]` verb the decoder does not know fails the run: decode it, or add it to the skipped verbs
  when the original ignores it too.
- Record provenance only in the fields the schema has.

## Errors in the pack

The pipeline converts what the pack holds and carries no patches for single files. An authoring error in a
rule table, a map or a text is fixed in the data pack. Our departures from the original's behavior that no
pack file can express belong in code.

Text of a community map is edited by an overlay in [`translations/`](../../translations/AGENTS.md). The pack
is the place for a text fix when:

- the text is the original's: a campaign map, `tutorial_001` to `tutorial_007`, or a map whose
  `opennorthland.json` names its original `game`. `stages/maps/provenance.ts` decides;
- it repairs the structure of a `briefings.txt`, such as a broken `[blockstart:...]` marker or picture tag;
- another map folder shares the map's `map.dat` and text, since an overlay would apply to both;
- it adds a string id the map lacks, which the translations check would report in an overlay.

A pack fix that changes a map's text or `map.dat` changes what its overlays are filed under and checked
against, so the overlays are pinned again with the pack's release.
