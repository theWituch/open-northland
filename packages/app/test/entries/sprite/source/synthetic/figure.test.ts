import { describe, expect, it } from 'vitest';
import { clipBobs } from '../../../../../src/entries/sprite/selection.js';
import {
  DEMO_CLIPS,
  DEMO_HEADS,
  demoSheets,
} from '../../../../../src/entries/sprite/source/synthetic/figure.js';
import { DEMO_BAND } from '../../../../../src/entries/sprite/source/synthetic/palettes.js';

const TEXEL_BYTES = 2;
const sheets = demoSheets();
const all = [sheets.body, ...DEMO_HEADS.map((h) => sheets.heads[h])];

describe('demoSheets', () => {
  it('lays out every clip bob, inside its page, in body and heads alike', () => {
    const bobs = DEMO_CLIPS.flatMap((clip) => clipBobs(clip).body);
    for (const sheet of all) {
      expect(sheet.bytes).toHaveLength(sheet.width * sheet.height * TEXEL_BYTES);
      const ids = new Set(sheet.frames.map((f) => f.bobId));
      for (const bob of bobs) expect(ids.has(bob)).toBe(true);
      for (const { rect } of sheet.frames) {
        expect(rect.x + rect.width).toBeLessThanOrEqual(sheet.width);
        expect(rect.y + rect.height).toBeLessThanOrEqual(sheet.height);
      }
    }
  });

  it('draws the team band and soft edges on the body', () => {
    const bands = new Set<number>();
    const coverages = new Set<number>();
    for (let i = 0; i < sheets.body.bytes.length; i += TEXEL_BYTES) {
      const coverage = sheets.body.bytes[i + 1] ?? 0;
      if (coverage === 0) continue;
      bands.add(Math.floor((sheets.body.bytes[i] ?? 0) / 16));
      coverages.add(coverage);
    }
    expect(bands.has(DEMO_BAND.team)).toBe(true);
    expect(coverages.size).toBeGreaterThan(1);
  });
});
