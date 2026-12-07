import { PALETTE_COLOURS } from './index-palette.js';

const RGB = 3;
/** How bright an entry outside the team bands draws while the highlight shows. */
const DIMMED = 0.3;

/** One flag per palette index: whether its colour differs between `palettes` (256 RGB triples each). */
export function differingIndices(palettes: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(PALETTE_COLOURS);
  const [first, ...rest] = palettes;
  if (first === undefined) return out;
  for (let i = 0; i < PALETTE_COLOURS; i++) {
    const at = i * RGB;
    for (const p of rest) {
      if (p[at] !== first[at] || p[at + 1] !== first[at + 1] || p[at + 2] !== first[at + 2]) {
        out[i] = 1;
        break;
      }
    }
  }
  return out;
}

/** `palette` with every unflagged entry turned to a dim grey, so the flagged ones stand out. */
export function highlightIndices(palette: Uint8Array, flags: Uint8Array): Uint8Array {
  const out = palette.slice();
  for (let i = 0; i < PALETTE_COLOURS; i++) {
    if (flags[i] === 1) continue;
    const at = i * RGB;
    const grey = Math.round(
      (((palette[at] ?? 0) + (palette[at + 1] ?? 0) + (palette[at + 2] ?? 0)) / RGB) * DIMMED,
    );
    out.fill(grey, at, at + RGB);
  }
  return out;
}
