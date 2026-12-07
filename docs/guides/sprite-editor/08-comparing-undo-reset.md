# Comparing, undoing and resetting

**Goal:** compare an edit with the original frame, take steps back, and discard edits.

**Open:** `?sprite&source=synthetic&dir=6`

![The edit actions](images/actions.webp)

## Compare with the served frame

The *served* frame is the frame as the game ships it, before any edit.

- Hold `` ` `` (the key left of `1`) to show the served frame; release it to return to your edit.
- Press `U`, or click **unedited**, to keep the served frame shown until you press it again.

Painting is off while the served frame shows.

![An edited frame, and the served frame while ` is held](images/served-compare.webp)

## Undo and redo

- Ctrl+Z, or **undo**, takes back the last change: a stroke, a band recolouring or a frame reset.
- Ctrl+Y or Ctrl+Shift+Z, or **redo**, puts it back.

The buttons are greyed out when there is nothing to undo or redo. The history lasts until the page
reloads; the edits themselves stay.

## Reset

- **reset frame** puts back the served body and head of the shown frame. One Ctrl+Z undoes it.
- **reset all** discards every kept edit of the atlases the page has loaded, every frame and clip of
  this body and head, and clears the history: it cannot be undone.

## Saving

There is nothing to save: each change is kept as it lands (see
[Where edits go](README.md#where-edits-go)). Ctrl+S does nothing in the editor, so it cannot save
the page by accident. A frame put back to its served state, by undo or reset, is no longer kept as an
edit.

**Next:** [Shortcuts by task](09-shortcuts.md)
