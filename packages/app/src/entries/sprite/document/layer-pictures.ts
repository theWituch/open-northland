import { figureLayerRef } from '@open-northland/data';
import { type ClipRange, clipRanges, type Figure } from '@open-northland/formats/figures';
import type { ClipFile } from './clip-file.js';
import type { Picture } from './picture.js';

/** A frame by its clip and its number in it. */
export interface ClipPlace {
  readonly clip: string;
  readonly frame: number;
}

interface HeldClip extends ClipRange {
  readonly clip: string;
  /** Null where the clip has no file of this layer. */
  readonly file: ClipFile | null;
}

/**
 * The pictures of one layer of a figure, over the files of its clips. Frames go by the ids the converter
 * gives them, one clip after another, so every layer of a figure has the same ids.
 */
export class LayerPictures {
  /** How rules name the layer: `sprites/people/north/man/body.bmd`, which is no file. */
  readonly path: string;
  readonly length: number;
  private readonly clips: readonly HeldClip[];

  constructor(
    figure: Figure,
    readonly layer: string,
    files: ReadonlyMap<string, ClipFile>,
  ) {
    this.path = figureLayerRef(figure.folder, layer);
    this.clips = [...clipRanges(figure)].map(([clip, range]) => ({
      clip,
      ...range,
      file: files.get(clip) ?? null,
    }));
    this.length = this.clips.reduce((sum, { length }) => sum + length, 0);
  }

  /** The files that hold the layer. */
  get files(): readonly ClipFile[] {
    return this.clips.flatMap(({ file }) => file ?? []);
  }

  get changedBobs(): readonly number[] {
    return this.clips.flatMap(({ file, start }) => file?.changedFrames.map((frame) => start + frame) ?? []);
  }

  /** Whether a file holds `bob`, be it an empty slot. */
  has(bob: number): boolean {
    return this.at(bob) !== null;
  }

  /** The file that holds `bob`. */
  fileOf(bob: number): ClipFile | null {
    return this.at(bob)?.file ?? null;
  }

  /** Where `bob` lies in the figure, whether or not this layer draws it. */
  placeOf(bob: number): ClipPlace | null {
    const held = this.clipOf(bob);
    return held === undefined ? null : { clip: held.clip, frame: bob - held.start };
  }

  /** The id of a frame of the figure. */
  bobAt({ clip, frame }: ClipPlace): number | null {
    const held = this.clips.find((one) => one.clip === clip);
    return held !== undefined && frame >= 0 && frame < held.length ? held.start + frame : null;
  }

  changed(bob: number): boolean {
    return this.ask(bob, false, (file, frame) => file.changed(frame));
  }

  /** Whether `bob` holds a frame, without decoding it. */
  filled(bob: number): boolean {
    return this.ask(bob, false, (file, frame) => file.filled(frame));
  }

  boxOf(bob: number): Pick<Picture, 'x' | 'y' | 'width' | 'height'> | undefined {
    return this.ask(bob, undefined, (file, frame) => file.boxOf(frame));
  }

  picture(bob: number): Picture | null {
    return this.ask(bob, null, (file, frame) => file.picture(frame));
  }

  savedPicture(bob: number): Picture | null {
    return this.ask(bob, null, (file, frame) => file.savedPicture(frame));
  }

  put(bob: number, picture: Picture): void {
    this.ask(bob, undefined, (file, frame) => file.put(frame, picture));
  }

  private ask<T>(bob: number, otherwise: T, question: (file: ClipFile, frame: number) => T): T {
    const at = this.at(bob);
    return at === null ? otherwise : question(at.file, at.frame);
  }

  private at(bob: number): { readonly file: ClipFile; readonly frame: number } | null {
    const held = this.clipOf(bob);
    return held === undefined || held.file === null ? null : { file: held.file, frame: bob - held.start };
  }

  private clipOf(bob: number): HeldClip | undefined {
    let low = 0;
    let high = this.clips.length - 1;
    while (low <= high) {
      const middle = (low + high) >> 1;
      const held = this.clips[middle];
      if (held === undefined) return undefined;
      if (bob < held.start) high = middle - 1;
      else if (bob >= held.start + held.length) low = middle + 1;
      else return held;
    }
    return undefined;
  }
}
