import { describe, expect, it } from 'vitest';
import { LibraryDocument } from '../../../../src/entries/sprite/document/library-document.js';
import { movedPicture } from '../../../../src/entries/sprite/document/picture.js';
import { PackFolder } from '../../../../src/entries/sprite/pack/pack-folder.js';
import { saveLibrary } from '../../../../src/entries/sprite/pack/save-library.js';
import { type DiskFaults, memoryFolder } from '../support/folder.js';
import { bmdBytes, PLAIN, SHADOW } from '../support/library.js';

const PATH = 'Data/engine2d/bin/bobs/Tree.bmd';
const ON_DISK = `base/${PATH}`;
const text = (value: string) => new TextEncoder().encode(value);

async function openPack(files: Map<string, Uint8Array>, faults?: DiskFaults): Promise<PackFolder> {
  const pack = await PackFolder.open({ folder: memoryFolder('data', files, faults), iniFiles: new Map() });
  if ('problem' in pack) throw new Error(pack.problem);
  return pack;
}

describe('PackFolder', () => {
  it('reads by path whatever the case and lists the libraries of its known folders', async () => {
    const pack = await openPack(
      new Map([
        [ON_DISK, text('tree')],
        ['base/Data/gui/lang/eng/bobs/logo.BMD', text('')],
        ['base/Data/engine2d/bin/palettes/a.pcx', text('')],
        ['base/maps/one/own.bmd', text('')],
      ]),
    );
    expect(await pack.read('data/ENGINE2D/bin/bobs/tree.bmd')).toEqual(text('tree'));
    expect(await pack.read('Data/none.bmd')).toBeNull();
    expect(await pack.libraries()).toEqual([PATH, 'Data/gui/lang/eng/bobs/logo.BMD']);
  });

  it('reads rule files from the drop, since the browser hides them in the folder', async () => {
    const pack = await PackFolder.open({
      folder: memoryFolder('data', new Map([[ON_DISK, text('tree')]])),
      iniFiles: new Map([['rules/tribes.ini', text('tribes')]]),
    });
    if ('problem' in pack) throw new Error(pack.problem);
    expect(await pack.read('Rules/tribes.ini')).toEqual(text('tribes'));
    expect(await pack.read('rules/none.ini')).toBeNull();
  });

  it('says which folder to open instead of the one above it', async () => {
    const above = memoryFolder('work', new Map([[`data/${ON_DISK}`, text('')]]));
    expect(await PackFolder.open({ folder: above, iniFiles: new Map() })).toEqual({
      problem: expect.stringContaining('"data" inside "work"'),
    });
    const other = memoryFolder('music', new Map([['song.ogg', text('')]]));
    expect(await PackFolder.open({ folder: other, iniFiles: new Map() })).toEqual({
      problem: expect.stringContaining('no unpacked data pack'),
    });
  });

  it('leaves a file alone that changed since it was read, also during the write', async () => {
    const files = new Map([[ON_DISK, text('theirs')]]);
    const pack = await openPack(files);
    expect(await pack.write(PATH, text('mine'), text('new'))).toEqual({
      kind: 'changed',
      disk: text('theirs'),
    });

    const raced = new Map([[ON_DISK, text('mine')]]);
    const racing = await openPack(raced, { onWrite: (disk) => disk.set(ON_DISK, text('theirs')) });
    expect(await racing.write(PATH, text('mine'), text('new'))).toMatchObject({ kind: 'changed' });
    expect(raced.get(ON_DISK)).toEqual(text('theirs'));
  });
});

describe('saveLibrary', () => {
  const MOVED = movedPicture(PLAIN, 0, 4);

  function open(faults?: DiskFaults) {
    const bytes = bmdBytes([PLAIN, SHADOW]);
    const files = new Map([[ON_DISK, bytes]]);
    const library = new LibraryDocument(PATH, bytes);
    library.put(0, MOVED);
    return { files, library, pack: openPack(files, faults) };
  }

  it('writes the changes and leaves the library unchanged', async () => {
    const { files, library, pack } = open();
    expect(await saveLibrary(await pack, library)).toEqual({ kind: 'saved', frames: 1 });
    expect(files.get(ON_DISK)).toEqual(bmdBytes([MOVED, SHADOW]));
    expect(library.dirty).toBe(false);
  });

  it('carries the changes over a file written meanwhile', async () => {
    const { files, library, pack } = open();
    const theirs = movedPicture(SHADOW, 3, 0);
    files.set(ON_DISK, bmdBytes([PLAIN, theirs]));
    expect(await saveLibrary(await pack, library)).toEqual({ kind: 'saved', frames: 1 });
    expect(files.get(ON_DISK)).toEqual(bmdBytes([MOVED, theirs]));
  });

  it('stops at a frame changed on both sides and writes nothing', async () => {
    const { files, library, pack } = open();
    const theirs = bmdBytes([movedPicture(PLAIN, 9, 9), SHADOW]);
    files.set(ON_DISK, theirs);
    expect(await saveLibrary(await pack, library)).toMatchObject({ kind: 'clash', bobs: [0] });
    expect(files.get(ON_DISK)).toBe(theirs);
    expect(library.changedBobs).toEqual([0]);
  });

  it('keeps the changes when the disk refuses', async () => {
    const { library, pack } = open({
      onClose: () => {
        throw new Error('locked');
      },
    });
    await expect(saveLibrary(await pack, library)).rejects.toThrow('locked');
    expect(library.changedBobs).toEqual([0]);
  });
});
