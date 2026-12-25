import {
  type Bmd,
  BOB_TYPE_1BIT,
  BOB_TYPE_8BIT,
  BOB_TYPE_DOUBLE8BIT,
  BOB_TYPE_EMPTY,
  type BobRecord,
  PACKED_OFFSET_MASK,
  PACKED_X_SHIFT,
} from './container.js';
import { type BobFrame, LINE_CONTROL_EMPTY } from './frame.js';

/** The longest run one control byte can count. */
const MAX_RUN = 0x7f;
const SKIP_FLAG = 0x80;
/** The last column a line may start at: its line-control field is 10 bits wide. */
const MAX_X_MIN = 0x3ff;

/** A new picture for one bob slot. */
export interface BobReplacement {
  readonly type: number;
  /** Draw offset from the entity's anchor. */
  readonly x: number;
  readonly y: number;
  /**
   * The picture as `decodeBobFrame(bmd, index, 'time')` reads it: a nonzero `mask` marks a drawn pixel and
   * `time` holds the second byte whatever it means. The `'alpha'` reading loses pixels drawn with alpha 0.
   */
  readonly frame: BobFrame;
}

/**
 * Returns `bmd` with the bobs at the given indices replaced. Every other bob keeps its record and its
 * packed bytes; only where they lie in the two raw blocks changes.
 *
 * Throws a `bmd:`-prefixed error when a picture does not fit the format.
 */
export function replaceBobFrames(bmd: Bmd, replacements: ReadonlyMap<number, BobReplacement>): Bmd {
  for (const index of replacements.keys()) {
    if (!Number.isInteger(index) || index < 0 || index >= bmd.bobs.length) {
      throw new Error(`bmd: bob index ${index} out of range (have ${bmd.bobs.length} bobs)`);
    }
  }

  const packed: Uint8Array[] = [];
  const lineControl: number[] = [];
  let packedLength = 0;
  let emptyLines = 0;
  const addLine = (xMin: number, bytes: Uint8Array | null): void => {
    if (bytes === null) {
      lineControl.push(LINE_CONTROL_EMPTY);
      emptyLines++;
      return;
    }
    if (packedLength > PACKED_OFFSET_MASK) {
      throw new Error(
        `bmd: the pictures need more than the ${PACKED_OFFSET_MASK + 1} bytes a file can address`,
      );
    }
    lineControl.push(((xMin << PACKED_X_SHIFT) | packedLength) >>> 0);
    packed.push(bytes);
    packedLength += bytes.length;
  };

  const lineEnds = storedLineEnds(bmd);
  const place = (bob: BobRecord, index: number): BobRecord => {
    const replacement = replacements.get(index);
    if (replacement === undefined) {
      if (bob.type === BOB_TYPE_EMPTY) return bob;
      const misc = lineControl.length;
      for (let line = 0; line < bob.area.height; line++) {
        const control = bmd.lineControl[bob.misc + line] ?? LINE_CONTROL_EMPTY;
        if (control === LINE_CONTROL_EMPTY) {
          addLine(0, null);
          continue;
        }
        const offset = control & PACKED_OFFSET_MASK;
        addLine(control >>> PACKED_X_SHIFT, bmd.packedLineData.subarray(offset, lineEnds.get(offset)));
      }
      return { ...bob, misc };
    }

    const { type, x, y, frame } = replacement;
    if (type === BOB_TYPE_EMPTY) {
      return { type, area: { x: 0, y: 0, width: 0, height: 0 }, misc: 0 };
    }
    const { width, height } = frame;
    const pixelBytes = bytesPerPixel(type);
    if (pixelBytes === 2 && frame.time === undefined) {
      throw new Error(`bmd: bob ${index} of type ${type} needs a second byte per pixel`);
    }
    const misc = lineControl.length;
    for (let line = 0; line < height; line++) {
      const start = line * width;
      let xMin = 0;
      while (xMin < width && frame.mask[start + xMin] === 0) xMin++;
      if (xMin === width) {
        addLine(0, null);
        continue;
      }
      if (xMin > MAX_X_MIN) {
        throw new Error(
          `bmd: bob ${index} starts a line at column ${xMin}, the last possible is ${MAX_X_MIN}`,
        );
      }
      addLine(xMin, packLine(frame, start + xMin, start + width, pixelBytes));
    }
    return { type, area: { x, y, width, height }, misc };
  };

  // Some files store the pictures in another order than the ids. Keeping it leaves their bytes in place.
  const bobs = [...bmd.bobs];
  const storedOrder = [...bmd.bobs.entries()].sort(([, a], [, b]) => a.misc - b.misc);
  for (const [index, bob] of storedOrder) bobs[index] = place(bob, index);

  const packedLineData = new Uint8Array(packedLength);
  let at = 0;
  for (const bytes of packed) {
    packedLineData.set(bytes, at);
    at += bytes.length;
  }
  return {
    ...bmd,
    bobs,
    packedLineData,
    lineControl: Uint32Array.from(lineControl),
    // The files count every line here, or leave the field at 0.
    generatedNonEmptyLines:
      bmd.generatedNonEmptyLines === bmd.lineControl.length ? lineControl.length : bmd.generatedNonEmptyLines,
    generatedEmptyLines: emptyLines,
  };
}

function bytesPerPixel(type: number): 0 | 1 | 2 {
  switch (type) {
    case BOB_TYPE_1BIT:
      return 0;
    case BOB_TYPE_8BIT:
      return 1;
    case BOB_TYPE_DOUBLE8BIT:
      return 2;
    default:
      throw new Error(`bmd: cannot pack a bob of type ${type}`);
  }
}

/** Where the bytes of each stored line end, by their offset: a line lasts until the next one starts. */
function storedLineEnds(bmd: Bmd): ReadonlyMap<number, number> {
  const offsets = [...bmd.lineControl]
    .filter((control) => control !== LINE_CONTROL_EMPTY)
    .map((control) => control & PACKED_OFFSET_MASK)
    .sort((a, b) => a - b);
  const ends = new Map<number, number>();
  let end = bmd.packedLineData.length;
  for (const offset of offsets.reverse()) {
    if (ends.has(offset)) continue;
    ends.set(offset, end);
    end = offset;
  }
  return ends;
}

/** Packs the pixels `[start, end)` of one row, which begins with a drawn pixel. */
function packLine(frame: BobFrame, start: number, end: number, pixelBytes: 0 | 1 | 2): Uint8Array {
  const { mask, pixels, time } = frame;
  const bytes: number[] = [];
  let last = end;
  while (mask[last - 1] === 0) last--;
  let at = start;
  while (at < last) {
    const drawn = mask[at] !== 0;
    let runEnd = at + 1;
    while (runEnd < last && runEnd - at < MAX_RUN && (mask[runEnd] !== 0) === drawn) runEnd++;
    bytes.push(drawn ? runEnd - at : SKIP_FLAG | (runEnd - at));
    if (drawn && pixelBytes > 0) {
      for (let i = at; i < runEnd; i++) {
        bytes.push(pixels[i] ?? 0);
        if (pixelBytes === 2) bytes.push(time?.[i] ?? 0);
      }
    }
    at = runEnd;
  }
  bytes.push(0);
  return Uint8Array.from(bytes);
}
