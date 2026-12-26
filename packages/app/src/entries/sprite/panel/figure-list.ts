import { el } from '@open-northland/client-shell/overlay';
import { type FigureEntry, type FigureGroup, filterGroups } from '../workspace/figure-groups.js';

const INPUT_STYLE = [
  'width:100%',
  'box-sizing:border-box',
  'background:#2a2219',
  'color:#e8dcc8',
  'border:1px solid #6b5840',
  'border-radius:4px',
  'padding:4px 6px',
  'font:12px ui-monospace,monospace',
].join(';');
const ROW_STYLE = [
  'display:block',
  'width:100%',
  'box-sizing:border-box',
  'text-align:left',
  'cursor:pointer',
  'background:none',
  'color:inherit',
  'border:0',
  'border-radius:4px',
  'padding:2px 6px',
  'font:12px/1.4 ui-monospace,monospace',
  'white-space:nowrap',
  'overflow:hidden',
  'text-overflow:ellipsis',
].join(';');
const NO_RULE = 'no rule names it';
const GROUP_STYLE = 'margin:8px 0 2px;font-weight:700;cursor:pointer';

export interface FigureListPanel {
  /** Mark the open figure, showing its group. */
  select(folder: string): void;
  /** Mark the figures with unsaved changes. */
  mark(dirty: ReadonlySet<string>): void;
  focusFilter(): void;
}

/** Every figure of the pack under its folder, cut by a filter over names and uses. */
export function mountFigureList(
  parent: HTMLElement,
  groups: readonly FigureGroup[],
  onOpen: (folder: string) => void,
): FigureListPanel {
  const filter = el('input', INPUT_STYLE);
  filter.type = 'search';
  filter.placeholder = 'filter by name or use ( / )';
  filter.setAttribute('aria-label', 'filter the figures');
  const list = el('div', 'flex:1;min-height:0;overflow-y:auto;margin-top:6px');
  list.dataset.part = 'figures';
  parent.append(filter, list);

  let open = '';
  let dirty: ReadonlySet<string> = new Set();
  const folded = new Set(groups.map(({ title }) => title));
  const rows = new Map<string, HTMLButtonElement>();

  const show = (): void => {
    const filtering = filter.value.trim() !== '';
    const shown = filterGroups(groups, filter.value);
    rows.clear();
    list.replaceChildren(
      ...shown.map(({ title, entries }) => {
        const box = el('details', '');
        const heading = el('summary', GROUP_STYLE, `${title} (${entries.length})`);
        box.append(heading);
        const fill = (): void => {
          if (box.childElementCount === 1) box.append(...entries.map(row));
          restyle();
        };
        box.open = filtering || !folded.has(title);
        if (box.open) fill();
        box.addEventListener('toggle', () => {
          if (box.open) fill();
          if (filter.value.trim() !== '') return;
          if (box.open) folded.delete(title);
          else folded.add(title);
        });
        return box;
      }),
      ...(shown.length === 0 ? [el('div', 'opacity:0.7;padding:6px', 'No figure matches.')] : []),
    );
  };

  const row = ({ folder, name, labels }: FigureEntry): HTMLElement => {
    const button = el('button', ROW_STYLE);
    button.type = 'button';
    button.title = [folder, ...(labels.length > 0 ? labels : [NO_RULE])].join('\n');
    button.dataset.figure = folder;
    button.append(el('span', '', name));
    const more = labels.length > 1 ? ` +${labels.length - 1}` : '';
    button.append(el('span', 'opacity:0.55', `  ${labels[0] ?? NO_RULE}${more}`));
    button.addEventListener('click', () => onOpen(folder));
    rows.set(folder, button);
    return button;
  };

  const restyle = (): void => {
    for (const [folder, button] of rows) {
      const on = folder === open;
      button.style.background = on ? '#6b5840' : 'none';
      button.setAttribute('aria-current', String(on));
      button.style.color = dirty.has(folder) ? '#ffd24a' : 'inherit';
    }
  };

  filter.addEventListener('input', show);
  filter.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    filter.value = '';
    show();
    filter.blur();
  });
  show();
  return {
    select: (folder) => {
      open = folder;
      const group = groups.find(({ entries }) => entries.some((entry) => entry.folder === folder));
      if (group !== undefined && folded.delete(group.title)) show();
      restyle();
      rows.get(folder)?.scrollIntoView({ block: 'nearest' });
    },
    mark: (next) => {
      dirty = next;
      restyle();
    },
    focusFilter: () => {
      filter.focus();
      filter.select();
    },
  };
}
