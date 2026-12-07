import type { ToolId } from './frame/tools.js';
import { TOOL_KEYS } from './panel/toolbar.js';

/** What a key press asks of the editor; Space and the held keys ({@link heldOf}) go elsewhere. */
export type EditorAction =
  | { readonly kind: 'frame'; readonly step: number }
  | { readonly kind: 'frame-edge'; readonly to: 'first' | 'last' }
  | { readonly kind: 'facing'; readonly step: number }
  | { readonly kind: 'player'; readonly step: number }
  | { readonly kind: 'player-set'; readonly player: number }
  | { readonly kind: 'random'; readonly step: number }
  | { readonly kind: 'shade'; readonly step: number }
  | { readonly kind: 'speed'; readonly step: number }
  | { readonly kind: 'tool'; readonly tool: ToolId }
  | {
      readonly kind:
        | 'swap-brush'
        | 'target'
        | 'fit'
        | 'loop'
        | 'onion'
        | 'unedited'
        | 'undo'
        | 'redo'
        | 'keep';
    };

/** A key shown while held: the team bands, or the served frame. */
export type HeldView = 'team' | 'served';

export const HELD_KEYS: Readonly<Record<HeldView, string>> = { team: 'KeyC', served: 'Backquote' };

export type KeyPress = Pick<KeyboardEvent, 'code' | 'key' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey'>;

/** Symbol keys bind by `code`, their place on the keyboard; letters by `key`, the tool's initial. */
export function actionOf(press: KeyPress): EditorAction | null {
  const { code, shiftKey: shift } = press;
  const key = press.key.toLowerCase();
  if (press.ctrlKey || press.metaKey) {
    if (key === 'z') return { kind: shift ? 'redo' : 'undo' };
    if (key === 'y') return { kind: 'redo' };
    if (key === 's') return { kind: 'keep' };
    return null;
  }
  if (press.altKey) return null;
  // A numpad key with NumLock off types End, ArrowDown and the like, not its digit.
  const digit = /^(?:Digit|Numpad)(\d)$/.exec(code)?.[1];
  if (digit !== undefined && !shift && (code.startsWith('Digit') || digit === press.key))
    return { kind: 'player-set', player: Number(digit) };
  switch (code) {
    case 'ArrowLeft':
      return { kind: 'frame', step: -1 };
    case 'ArrowRight':
      return { kind: 'frame', step: 1 };
    case 'Comma':
      return shift ? { kind: 'speed', step: -1 } : { kind: 'frame', step: -1 };
    case 'Period':
      return shift ? { kind: 'speed', step: 1 } : { kind: 'frame', step: 1 };
    case 'Home':
      return { kind: 'frame-edge', to: 'first' };
    case 'End':
      return { kind: 'frame-edge', to: 'last' };
    case 'ArrowUp':
      return { kind: 'facing', step: 1 };
    case 'ArrowDown':
      return { kind: 'facing', step: -1 };
    case 'BracketLeft':
      return shift ? { kind: 'random', step: -1 } : { kind: 'player', step: -1 };
    case 'BracketRight':
      return shift ? { kind: 'random', step: 1 } : { kind: 'player', step: 1 };
    case 'Minus':
    case 'NumpadSubtract':
      return { kind: 'shade', step: -1 };
    case 'Equal':
    case 'NumpadAdd':
      return { kind: 'shade', step: 1 };
    case 'Enter':
    case 'NumpadEnter':
      return { kind: 'loop' };
  }
  if (shift) return null;
  switch (key) {
    case 'x':
      return { kind: 'swap-brush' };
    case 't':
      return { kind: 'target' };
    case 'f':
      return { kind: 'fit' };
    case 'o':
      return { kind: 'onion' };
    case 'u':
      return { kind: 'unedited' };
  }
  const tool = TOOL_KEYS.find((t) => t.key === key);
  return tool === undefined ? null : { kind: 'tool', tool: tool.tool };
}

/** The view a held key shows, unmodified. */
export function heldOf(press: KeyPress): HeldView | null {
  if (press.ctrlKey || press.metaKey || press.altKey || press.shiftKey) return null;
  if (press.code === HELD_KEYS.team) return 'team';
  if (press.code === HELD_KEYS.served) return 'served';
  return null;
}

export const SHORTCUT_HELP = [
  'Space tap: colour / index view · hold: play',
  'Enter: loop playback · Shift+, / Shift+.: slower / faster',
  '←/→ or , / .: frame · Home/End: first/last',
  '↑/↓: facing',
  '[ / ]: player · 0–9: player n',
  'Shift+wheel: frame · Ctrl+wheel: player, back on release',
  '  (click or Enter while held keeps it)',
  'Shift+[ / Shift+]: random recipe',
  'hold C: team-colour pixels · hold `: served frame',
  'wheel over a list: step it',
  'Alt+click: pick · X: swap brush · - / =: shade',
  'Shift+click recolour: band in frame',
  'Ctrl+Shift+click recolour: band in whole clip',
  'T: body/head · F: fit · middle drag: pan · wheel: zoom',
  'O onion · U served frame · Ctrl+Z/Y undo/redo',
].join('\n');
