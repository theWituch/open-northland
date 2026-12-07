import { el } from '@open-northland/client-shell/overlay';
import type { BandShade, ToolId } from '../frame/tools.js';
import { BANDS, paletteIndex, SHADES } from '../index-palette.js';
import { button, labelledRow, setPressed } from './controls.js';

export type EditLayer = 'body' | 'head';

export interface ToolbarState {
  readonly tool: ToolId;
  readonly brush: BandShade;
  readonly target: EditLayer;
  readonly onion: boolean;
  readonly unedited: boolean;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /** The palette the swatches show, 256 RGB triples: the target layer's, or the index view's. */
  readonly swatches: Uint8Array;
}

export interface ToolbarHandlers {
  readonly onTool: (tool: ToolId) => void;
  readonly onBrush: (brush: BandShade) => void;
  readonly onTarget: (target: EditLayer) => void;
  readonly onUndo: () => void;
  readonly onRedo: () => void;
  readonly onOnion: () => void;
  readonly onUnedited: () => void;
  readonly onResetFrame: () => void;
  readonly onResetAll: () => void;
}

/** Tools in bar order with their key. */
export const TOOL_KEYS: readonly { readonly tool: ToolId; readonly key: string; readonly label: string }[] = [
  { tool: 'pencil', key: 'b', label: 'pencil' },
  { tool: 'eraser', key: 'e', label: 'eraser' },
  { tool: 'recolour', key: 'r', label: 'recolour' },
  { tool: 'lighten', key: 'l', label: 'lighten' },
  { tool: 'darken', key: 'd', label: 'darken' },
  { tool: 'eyedropper', key: 'i', label: 'pick' },
];

const SWATCH_PX = 13;
const RGB = 3;
const SELECTED_OUTLINE = '#ffffff';

/** The tool bar, brush swatches and edit actions; the returned function shows the current state. */
export function mountToolbar(parent: HTMLElement, handlers: ToolbarHandlers): (state: ToolbarState) => void {
  const tools = TOOL_KEYS.map(({ tool, key, label }) => ({
    tool,
    b: button(label, () => handlers.onTool(tool), `${label} (${key.toUpperCase()})`),
  }));
  const toolRow = el('div', 'display:flex;flex-wrap:wrap;gap:4px;margin:3px 0');
  toolRow.append(...tools.map((t) => t.b));
  toolRow.dataset.part = 'tool-row';

  const body = button('body', () => handlers.onTarget('body'));
  const head = button('head', () => handlers.onTarget('head'));
  const brushLabel = el('span', 'margin-left:6px');

  const swatches = el('canvas', `display:block;margin:4px 0;cursor:crosshair;image-rendering:pixelated`);
  swatches.width = BANDS * SWATCH_PX;
  swatches.height = SHADES * SWATCH_PX;
  swatches.title = 'band (column) and shade (row, dark at the top)';
  swatches.dataset.part = 'swatches';
  swatches.addEventListener('click', (event) => {
    const band = Math.floor(event.offsetX / SWATCH_PX);
    const shade = Math.floor(event.offsetY / SWATCH_PX);
    if (band >= 0 && band < BANDS && shade >= 0 && shade < SHADES) handlers.onBrush({ band, shade });
  });

  const undo = button('undo', handlers.onUndo, 'undo (Ctrl+Z)');
  const redo = button('redo', handlers.onRedo, 'redo (Ctrl+Y)');
  const onion = button('onion', handlers.onOnion, 'onion skin of the neighbouring frames (O)');
  const unedited = button('unedited', handlers.onUnedited, 'show the served frame (U)');
  const actions = el('div', 'display:flex;flex-wrap:wrap;gap:4px;margin:6px 0 0');
  actions.dataset.part = 'actions';
  actions.append(
    undo,
    redo,
    onion,
    unedited,
    button('reset frame', handlers.onResetFrame, 'discard the edits of the shown frame'),
    button('reset all', handlers.onResetAll, 'discard every kept edit of the loaded atlases'),
  );

  parent.append(toolRow, labelledRow('paint into', body, head, brushLabel), swatches, actions);

  let drawn: { palette: Uint8Array; band: number; shade: number } | null = null;
  return (state) => {
    for (const t of tools) setPressed(t.b, t.tool === state.tool);
    setPressed(body, state.target === 'body');
    setPressed(head, state.target === 'head');
    setPressed(onion, state.onion);
    setPressed(unedited, state.unedited);
    undo.disabled = !state.canUndo;
    redo.disabled = !state.canRedo;
    const { band, shade } = state.brush;
    brushLabel.textContent = `band ${band} shade ${shade} (#${paletteIndex(band, shade)})`;
    if (drawn?.palette !== state.swatches || drawn.band !== band || drawn.shade !== shade) {
      drawSwatches(swatches, state.swatches, state.brush);
      drawn = { palette: state.swatches, band, shade };
    }
  };
}

function drawSwatches(canvas: HTMLCanvasElement, palette: Uint8Array, brush: BandShade): void {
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
  ctx.strokeRect(brush.band * SWATCH_PX + 1, brush.shade * SWATCH_PX + 1, SWATCH_PX - 2, SWATCH_PX - 2);
}
