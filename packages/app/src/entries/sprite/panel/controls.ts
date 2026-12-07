import { BUTTON_STYLE, el } from '@open-northland/client-shell/overlay';
import { WheelSteps } from '../wheel-steps.js';

/** Plain-DOM pieces the editor panel's sections share. */

const SELECT_STYLE = [
  'flex:1',
  'min-width:0',
  'background:#2a2219',
  'color:#e8dcc8',
  'border:1px solid #6b5840',
  'border-radius:4px',
  'padding:2px 4px',
  'font:12px ui-monospace,monospace',
].join(';');
const ROW_STYLE = 'display:flex;align-items:center;gap:6px;margin:3px 0';
const LABEL_STYLE = 'flex:0 0 72px;opacity:0.75';
const SECTION_STYLE = 'margin-top:10px;padding-top:8px;border-top:1px solid #4a3d2c';

export interface SelectOption {
  readonly value: string;
  readonly label: string;
}

/**
 * A labelled `<select>` row; `onChange` hears the chosen value, also when the wheel over it steps
 * through the options. `wheel: false` leaves a select whose change reloads the page to clicks.
 */
export function selectRow(
  label: string,
  options: readonly SelectOption[],
  value: string,
  onChange: (value: string) => void,
  { wheel = true }: { readonly wheel?: boolean } = {},
): { readonly row: HTMLElement; readonly select: HTMLSelectElement } {
  const select = el('select', SELECT_STYLE);
  fillSelect(select, options, value);
  select.addEventListener('change', () => onChange(select.value));
  if (wheel) stepOnWheel(select, onChange);
  return { row: labelledRow(label, select), select };
}

function stepOnWheel(select: HTMLSelectElement, onChange: (value: string) => void): void {
  const steps = new WheelSteps();
  select.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      const next = Math.min(
        select.options.length - 1,
        Math.max(0, select.selectedIndex + steps.take(event, event.timeStamp)),
      );
      if (next === select.selectedIndex || next < 0) return;
      select.selectedIndex = next;
      onChange(select.value);
    },
    { passive: false },
  );
}

export function fillSelect(select: HTMLSelectElement, options: readonly SelectOption[], value: string): void {
  select.replaceChildren(
    ...options.map((o) => {
      const option = document.createElement('option');
      option.value = o.value;
      option.textContent = o.label;
      return option;
    }),
  );
  select.value = value;
}

/** `data-row` names the row by its label, for the documentation screenshots to find it. */
export function labelledRow(label: string, ...controls: HTMLElement[]): HTMLElement {
  const row = el('div', ROW_STYLE);
  row.dataset.row = label;
  row.append(el('span', LABEL_STYLE, label), ...controls);
  return row;
}

export function button(label: string, onClick: () => void, title?: string): HTMLButtonElement {
  const b = el('button', BUTTON_STYLE, label);
  if (title !== undefined) b.title = title;
  b.addEventListener('click', onClick);
  return b;
}

/** Mark a toggle or tool button as on. */
export function setPressed(b: HTMLButtonElement, on: boolean): void {
  b.style.background = on ? '#6b5840' : '#3a2f22';
  b.style.fontWeight = on ? '700' : '400';
  b.setAttribute('aria-pressed', String(on));
}

/** `data-part` names the section by its lower-cased title. */
export function section(title: string, ...children: HTMLElement[]): HTMLElement {
  const box = el('div', SECTION_STYLE);
  box.dataset.part = title.toLowerCase();
  box.append(el('div', 'font-weight:700;margin-bottom:4px', title), ...children);
  return box;
}
