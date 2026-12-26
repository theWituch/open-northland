import { el } from '@open-northland/client-shell/overlay';
import type { SecondByte } from '../document/picture.js';
import type { Brush, Channel, ToolId } from '../document/tools.js';
import { BANDS, paletteIndex, SHADES } from '../index-palette.js';
import { button, labelledRow, selectRow, setPressed } from './controls.js';

/** The painting tools and the one that moves a whole frame. */
export type EditorTool = ToolId | 'move';

export interface ToolbarState {
  readonly tool: EditorTool;
  readonly channel: Channel;
  readonly brush: Brush;
  readonly size: number;
  /** What the painted frame's second byte means; null when it has none. */
  readonly meaning: SecondByte | null;
  /** Whether no rule says so, and the person may. */
  readonly meaningOpen: boolean;
  readonly onion: boolean;
  readonly shadows: boolean;
  readonly ghosts: boolean;
  readonly saved: boolean;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /** Why the painted layer cannot be changed, or null. */
  readonly locked: string | null;
  /** The layer's slot holds no frame yet. */
  readonly empty: boolean;
  /** The palette the swatches show, 256 RGB triples. */
  readonly swatches: Uint8Array;
}

export interface ToolbarHandlers {
  readonly onTool: (tool: EditorTool) => void;
  readonly onChannel: (channel: Channel) => void;
  readonly onBrush: (brush: Brush) => void;
  readonly onSize: (size: number) => void;
  readonly onMeaning: (meaning: SecondByte) => void;
  readonly onUndo: () => void;
  readonly onRedo: () => void;
  readonly onOnion: () => void;
  readonly onShadows: () => void;
  readonly onGhosts: () => void;
  readonly onSaved: () => void;
  readonly onNewFrame: () => void;
  readonly onRevertFrame: () => void;
  readonly onRevertClip: () => void;
}

/** Tools in bar order with their key. */
export const TOOL_KEYS: readonly {
  readonly tool: EditorTool;
  readonly key: string;
  readonly label: string;
}[] = [
  { tool: 'pencil', key: 'b', label: 'pencil' },
  { tool: 'eraser', key: 'e', label: 'eraser' },
  { tool: 'recolour', key: 'r', label: 'recolour' },
  { tool: 'lighten', key: 'l', label: 'lighten' },
  { tool: 'darken', key: 'd', label: 'darken' },
  { tool: 'eyedropper', key: 'i', label: 'pick' },
  { tool: 'move', key: 'm', label: 'move' },
];

const BRUSH_SIZES: readonly number[] = [1, 3, 7];
const SWATCH_PX = 13;
const RGB = 3;
const SELECTED_OUTLINE = '#ffffff';
const WRAP_ROW = 'display:flex;flex-wrap:wrap;gap:4px;margin:3px 0';
const SECOND_NAMES: Readonly<Record<SecondByte, string>> = { alpha: 'alpha', time: 'build time' };

