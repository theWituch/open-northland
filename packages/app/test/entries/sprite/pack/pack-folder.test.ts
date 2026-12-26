import { describe, expect, it } from 'vitest';
import { ClipFile } from '../../../../src/entries/sprite/document/clip-file.js';
import { movedPicture } from '../../../../src/entries/sprite/document/picture.js';
import { PackFolder } from '../../../../src/entries/sprite/pack/pack-folder.js';
import { saveClip } from '../../../../src/entries/sprite/pack/save-clip.js';
import { bmdBytes, PLAIN, SHADOW } from '../support/clip.js';
import { type DiskFaults, memoryFolder } from '../support/folder.js';

const PATH = 'sprites/objects/trees/yew/body.bmd';
const ON_DISK = `base/${PATH}`;
const text = (value: string) => new TextEncoder().encode(value);

async function openPack(files: Map<string, Uint8Array>, faults?: DiskFaults): Promise<PackFolder> {
  const pack = await PackFolder.open({ folder: memoryFolder('data', files, faults), iniFiles: new Map() });
  if ('problem' in pack) throw new Error(pack.problem);
  return pack;
}

describe('PackFolder', () => {
  it('reads by path whatever the case', async () => {
    const pack = await openPack(new Map([['base/Data/Pal/A.pcx', text('palette')]]));
    expect(await pack.read('data/PAL/a.pcx')).toEqual(text('palette'));
    expect(await pack.read('Data/none.pcx')).toBeNull();
  });

  it('lists the figures with the length and the files of their clips', async () => {
    const shadow = PATH.replace('body', 'shadow');
    const pack = await openPack(
      new Map([
        [ON_DISK, bmdBytes([PLAIN, PLAIN])],
        [`base/${shadow}`, bmdBytes([SHADOW, SHADOW])],
        ['base/maps/one/own.bmd', text('')],
      ]),
    );
    expect(await pack.figures()).toEqual([
      {
        folder: 'objects/trees',
        layers: ['body', 'shadow'],
        clips: [
          {
            name: 'yew',
            length: 2,
            byLayer: new Map([
              ['body', PATH],
              ['shadow', shadow],
            ]),
          },
        ],
      },
    ]);
  });

  it('names a sprite that is no sprite file or lies in no clip', async () => {
    const broken = await openPack(new Map([[ON_DISK, text('no sprite file')]]));
    await expect(broken.figures()).rejects.toThrow(PATH);
    const stray = await openPack(new Map([['base/sprites/objects/trees/body.bmd', bmdBytes([PLAIN])]]));
    await expect(stray.figures()).rejects.toThrow(/no clip's folder/);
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

describe('saveClip', () => {
  const MOVED = movedPicture(PLAIN, 0, 4);

  function open(faults?: DiskFaults) {
    const bytes = bmdBytes([PLAIN, SHADOW]);
    const files = new Map([[ON_DISK, bytes]]);
    const file = new ClipFile(PATH, bytes);
    file.put(0, MOVED);
    return { files, file, pack: openPack(files, faults) };
  }

  it('writes the changes and leaves the clip unchanged', async () => {
    const { files, file, pack } = open();
    expect(await saveClip(await pack, file)).toEqual({ kind: 'saved', frames: 1 });
    expect(files.get(ON_DISK)).toEqual(bmdBytes([MOVED, SHADOW]));
    expect(file.dirty).toBe(false);
  });

  it('carries the changes over a file written meanwhile', async () => {
    const { files, file, pack } = open();
    const theirs = movedPicture(SHADOW, 3, 0);
    files.set(ON_DISK, bmdBytes([PLAIN, theirs]));
    expect(await saveClip(await pack, file)).toEqual({ kind: 'saved', frames: 1 });
    expect(files.get(ON_DISK)).toEqual(bmdBytes([MOVED, theirs]));
  });

  it('stops at a frame changed on both sides and writes nothing', async () => {
    const { files, file, pack } = open();
    const theirs = bmdBytes([movedPicture(PLAIN, 9, 9), SHADOW]);
    files.set(ON_DISK, theirs);
    expect(await saveClip(await pack, file)).toMatchObject({ kind: 'clash', frames: [0] });
    expect(files.get(ON_DISK)).toBe(theirs);
    expect(file.changedFrames).toEqual([0]);
  });

  it('keeps the changes when the disk refuses', async () => {
    const { file, pack } = open({
      onClose: () => {
        throw new Error('locked');
      },
    });
    await expect(saveClip(await pack, file)).rejects.toThrow('locked');
    expect(file.changedFrames).toEqual([0]);
  });
});
