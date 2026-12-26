import { describe, expect, it } from 'vitest';
import { type GuiFrameName, guiClipName } from '../../src/gui/atlas-map.js';

describe('gui-atlas-map', () => {
  it('names the clip of a frame below its role and throws on an unknown name', () => {
    expect(guiClipName('overview_toggle_button')).toBe('window/overview_toggle/overview_toggle_button');
    // The runtime backstop for a caller that reached here with an unchecked string - the cast is
    // what such a caller looks like, since a typed one cannot compile.
    expect(() => guiClipName('does_not_exist' as GuiFrameName)).toThrow(/no frame named/);
  });
});
