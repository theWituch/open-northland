import { BUTTON_STYLE, el } from '@open-northland/client-shell/overlay';

/**
 * Ask what becomes of frames changed both here and in the file. True takes the file's frames and drops
 * the changes made here to them; false leaves everything as it is, unsaved.
 */
export function askAboutClash(path: string, frames: readonly number[]): Promise<boolean> {
  const dialog = el(
    'dialog',
    'max-width:460px;background:#1c160f;color:#e8dcc8;border:1px solid #6b5840;border-radius:8px;font:13px/1.5 ui-monospace,monospace',
  );
  dialog.dataset.part = 'clash';
  const listed =
    frames.slice(0, 12).join(', ') + (frames.length > 12 ? ` and ${frames.length - 12} more` : '');
  dialog.append(
    el('div', 'font-weight:700;margin-bottom:6px', 'The file changed too'),
    el(
      'div',
      'overflow-wrap:anywhere',
      `Something else rewrote ${path} and changed frames you changed here too: ${listed}. Nothing was written.`,
    ),
  );
  const theirs = el('button', BUTTON_STYLE, "Take the file's frames, drop mine");
  const cancel = el('button', BUTTON_STYLE, 'Cancel, keep mine unsaved');
  const row = el('div', 'display:flex;flex-wrap:wrap;gap:8px;margin-top:12px');
  row.append(cancel, theirs);
  dialog.append(row);
  document.body.append(dialog);
  return new Promise((resolve) => {
    let take = false;
    theirs.addEventListener('click', () => {
      take = true;
      dialog.close();
    });
    cancel.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(take);
    });
    dialog.showModal();
    cancel.focus();
  });
}