/** The tools, the brush and the edit actions; the returned function shows the current state. */
export function mountToolbar(parent: HTMLElement, handlers: ToolbarHandlers): (state: ToolbarState) => void {
  let current: ToolbarState | null = null;
  const tools = TOOL_KEYS.map(({ tool, key, label }) => ({
    tool,
    b: button(label, () => handlers.onTool(tool), `${label} (${key.toUpperCase()})`),
  }));
  const toolRow = el('div', WRAP_ROW);
  toolRow.append(...tools.map((t) => t.b));
  toolRow.dataset.part = 'tool-row';

  const sizes = BRUSH_SIZES.map((size) => ({
    size,
    b: button(`${size}`, () => handlers.onSize(size), `a brush of ${size} × ${size} pixels`),
  }));
  const colour = button('colour', () => handlers.onChannel('colour'), 'paint colours (V)');
  const second = button('alpha', () => handlers.onChannel('second'), 'paint the second byte (V)');
  const channelRow = labelledRow('paint', colour, second);
  const meaning = selectRow(
    '2nd byte',
    [
      { value: 'alpha', label: SECOND_NAMES.alpha },
      { value: 'time', label: SECOND_NAMES.time },
    ],
    'alpha',
    (value) => handlers.onMeaning(value === 'time' ? 'time' : 'alpha'),
  );

  const brushLabel = el('div', 'margin-top:4px');
  brushLabel.dataset.part = 'brush';
  const swatches = el('canvas', 'display:block;margin:4px 0;cursor:crosshair;image-rendering:pixelated');
  swatches.width = BANDS * SWATCH_PX;
  swatches.height = SHADES * SWATCH_PX;
  swatches.title = 'band (column) and shade (row)';
  swatches.dataset.part = 'swatches';
  swatches.addEventListener('click', (event) => {
    if (current === null) return;
    const band = Math.floor(event.offsetX / SWATCH_PX);
    const shade = Math.floor(event.offsetY / SWATCH_PX);
    if (band >= 0 && band < BANDS && shade >= 0 && shade < SHADES)
      handlers.onBrush({ ...current.brush, band, shade });
  });

  const secondSlider = el('input', 'flex:1;min-width:0');
  secondSlider.type = 'range';
  secondSlider.min = '0';
  secondSlider.max = '255';
  secondSlider.setAttribute('aria-label', 'second byte of the brush');
  secondSlider.addEventListener('input', () => {
    if (current !== null) handlers.onBrush({ ...current.brush, second: Number(secondSlider.value) });
  });
  const secondValue = el('span', 'width:32px;text-align:right');
  const secondRow = labelledRow('of brush', secondSlider, secondValue);
  const secondLabel = secondRow.firstElementChild;

  const undo = button('undo', handlers.onUndo, 'undo (Ctrl+Z)');
  const redo = button('redo', handlers.onRedo, 'redo (Ctrl+Y)');
  const onion = button('onion', handlers.onOnion, 'the neighbouring frames, faint (O)');
  const shadows = button('shadow', handlers.onShadows, 'show shadows (S)');
  const ghosts = button('hidden', handlers.onGhosts, 'show pixels the game does not, faint (H)');
  const saved = button('last saved', handlers.onSaved, 'show the frame as the folder has it (U)');
  const newFrame = button('new frame here', handlers.onNewFrame, 'make a frame in this empty slot');
  const revertFrame = button('revert frame', handlers.onRevertFrame, 'back to the frame last saved');
  const revertClip = button(
    'revert clip',
    handlers.onRevertClip,
    'back to the painted layer of the clip last saved; undo brings the changes back',
  );
  const views = el('div', WRAP_ROW);
  views.dataset.part = 'views';
  views.append(onion, shadows, ghosts, saved);
  const actions = el('div', WRAP_ROW);
  actions.dataset.part = 'actions';
  actions.append(undo, redo, newFrame, revertFrame, revertClip);
  const lock = el('div', 'margin:4px 0;color:#ffd24a');
  parent.append(
    lock,
    toolRow,
    labelledRow('brush size', ...sizes.map(({ b }) => b)),
    channelRow,
    meaning.row,
    brushLabel,
    swatches,
    secondRow,
    views,
    actions,
  );

  let drawn: { palette: Uint8Array; band: number; shade: number } | null = null;
  return (state) => {
    current = state;
    lock.textContent = state.locked ?? '';
    lock.hidden = state.locked === null;
    for (const t of tools) setPressed(t.b, t.tool === state.tool);
    for (const s of sizes) setPressed(s.b, s.size === state.size);
    setPressed(colour, state.channel === 'colour');
    setPressed(second, state.channel === 'second');
    const { meaning: means } = state;
    channelRow.style.display = means === null ? 'none' : 'flex';
    secondRow.style.display = means === null ? 'none' : 'flex';
    meaning.row.style.display = means !== null && state.meaningOpen ? 'flex' : 'none';
    if (means !== null) {
      second.textContent = SECOND_NAMES[means];
      if (secondLabel !== null) secondLabel.textContent = SECOND_NAMES[means];
      meaning.select.value = means;
    }
    setPressed(onion, state.onion);
    setPressed(shadows, state.shadows);
    setPressed(ghosts, state.ghosts);
    setPressed(saved, state.saved);
    undo.disabled = !state.canUndo;
    redo.disabled = !state.canRedo;
    newFrame.style.display = state.empty && state.locked === null ? '' : 'none';
    const { band, shade, second: value } = state.brush;
    brushLabel.textContent = `band ${band} shade ${shade} (#${paletteIndex(band, shade)})`;
    secondSlider.value = String(value);
    secondValue.textContent = String(value);
    if (drawn?.palette !== state.swatches || drawn.band !== band || drawn.shade !== shade) {
      drawSwatches(swatches, state.swatches, band, shade);
      drawn = { palette: state.swatches, band, shade };
    }
  };
}

function drawSwatches(
  canvas: HTMLCanvasElement,
  palette: Uint8Array,
  brushBand: number,
  brushShade: number,
): void {
  const ctx = canvas.getContext('2d');
  if (ctx === null) return;
  for (let band = 0; band < BANDS; band++) {
    for (let shade = 0; shade < SHADES; shade++) {
      const at = paletteIndex(band, shade) * RGB;
      ctx.fillStyle = `rgb(${palette[at] ?? 0},${palette[at + 1] ?? 0},${palette[at + 2] ?? 0})`;
      ctx.fillRect(band * SWATCH_PX, shade * SWATCH_PX, SWATCH_PX, SWATCH_PX);
    }
  }
  ctx.strokeStyle = SELECTED_OUTLINE;
  ctx.lineWidth = 2;
  ctx.strokeRect(brushBand * SWATCH_PX + 1, brushShade * SWATCH_PX + 1, SWATCH_PX - 2, SWATCH_PX - 2);
}
