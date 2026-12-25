import { describe, expect, it } from 'vitest';
import { actionOf, heldOf, type KeyPress } from '../../../src/entries/sprite/shortcuts.js';

function press(code: string, key: string, mods: Partial<KeyPress> = {}): KeyPress {
  return { code, key, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...mods };
}

describe('actionOf', () => {
  it('binds symbol keys by place, so a layout that types another character keeps them', () => {
    expect(actionOf(press('BracketRight', 'ą'))).toEqual({ kind: 'player', step: 1 });
    expect(actionOf(press('BracketRight', '}', { shiftKey: true }))).toEqual({ kind: 'random', step: 1 });
    expect(actionOf(press('Digit3', '#', { shiftKey: true }))).toBeNull();
    expect(actionOf(press('Numpad7', '7'))).toEqual({ kind: 'player-set', player: 7 });
    expect(actionOf(press('Numpad4', 'ArrowLeft'))).toBeNull();
  });

  it('binds letters by the typed key and leaves Ctrl and Alt chords to undo, redo and save', () => {
    expect(actionOf(press('KeyZ', 'r'))).toEqual({ kind: 'tool', tool: 'recolour' });
    expect(actionOf(press('KeyZ', 'Z', { ctrlKey: true, shiftKey: true }))).toEqual({ kind: 'redo' });
    expect(actionOf(press('KeyS', 's', { metaKey: true }))).toEqual({ kind: 'save' });
    expect(actionOf(press('Digit7', '/', { shiftKey: true }))).toEqual({ kind: 'filter' });
    expect(actionOf(press('KeyR', 'r', { altKey: true }))).toBeNull();
    expect(actionOf(press('KeyR', 'R', { shiftKey: true }))).toBeNull();
  });
});

describe('heldOf', () => {
  it('holds a view only on its unmodified key', () => {
    expect(heldOf(press('KeyC', 'c'))).toBe('team');
    expect(heldOf(press('KeyC', 'c', { ctrlKey: true }))).toBeNull();
  });
});
