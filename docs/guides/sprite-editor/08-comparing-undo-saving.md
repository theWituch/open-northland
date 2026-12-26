# Comparing, undoing and saving

**Goal:** compare an edit with the file, take steps back, save, and see the result in the game.

## Compare with the frame last saved

Hold `` ` `` (the key left of `1`) to show the frame as the folder has it, or press `U` to keep it shown
until you press `U` again. Painting is off meanwhile.

![An edited frame, and the frame last saved while ` is held](images/saved-compare.webp)

## Undo and revert

- Ctrl+Z, or **undo**, takes back the last change, in whichever figure it was; the editor goes to a frame
  it changed. Ctrl+Y or Ctrl+Shift+Z, or **redo**, puts it back. A frame that something else has rewritten in
  the file since then stays as the file has it.
- **revert frame** goes back to the frame last saved, **revert clip** goes back to the painted layer
  of the whole clip last saved. Undo brings the changes back.

The history lasts until you close or reload the page, saving included.

## Save

Press Ctrl+S or the save button. Every changed clip file is written into the pack folder, and the message says
how many frames each one got.

![The save button with a change, and the message after saving](images/saved-message.webp)

Unsaved changes exist only in the page: the browser asks before it closes or reloads one that has any. Keep
an earlier version of a file with whatever tracks the pack folder; the editor makes no copies.

When something else writes a clip file of the open figure, the editor reads it again as you return to the page
and keeps your changes on top. If the same frames changed in both places, saving asks whether to take the
file's frames or to leave yours unsaved. It never writes over a change it has not shown you. New or
removed files, and a clip whose number of frames changed, show after a reload of the page.

## See it in the game

The game reads converted content, not the pack folder. Convert the figure you changed:

```bash
npm run sprites:convert -- objects/trees --data-root <the pack folder>
```

Then reload the game. [DEVELOPMENT.md](../../DEVELOPMENT.md) says what the command needs and how to go back
to the released pack.

**Next:** [Alpha and building stages](09-alpha-and-building-stages.md)
