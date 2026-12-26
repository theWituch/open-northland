import { beforeAll, describe, expect, it } from 'vitest';
import { movedPicture } from '../../../../src/entries/sprite/document/picture.js';
import { LayerShelf } from '../../../../src/entries/sprite/workspace/layer-shelf.js';
import {
  openSprite,
  placeIn,
  stripAt,
  type UseChoice,
} from '../../../../src/entries/sprite/workspace/open-sprite.js';
import { bmdBytes, PLAIN } from '../support/clip.js';
import { demoDisk, openFolder, readDemo } from '../support/demo-folder.js';
import { DEMO_FIGURE, demoFile } from '../support/demo-pack/index.js';

let demo: Awaited<ReturnType<typeof readDemo>>;
beforeAll(async () => {
  demo = await readDemo();
});

async function open(
  folder: string,
  use: UseChoice = 'usual',
  head: string | null = null,
  files = demoDisk(),
) {
  const pack = await openFolder(files);
  const figure = (await pack.figures()).find((one) => one.folder === folder);
  if (figure === undefined) throw new Error(`no figure ${folder}`);
  const own = demo.uses.get(folder) ?? [];
  return openSprite(new LayerShelf(pack), demo.rules, figure, own, use, head, new Map());
}

describe('openSprite', () => {
  it('shows a figure with its shadow and the head asked for', async () => {
    const { sources, head } = await open(DEMO_FIGURE.worker, 'usual', 'head_bearded');
    expect([sources.body.layer, sources.shadow?.layer, sources.head?.layer]).toEqual([
      'body',
      'shadow',
      'head_bearded',
    ]);
    expect(head).toBe('head_bearded');
    expect((await open(DEMO_FIGURE.worker)).head).toBe('head_short');
  });

  it('shows the clips as they are stored when asked, or when nothing uses the figure', async () => {
    const { clips, heads } = await open(DEMO_FIGURE.house, { key: null });
    expect(clips.map(({ label, strips }) => [label, strips.flat().length])).toEqual([
      ['finished', 1],
      ['smoke', 4],
      ['stage_1', 1],
      ['every clip in turn', 6],
    ]);
    expect(heads).toEqual([]);
    const buttons = await open(DEMO_FIGURE.buttons);
    expect([buttons.use, buttons.clips.map(({ label }) => label)]).toEqual([null, ['plates']]);
  });

  it('reads the second byte of a house as its build time and of a tree as alpha', async () => {
    const { sources: house } = await open(DEMO_FIGURE.house);
    const { sources: tree } = await open(DEMO_FIGURE.trees);
    expect(house.meaningOf(house.body, 0)).toBe('time');
    expect(tree.meaningOf(tree.body, 0)).toBe('alpha');
  });

  it('opens without a head the figure lacks, and says so', async () => {
    const files = demoDisk();
    for (const clip of ['walk', 'wave']) files.delete(`base/${demoFile('worker', clip, 'head_short')}`);
    const { sources, missing } = await open(DEMO_FIGURE.worker, 'usual', null, files);
    expect(sources.head).toBeNull();
    expect(missing).toEqual([expect.stringContaining('head_short')]);
  });

  it('refuses a layer longer than the others of its clip', async () => {
    const files = demoDisk();
    files.set(`base/${demoFile('trees', 'stump', 'shadow')}`, bmdBytes([PLAIN, PLAIN]));
    const { sources, missing } = await open(DEMO_FIGURE.trees, { key: null }, null, files);
    expect(sources.shadow).toBeNull();
    expect(missing).toEqual([expect.stringMatching(/stump\/shadow\.bmd has 2 frames/)]);
  });
});

it('keeps a place within the clips and finds a frame by its bob', async () => {
  const { clips } = await open(DEMO_FIGURE.worker);
  const place = placeIn(clips, { clip: 0, dir: 6, frame: 0 }, 26);
  expect(place).toEqual({ clip: 0, dir: 6, frame: 2 });
  expect(stripAt(clips, place)[2]?.bob).toBe(26);
  expect(placeIn(clips, { clip: 9, dir: 9, frame: 9 })).toEqual({ clip: 1, dir: 0, frame: 5 });
});

describe('LayerShelf.refresh', () => {
  it('takes up a rewritten file and leaves one that clashes with a change', async () => {
    const path = 'base/sprites/objects/things/still/body.bmd';
    const files = new Map([[path, bmdBytes([PLAIN, PLAIN])]]);
    const folder = await openFolder(files);
    const [figure] = await folder.figures();
    if (figure === undefined) throw new Error('no figure');
    const shelf = new LayerShelf(folder);
    const layer = await shelf.layer(figure, 'body');
    layer.put(0, movedPicture(PLAIN, 1, 0));

    files.set(path, bmdBytes([PLAIN, movedPicture(PLAIN, 5, 5)]));
    expect((await shelf.refresh(layer.files, () => undefined)).taken).toEqual(layer.files);
    expect([layer.picture(0)?.x, layer.picture(1)?.x]).toEqual([0, 4]);

    files.set(path, bmdBytes([movedPicture(PLAIN, 3, 3), PLAIN]));
    expect((await shelf.refresh(layer.files, () => undefined)).clashing).toEqual(layer.files);
    expect(layer.picture(0)?.x).toBe(0);
    expect(shelf.dirty).toEqual(layer.files);
  });
});
