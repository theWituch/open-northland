import { beforeAll, describe, expect, it } from 'vitest';
import { movedPicture } from '../../../../src/entries/sprite/document/picture.js';
import { PackFolder } from '../../../../src/entries/sprite/pack/pack-folder.js';
import { loadPackRules, type PackRules } from '../../../../src/entries/sprite/rules/pack-rules.js';
import { type SpriteUse, spriteUses } from '../../../../src/entries/sprite/rules/uses.js';
import { LibraryShelf } from '../../../../src/entries/sprite/workspace/library-shelf.js';
import {
  openSprite,
  placeIn,
  stripAt,
  type UseChoice,
} from '../../../../src/entries/sprite/workspace/open-sprite.js';
import { DEMO_LIBRARY, demoPack } from '../support/demo-pack/index.js';
import { memoryFolder } from '../support/folder.js';
import { bmdBytes, PLAIN } from '../support/library.js';

let rules: PackRules;
let uses: ReadonlyMap<string, readonly SpriteUse[]>;
const disk = new Map([...demoPack()].map(([path, bytes]) => [`base/${path}`, bytes]));

async function shelfOver(files: Map<string, Uint8Array>): Promise<LibraryShelf> {
  const folder = await PackFolder.open({ folder: memoryFolder('data', files), iniFiles: new Map() });
  if ('problem' in folder) throw new Error(folder.problem);
  return new LibraryShelf(folder, await folder.libraries());
}

beforeAll(async () => {
  rules = await loadPackRules(async (path) => {
    const held = [...disk].find(([at]) => at.toLowerCase() === `base/${path}`.toLowerCase());
    return held?.[1] ?? null;
  });
  uses = spriteUses(rules);
});

const open = async (path: string, use: UseChoice = 'usual', head: string | null = null) =>
  openSprite(await shelfOver(new Map(disk)), rules, uses, path, use, head, new Map());

describe('openSprite', () => {
  it('shows a head on its body and starts painting the head', async () => {
    const sprite = await open(DEMO_LIBRARY.beardedHead);
    expect(sprite.sources.body.path).toBe(DEMO_LIBRARY.body);
    expect(sprite.sources.head?.path).toBe(DEMO_LIBRARY.beardedHead);
    expect(sprite.layer).toBe('head');
  });

  it('shows a shadow library under what casts it', async () => {
    const sprite = await open(DEMO_LIBRARY.houseShadows);
    expect(sprite.sources.body.path).toBe(DEMO_LIBRARY.houses);
    expect(sprite.layer).toBe('shadow');
  });

  it('shows every filled frame by id when asked, or when nothing uses the library', async () => {
    const houses = await open(DEMO_LIBRARY.houses, { key: null });
    expect(houses.clips[0]?.strips[0]?.map(({ bob }) => bob)).toEqual([0, 1, 2, 3, 4]);
    expect((await open(DEMO_LIBRARY.buttons)).use).toBeNull();
  });

  it('reads the second byte of a house as its build time and of a tree as alpha', async () => {
    const { sources: house } = await open(DEMO_LIBRARY.houses);
    const { sources: tree } = await open(DEMO_LIBRARY.trees);
    expect(house.meaningOf(house.body, 0)).toBe('time');
    expect(tree.meaningOf(tree.body, 0)).toBe('alpha');
  });

  it('opens without a companion library the pack lacks, and says so', async () => {
    const files = new Map(disk);
    files.delete(`base/${DEMO_LIBRARY.bodyShadow}`);
    const sprite = await openSprite(
      await shelfOver(files),
      rules,
      uses,
      DEMO_LIBRARY.body,
      'usual',
      null,
      new Map(),
    );
    expect(sprite.sources.shadow).toBeNull();
    expect(sprite.missing).toEqual([expect.stringContaining('cr_hum_body_demo_s.bmd')]);
  });
});

it('keeps a place within the clips and finds a frame by its bob', async () => {
  const { clips } = await open(DEMO_LIBRARY.body);
  const place = placeIn(clips, { clip: 0, dir: 6, frame: 0 }, 26);
  expect(place).toEqual({ clip: 0, dir: 6, frame: 2 });
  expect(stripAt(clips, place)[2]?.bob).toBe(26);
  expect(placeIn(clips, { clip: 9, dir: 9, frame: 9 })).toEqual({ clip: 1, dir: 0, frame: 5 });
});

describe('LibraryShelf.refresh', () => {
  it('takes up a rewritten file and leaves one that clashes with a change', async () => {
    const files = new Map([['base/Data/gui/a.bmd', bmdBytes([PLAIN, PLAIN])]]);
    const shelf = await shelfOver(files);
    const library = await shelf.library('data/GUI/a.bmd');
    library.put(0, movedPicture(PLAIN, 1, 0));

    files.set('base/Data/gui/a.bmd', bmdBytes([PLAIN, movedPicture(PLAIN, 5, 5)]));
    expect((await shelf.refresh([library], () => undefined)).taken).toEqual([library]);
    expect([library.picture(0)?.x, library.picture(1)?.x]).toEqual([0, 4]);

    files.set('base/Data/gui/a.bmd', bmdBytes([movedPicture(PLAIN, 3, 3), PLAIN]));
    expect((await shelf.refresh([library], () => undefined)).clashing).toEqual([library]);
    expect(library.picture(0)?.x).toBe(0);
  });
});
