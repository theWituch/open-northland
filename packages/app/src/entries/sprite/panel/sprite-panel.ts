import { el } from '@open-northland/client-shell/overlay';
import { type FramePlace, type OpenSprite, stripAt } from '../workspace/open-sprite.js';
import { button, fillSelect, labelledRow, selectRow } from './controls.js';

/**
 * The screen facing each `CR_Hum_Body` block draws (`0 SW, 1 W, 2 NW, 3 NE, 4 E, 5 SE, 6 S, 7 N`,
 * source basis "Settler facing").
 */
const BLOCK_FACINGS: readonly string[] = ['SW', 'W', 'NW', 'NE', 'E', 'SE', 'S', 'N'];
const BY_ID = '';

export interface SpritePanelHandlers {
  /** Null asks for the library's frames by id. */
  readonly onUse: (key: string | null) => void;
  readonly onHead: (library: string) => void;
  readonly onPlace: (place: FramePlace) => void;
  readonly onStep: (step: number) => void;
  /** Show a bob by its id, empty slots included. */
  readonly onBob: (bob: number) => void;
}

/** How the library shows, and which frame. The returned function shows another sprite or place. */
export function mountSpritePanel(
  parent: HTMLElement,
  handlers: SpritePanelHandlers,
): (sprite: OpenSprite, place: FramePlace, bob: number | undefined) => void {
  let current: FramePlace = { clip: 0, dir: 0, frame: 0 };
  const title = el('div', 'overflow-wrap:anywhere;margin-bottom:4px');
  title.dataset.part = 'library-name';
  const use = selectRow('used as', [], '', (key) => handlers.onUse(key === BY_ID ? null : key), {
    wheel: false,
  });
  const head = selectRow('head', [], '', handlers.onHead, { wheel: false });
  const clip = selectRow('clip', [], '0', (value) =>
    handlers.onPlace({ ...current, clip: Number(value), frame: 0 }),
  );
  const facing = selectRow('facing', [], '0', (value) =>
    handlers.onPlace({ ...current, dir: Number(value) }),
  );
  const frameLabel = el('span', 'flex:1;text-align:center');
  const bobInput = el(
    'input',
    'width:64px;background:#2a2219;color:#e8dcc8;border:1px solid #6b5840;border-radius:4px;padding:2px 4px;font:12px ui-monospace,monospace',
  );
  bobInput.type = 'number';
  bobInput.title = 'the bob id: type one to go to it';
  bobInput.setAttribute('aria-label', 'bob id');
  bobInput.addEventListener('change', () => {
    if (bobInput.value !== '') handlers.onBob(Number(bobInput.value));
    bobInput.blur();
  });
  const frames = labelledRow(
    'frame',
    button('◀', () => handlers.onStep(-1), 'previous frame (←)'),
    frameLabel,
    button('▶', () => handlers.onStep(1), 'next frame (→)'),
    bobInput,
  );
  parent.append(title, use.row, head.row, clip.row, facing.row, frames);

  let shown: OpenSprite | null = null;
  return (sprite, place, bob) => {
    current = place;
    if (sprite !== shown) {
      shown = sprite;
      title.textContent = sprite.library.path;
      fillSelect(
        use.select,
        [
          ...sprite.uses.map(({ key, label }) => ({ value: key, label })),
          { value: BY_ID, label: 'every frame by id' },
        ],
        sprite.use?.key ?? BY_ID,
      );
      const heads = sprite.use?.heads ?? [];
      fillSelect(
        head.select,
        [...new Set(heads)].map((path) => ({ value: path, label: path.slice(path.lastIndexOf('/') + 1) })),
        sprite.head ?? '',
      );
      head.row.style.display = heads.length === 0 ? 'none' : 'flex';
      fillSelect(
        clip.select,
        sprite.clips.map(({ label }, at) => ({ value: String(at), label })),
        '0',
      );
      clip.row.style.display = sprite.clips.length > 1 ? 'flex' : 'none';
    }
    clip.select.value = String(place.clip);
    const strips = sprite.clips[place.clip]?.strips ?? [];
    const named = sprite.use?.kind === 'people' && strips.length === BLOCK_FACINGS.length;
    fillSelect(
      facing.select,
      strips.map((_, dir) => ({
        value: String(dir),
        label: named ? `${BLOCK_FACINGS[dir]} (${dir})` : `facing ${dir}`,
      })),
      String(place.dir),
    );
    facing.row.style.display = strips.length > 1 ? 'flex' : 'none';
    const count = stripAt(sprite.clips, place).length;
    frameLabel.textContent = count === 0 ? 'none' : `${place.frame + 1} / ${count}`;
    if (document.activeElement !== bobInput) bobInput.value = bob === undefined ? '' : String(bob);
  };
}
