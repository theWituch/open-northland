import { el } from '@open-northland/client-shell/overlay';
import type { GalleryClip } from '@open-northland/render';
import { type SpriteSelection, stripLength } from '../selection.js';
import { button, fillSelect, labelledRow, type SelectOption, selectRow } from './controls.js';

/**
 * The screen facing each `CR_Hum_Body` block draws (`0 SW, 1 W, 2 NW, 3 NE, 4 E, 5 SE, 6 S, 7 N`,
 * source basis "Settler facing").
 */
const BLOCK_FACINGS: readonly string[] = ['SW', 'W', 'NW', 'NE', 'E', 'SE', 'S', 'N'];

export interface SelectorChoices {
  readonly tribes: readonly SelectOption[];
  readonly looks: readonly SelectOption[];
  readonly heads: readonly SelectOption[];
  readonly clips: readonly GalleryClip[];
}

/**
 * Tribe, look and head reload the page (they load other atlases); clip, facing and frame change live
 * through `onSelect`. The returned function shows a selection made elsewhere (the frame keys).
 */
export function mountSelectors(
  parent: HTMLElement,
  choices: SelectorChoices,
  selection: SpriteSelection,
  handlers: {
    readonly onReload: (selection: SpriteSelection) => void;
    readonly onSelect: (selection: SpriteSelection) => void;
  },
): (selection: SpriteSelection) => void {
  let current = selection;
  const clipOptions = choices.clips.map((c, i) => ({ value: String(i), label: c.label }));
  const reset = { head: 0, clip: 0, dir: 0, frame: 0 };
  // Another tribe's looks are other jobs: no look matches, so its first one shows.
  const reloads = { wheel: false };
  const tribe = selectRow(
    'tribe',
    choices.tribes,
    String(current.tribe),
    (t) => handlers.onReload({ ...current, ...reset, tribe: Number(t), look: 0 }),
    reloads,
  );
  const look = selectRow(
    'look',
    choices.looks,
    String(current.look),
    (l) => handlers.onReload({ ...current, ...reset, look: Number(l) }),
    reloads,
  );
  const head = selectRow(
    'head',
    choices.heads,
    String(current.head),
    (h) => handlers.onReload({ ...current, head: Number(h) }),
    reloads,
  );
  const clip = selectRow('clip', clipOptions, String(current.clip), (c) =>
    handlers.onSelect({ ...current, clip: Number(c), frame: 0 }),
  );
  const facing = selectRow('facing', [], String(current.dir), (d) =>
    handlers.onSelect({ ...current, dir: Number(d) }),
  );
  const frameLabel = el('span', 'flex:1;text-align:center');
  const step = (delta: number) => () => {
    const length = stripOf(choices.clips, current);
    handlers.onSelect({ ...current, frame: (current.frame + delta + length) % length });
  };
  const frameRow = labelledRow(
    'frame',
    button('◀', step(-1), 'previous frame (←)'),
    frameLabel,
    button('▶', step(1), 'next frame (→)'),
  );
  parent.append(tribe.row, look.row, head.row, clip.row, facing.row, frameRow);

  const show = (next: SpriteSelection): void => {
    current = next;
    clip.select.value = String(next.clip);
    const dirs = choices.clips[next.clip]?.dirs ?? 1;
    const facings = Array.from({ length: dirs }, (_, d) => ({
      value: String(d),
      label: dirs === 1 ? 'single' : `${BLOCK_FACINGS[d] ?? d} (${d})`,
    }));
    fillSelect(facing.select, facings, String(next.dir));
    frameLabel.textContent = `${next.frame + 1} / ${stripOf(choices.clips, next)}`;
  };
  show(selection);
  return show;
}

function stripOf(clips: readonly GalleryClip[], selection: SpriteSelection): number {
  const clip = clips[selection.clip];
  return clip === undefined ? 1 : stripLength(clip);
}
