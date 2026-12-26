import {
  type Bmd,
  BOB_TYPE_8BIT,
  BOB_TYPE_EMPTY,
  BOB_TYPE_TIMEMASK,
  decodeBmd,
  encodeBmd,
  replaceBobFrames,
} from '@open-northland/formats/bmd/index';
import { type Picture, readPicture, replacementOf, samePicture } from './picture.js';

/** Decoded frames kept for drawing again; a playing clip shows a few dozen. */
const KEPT_PICTURES = 64;

/**
 * One layer of one clip: the `.bmd` as it lies in the folder and the frames changed since. Frames count from
 * 0, as the pack's own tool counts them.
 */
export class ClipFile {
  private bmd: Bmd;
  private readonly changes = new Map<number, Picture>();
  private readonly read = new Map<number, Picture>();

  constructor(
    /** Path below the pack's `base/`. */
    readonly path: string,
    /** The file's bytes the changes apply to. */
    private bytes: Uint8Array,
  ) {
    this.bmd = decodeBmd(bytes);
  }

  get savedBytes(): Uint8Array {
    return this.bytes;
  }

  get dirty(): boolean {
    return this.changes.size > 0;
  }

  get changedFrames(): readonly number[] {
    return [...this.changes.keys()];
  }

  changed(frame: number): boolean {
    return this.changes.has(frame);
  }

  get length(): number {
    return this.bmd.bobs.length;
  }

  /** The type a frame made in an empty slot takes: the one most frames here have. */
  get usualType(): number {
    const counts = new Map<number, number>();
    for (const { type } of this.bmd.bobs) {
      if (type !== BOB_TYPE_EMPTY) counts.set(type, (counts.get(type) ?? 0) + 1);
    }
    return [...counts].sort(([, a], [, b]) => b - a)[0]?.[0] ?? BOB_TYPE_8BIT;
  }

  /** A file with a time mask only shows: the format's one frame kind no patch can carry yet. */
  get readOnly(): boolean {
    return this.bmd.bobs.some((bob) => bob.type === BOB_TYPE_TIMEMASK);
  }

  /** Whether the slot `frame` holds a frame, without decoding it. */
  filled(frame: number): boolean {
    const type = this.changes.get(frame)?.type ?? this.bmd.bobs[frame]?.type;
    return type !== undefined && type !== BOB_TYPE_EMPTY;
  }

  /** The frame's box without decoding it. */
  boxOf(frame: number): Pick<Picture, 'x' | 'y' | 'width' | 'height'> | undefined {
    return this.filled(frame) ? (this.changes.get(frame) ?? this.bmd.bobs[frame]?.area) : undefined;
  }

  picture(frame: number): Picture | null {
    return this.changes.get(frame) ?? this.savedPicture(frame);
  }

  /** The frame as the folder has it. */
  savedPicture(frame: number): Picture | null {
    if (!(frame in this.bmd.bobs)) return null;
    const held = this.read.get(frame);
    if (held !== undefined) return held;
    const picture = readPicture(this.bmd, frame);
    this.read.set(frame, picture);
    for (const oldest of this.read.keys()) {
      if (this.read.size <= KEPT_PICTURES) break;
      this.read.delete(oldest);
    }
    return picture;
  }

  /** Replace a frame; one that draws as saved again is no change. */
  put(frame: number, picture: Picture): void {
    const saved = this.savedPicture(frame);
    if (saved === null) return;
    if (samePicture(saved, picture)) this.changes.delete(frame);
    else this.changes.set(frame, picture);
  }

  /** The file with the changes in it. Throws when they do not fit the format. */
  encode(): Uint8Array {
    const replaced = [...this.changes].map(([frame, picture]) => [frame, replacementOf(picture)] as const);
    return encodeBmd(replaceBobFrames(this.bmd, new Map(replaced)));
  }

  /** Whether `bytes` read back as this file: the changes and every other frame. */
  readsBackFrom(bytes: Uint8Array): boolean {
    const other = decodeBmd(bytes);
    if (other.bobs.length !== this.length) return false;
    for (let frame = 0; frame < this.length; frame++) {
      const mine = this.changes.get(frame) ?? readPicture(this.bmd, frame);
      if (!samePicture(mine, readPicture(other, frame))) return false;
    }
    return true;
  }

  /** The changes now lie in the folder as `bytes`. */
  saved(bytes: Uint8Array): void {
    this.bytes = bytes;
    this.bmd = decodeBmd(bytes);
    this.changes.clear();
    this.read.clear();
  }

  /**
   * Take up a file something else wrote. A change stays when the frame it was made from still lies there;
   * the frames that became another picture are returned and nothing is taken up, unless `discard` drops those
   * changes. Throws on a file of another length, which would renumber every later clip of the figure.
   */
  rebase(bytes: Uint8Array, discard = false): readonly number[] {
    const other = decodeBmd(bytes);
    if (other.bobs.length !== this.length)
      throw new Error(
        `${this.path} has ${other.bobs.length} frames now, not ${this.length}; reload the page`,
      );
    const clashes = [...this.changes].flatMap(([frame, change]) => {
      const mine = this.savedPicture(frame);
      const theirs = readPicture(other, frame);
      return mine !== null && (samePicture(mine, theirs) || samePicture(change, theirs)) ? [] : [frame];
    });
    if (clashes.length > 0 && !discard) return clashes;
    const kept = [...this.changes].filter(([frame]) => !clashes.includes(frame));
    this.saved(bytes);
    for (const [frame, picture] of kept) this.put(frame, picture);
    return clashes;
  }
}
