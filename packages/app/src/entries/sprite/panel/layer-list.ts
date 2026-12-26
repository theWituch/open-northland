import { el } from '@open-northland/client-shell/overlay';
import type { FrameLayer, Progress } from '../view/layers.js';
import { button, labelledRow, setPressed } from './controls.js';

export interface LayerListState {
  readonly layers: readonly FrameLayer[];
  /** The ids drawn at the shown progress and not hidden. */
  readonly drawn: ReadonlySet<string>;
  readonly hidden: ReadonlySet<string>;
  readonly target: string;
  readonly progress: Progress;
  /** Whether the frame builds up, so a progress means something. */
  readonly builds: boolean;
}

export interface LayerListHandlers {
  readonly onTarget: (id: string) => void;
  readonly onHide: (id: string) => void;
  readonly onProgress: (progress: Progress) => void;
}

/** The pictures the frame is made of: which show, which one is painted, and the build progress. */
export function mountLayerList(
  parent: HTMLElement,
  handlers: LayerListHandlers,
): (state: LayerListState) => void {
  const rows = el('div', '');
  rows.dataset.part = 'layer-rows';
  const slider = el('input', 'flex:1;min-width:0');
  slider.type = 'range';
  slider.min = '0';
  slider.max = '100';
  slider.setAttribute('aria-label', 'build progress');
  slider.addEventListener('input', () => handlers.onProgress(Number(slider.value)));
  const percent = el('span', 'width:40px;text-align:right');
  const finished = button('finished', () => handlers.onProgress(null), 'show the finished building');
  const progressRow = labelledRow('built', slider, percent, finished);
  parent.append(rows, progressRow);

  return ({ layers, drawn, hidden, target, progress, builds }) => {
    rows.replaceChildren(
      ...layers.map(({ id, label, bob, pictures }) => {
        const row = el('div', 'display:flex;gap:4px;margin:2px 0');
        const off = hidden.has(id);
        const eye = button(off ? '–' : '●', () => handlers.onHide(id), off ? 'show' : 'hide');
        eye.setAttribute('aria-label', `${off ? 'show' : 'hide'} ${label}`);
        eye.style.opacity = drawn.has(id) ? '1' : '0.4';
        const place = pictures.placeOf(bob);
        const pick = button(
          `${label} · ${pictures.filled(bob) ? 'frame' : 'empty frame'} ${place?.frame ?? ''}`,
          () => handlers.onTarget(id),
          `paint this layer (T goes to the next)\n${pictures.fileOf(bob)?.path ?? pictures.path}`,
        );
        pick.style.flex = '1';
        pick.style.textAlign = 'left';
        pick.dataset.layer = id;
        setPressed(pick, id === target);
        row.append(eye, pick);
        return row;
      }),
    );
    progressRow.style.display = builds ? 'flex' : 'none';
    slider.value = String(progress ?? 100);
    percent.textContent = progress === null ? '—' : `${progress}%`;
    setPressed(finished, progress === null);
  };
}
