import { type EditorTool, TOOL_KEYS } from './panel/toolbar.js';

/** The actions that only change how the editor shows or paints. */
export type SettingAction =
  | { readonly kind: 'shade'; readonly step: number }
  | { readonly kind: 'tool'; readonly tool: EditorTool }
  | { readonly kind: 'swap-brush' | 'onion' | 'shadows' | 'ghosts' | 'saved' };

/** What a key press asks of the editor; Space and the held keys ({@link heldOf}) go elsewhere. */
export type EditorAction =
  | { readonly kind: 'frame'; readonly step: number }
  | { readonly kind: 'frame-edge'; readonly to: 'first' | 'last' }
  | { readonly kind: 'facing'; readonly step: number }
  | { readonly kind: 'player'; readonly step: number }
  | { readonly kind: 'player-set'; readonly player: number }
  | { readonly kind: 'random'; readonly step: number }
  | { readonly kind: 'speed'; readonly step: number }
  | SettingAction
  /** One native pixel, for the move tool. */
  | { readonly kind: 'nudge'; readonly dx: number; readonly dy: number }
  | {
      readonly kind: 'target' | 'fit' | 'loop' | 'channel' | 'grid' | 'filter' | 'undo' | 'redo' | 'save';
    };

/** A key shown while held: the team bands, or the frame last saved. */
export type HeldView = 'team' | 'saved';

export const HELD_KEYS: Readonly<Record<HeldView, string>> = { team: 'KeyC', saved: 'Backquote' };

export type KeyPress = Pick<KeyboardEvent, 'code' | 'key' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey'>;

/** Symbol keys bind by `code`, their place on the keyboard; letters by `key`, the tool's initial. */
export function actionOf(press: KeyPress): EditorAction | null {
  const { code, shiftKey: shift } = press;
  const key = press.key.toLowerCase();
  if (press.ctrlKey || press.metaKey) {
    if (key === 'z') return { kind: shift ? 'redo' : 'undo' };
    if (key === 'y') return { kind: 'redo' };
    if (key === 's') return { kind: 'save' };
    return null;
  }
  if (press.altKey) return null;
  // A numpad key with NumLock off types End, ArrowDown and the like, not its digit.
  const digit = /^(?:Digit|Numpad)(\d)$/.exec(code)?.[1];
  if (digit !== undefined && !shift && (code.startsWith('Digit') || digit === press.key))
    return { kind: 'player-set', player: Number(digit) };
  switch (code) {
    case 'ArrowLeft':
      return shift ? { kind: 'nudge', dx: -1, dy: 0 } : { kind: 'frame', step: -1 };
    case 'ArrowRight':
      return shift ? { kind: 'nudge', dx: 1, dy: 0 } : { kind: 'frame', step: 1 };
    case 'Comma':
      return shift ? { kind: 'speed', step: -1 } : { kind: 'frame', step: -1 };
    case 'Period':
      return shift ? { kind: 'speed', step: 1 } : { kind: 'frame', step: 1 };
    case 'Home':
      return { kind: 'frame-edge', to: 'first' };
    case 'End':
      return { kind: 'frame-edge', to: 'last' };
    case 'ArrowUp':
      return shift ? { kind: 'nudge', dx: 0, dy: -1 } : { kind: 'facing', step: 1 };
    case 'ArrowDown':
      return shift ? { kind: 'nudge', dx: 0, dy: 1 } : { kind: 'facing', step: -1 };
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
  if (press.key === '/') return { kind: 'filter' };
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
    case 's':
      return { kind: 'shadows' };
    case 'h':
      return { kind: 'ghosts' };
    case 'v':
      return { kind: 'channel' };
    case 'g':
      return { kind: 'grid' };
    case 'u':
      return { kind: 'saved' };
  }
  const tool = TOOL_KEYS.find((t) => t.key === key);
  return tool === undefined ? null : { kind: 'tool', tool: tool.tool };
}

/** The view a held key shows, unmodified. */
export function heldOf(press: KeyPress): HeldView | null {
  if (press.ctrlKey || press.metaKey || press.altKey || press.shiftKey) return null;
  if (press.code === HELD_KEYS.team) return 'team';
  if (press.code === HELD_KEYS.saved) return 'saved';
  return null;
}

export const SHORTCUT_HELP = [
  'Ctrl+S: save every changed library · /: filter the list',
  'Space tap: colour / index view · hold: play',
  'Enter: loop playback · Shift+, / Shift+.: slower / faster',
  '←/→ or , / .: frame · Home/End: first/last · G: all frames',
  '↑/↓: facing',
  '[ / ]: player · 0–9: player n',
  'Shift+wheel: frame · Ctrl+wheel: player, back on release',
  '  (click or Enter while held keeps it)',
  'Shift+[ / Shift+]: random recipe',
  'hold C: team-colour pixels · hold `: the frame last saved',
  'wheel over a list: step it',
  'Alt+click: pick colour and layer · X: swap brush · - / =: shade',
  'Shift+click recolour: band in frame',
  'Ctrl+Shift+click recolour: band in whole clip',
  'M, then drag or Shift+arrows: move the frame · Ctrl+drag: whole clip',
  'T: next layer · V: colour / second byte',
  'F: fit · middle drag: pan · wheel: zoom',
  'O onion · S shadow · H hidden pixels · U last saved',
  'Ctrl+Z/Y: undo/redo',
].join('\n');
