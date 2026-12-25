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
const KEPT_PICTURES = 256;

/**
 * One open `.bmd`: the file as it lies in the folder and the frames changed since. Frames are named by
 * their bob id, as the rules name them.
 */
export class LibraryDocument {
  private bmd: Bmd;
  private readonly changes = new Map<number, Picture>();
  private readonly read = new Map<number, Picture>();

  constructor(
    /** Path below the pack's `base/`, in the case the folder has. */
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

  get changedBobs(): readonly number[] {
    return [...this.changes.keys()];
  }

  changed(bob: number): boolean {
    return this.changes.has(bob);
  }

  get firstBob(): number {
    return this.bmd.firstBobId;
  }

  get bobCount(): number {
    return this.bmd.bobCount;
  }

  /** The type a frame made in an empty slot takes: the one most frames here have. */
  get usualType(): number {
    const counts = new Map<number, number>();
    for (const { type } of this.bmd.bobs) {
      if (type !== BOB_TYPE_EMPTY) counts.set(type, (counts.get(type) ?? 0) + 1);
    }
    return [...counts].sort(([, a], [, b]) => b - a)[0]?.[0] ?? BOB_TYPE_8BIT;
  }

  /** A library with a time mask only shows: the format's one frame kind no patch can carry yet. */
  get readOnly(): boolean {
    return this.bmd.bobs.some((bob) => bob.type === BOB_TYPE_TIMEMASK);
  }

  has(bob: number): boolean {
    return bob >= this.firstBob && bob < this.firstBob + this.bobCount;
  }

  /** Whether `bob` holds a frame, without decoding it. */
  filled(bob: number): boolean {
    const type = this.changes.get(bob)?.type ?? this.bmd.bobs[bob - this.firstBob]?.type;
    return type !== undefined && type !== BOB_TYPE_EMPTY;
  }

  /** The frame's box without decoding it. */
  boxOf(bob: number): Pick<Picture, 'x' | 'y' | 'width' | 'height'> | undefined {
    return this.filled(bob) ? (this.changes.get(bob) ?? this.bmd.bobs[bob - this.firstBob]?.area) : undefined;
  }

  picture(bob: number): Picture | null {
    return this.changes.get(bob) ?? this.savedPicture(bob);
  }

  /** The frame as the folder has it. */
  savedPicture(bob: number): Picture | null {
    if (!this.has(bob)) return null;
    const held = this.read.get(bob);
    if (held !== undefined) return held;
    const picture = readPicture(this.bmd, bob - this.firstBob);
    this.read.set(bob, picture);
    for (const oldest of this.read.keys()) {
      if (this.read.size <= KEPT_PICTURES) break;
      this.read.delete(oldest);
    }
    return picture;
  }

  /** Replace a frame; one that draws as saved again is no change. */
  put(bob: number, picture: Picture): void {
    const saved = this.savedPicture(bob);
    if (saved === null) return;
    if (samePicture(saved, picture)) this.changes.delete(bob);
    else this.changes.set(bob, picture);
  }

  /** The file with the changes in it. Throws when they do not fit the format. */
  encode(): Uint8Array {
    const { bmd, firstBob } = this;
    return encodeBmd(
      replaceBobFrames(
        bmd,
        new Map([...this.changes].map(([bob, picture]) => [bob - firstBob, replacementOf(picture)])),
      ),
    );
  }

  /** Whether `bytes` read back as this document: the changes and every other frame. */
  readsBackFrom(bytes: Uint8Array): boolean {
    const other = decodeBmd(bytes);
    if (other.firstBobId !== this.firstBob || other.bobCount !== this.bobCount) return false;
    for (let slot = 0; slot < this.bobCount; slot++) {
      const mine = this.changes.get(slot + this.firstBob) ?? readPicture(this.bmd, slot);
      if (!samePicture(mine, readPicture(other, slot))) return false;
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
   * the bobs whose frame became another picture are returned and nothing is taken up, unless `discard`
   * drops those changes.
   */
  rebase(bytes: Uint8Array, discard = false): readonly number[] {
    const other = decodeBmd(bytes);
    const slotOf = (bob: number): number => bob - other.firstBobId;
    const clashes = [...this.changes].flatMap(([bob, change]) => {
      const mine = this.savedPicture(bob);
      const theirs = slotOf(bob) in other.bobs ? readPicture(other, slotOf(bob)) : null;
      const carries =
        mine !== null && theirs !== null && (samePicture(mine, theirs) || samePicture(change, theirs));
      return carries ? [] : [bob];
    });
    if (clashes.length > 0 && !discard) return clashes;
    const kept = [...this.changes].filter(([bob]) => !clashes.includes(bob));
    this.saved(bytes);
    for (const [bob, picture] of kept) this.put(bob, picture);
    return clashes;
  }
}
