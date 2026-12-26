import { type Bmd, BOB_TYPE_EMPTY, type BobRecord, PACKED_OFFSET_MASK } from './container.js';

/** A stretch of a composed container: the bobs of `bmd`, or `length` empty slots where a layer has none. */
export interface BmdPart {
  readonly bmd?: Bmd;
  readonly length: number;
}

const EMPTY_BOB: BobRecord = { type: BOB_TYPE_EMPTY, area: { x: 0, y: 0, width: 0, height: 0 }, misc: 0 };
/** The line-control word of a transparent scanline, which holds no offset. */
const NO_LINE = 0xffffffff;

/** One container holding the bobs of `parts` in turn, numbered from 0. Throws when a part's bobs are not
 *  `length` many or the packed lines outgrow the 22-bit offsets. */
export function composeBmd(parts: readonly BmdPart[]): Bmd {
  const bobs: BobRecord[] = [];
  const packed: Uint8Array[] = [];
  const lines: Uint32Array[] = [];
  let packedSize = 0;
  let lineCount = 0;
  for (const { bmd, length } of parts) {
    if (bmd === undefined) {
      for (let i = 0; i < length; i++) bobs.push(EMPTY_BOB);
      continue;
    }
    if (bmd.bobs.length !== length) throw new Error(`bmd: a part has ${bmd.bobs.length} bobs, not ${length}`);
    for (const bob of bmd.bobs)
      bobs.push(bob.type === BOB_TYPE_EMPTY ? bob : { ...bob, misc: bob.misc + lineCount });
    const offset = packedSize;
    lines.push(bmd.lineControl.map((word) => (word === NO_LINE ? word : word + offset)));
    packed.push(bmd.packedLineData);
    packedSize += bmd.packedLineData.length;
    lineCount += bmd.lineControl.length;
    if (packedSize > PACKED_OFFSET_MASK) throw new Error('bmd: composed lines exceed 4 MiB');
  }
  const packedLineData = new Uint8Array(packedSize);
  const lineControl = new Uint32Array(lineCount);
  let at = 0;
  for (const part of packed) {
    packedLineData.set(part, at);
    at += part.length;
  }
  at = 0;
  for (const part of lines) {
    lineControl.set(part, at);
    at += part.length;
  }
  return {
    version: 0,
    firstBobId: 0,
    bobCount: bobs.length,
    generatedNonEmptyLines: 0,
    generatedEmptyLines: 0,
    generatedPackedLines: 0,
    bobs,
    packedLineData,
    lineControl,
  };
}
