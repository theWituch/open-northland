import { beforeAll, describe, expect, it } from 'vitest';
import { LibraryDocument } from '../../../../src/entries/sprite/document/library-document.js';
import type { SpriteClip } from '../../../../src/entries/sprite/rules/clips.js';
import { loadPackRules, type PackRules } from '../../../../src/entries/sprite/rules/pack-rules.js';
import { libraryKey, type SpriteUse, spriteUses } from '../../../../src/entries/sprite/rules/uses.js';
import { DEMO_LIBRARY, demoPack } from '../support/demo-pack/index.js';

const pack = demoPack();
const files = new Map([...pack].map(([path, bytes]) => [path.toLowerCase(), bytes]));
const read = async (path: string): Promise<Uint8Array | null> => files.get(path.toLowerCase()) ?? null;

function open(path: string): LibraryDocument {
  const bytes = files.get(path.toLowerCase());
  if (bytes === undefined) throw new Error(`${path} is not in the demo pack`);
  return new LibraryDocument(path, bytes);
}

let rules: PackRules;
let uses: ReadonlyMap<string, readonly SpriteUse[]>;
beforeAll(async () => {
  rules = await loadPackRules(read);
  uses = spriteUses(rules);
});

const usesOf = (path: string): readonly SpriteUse[] => uses.get(libraryKey(path)) ?? [];

function clipsOf(path: string, head: string | null = null): SpriteClip[] {
  const [use] = usesOf(path);
  if (use === undefined) throw new Error(`nothing uses ${path}`);
  return use.clips({ body: open(path), head: head === null ? null : open(head) });
}

describe('loadPackRules', () => {
  it('reads every table of a pack without a problem', () => {
    expect(rules.problems).toEqual([]);
    expect(rules.humans?.bases).toEqual(['demo_cool', 'demo_warm']);
  });

  it('names a missing table and reads the others', async () => {
    const partial = await loadPackRules(async (path) => (path.endsWith('houses.ini') ? null : read(path)));
    expect(partial.problems).toEqual(['rules/buildings/houses.ini is missing']);
    expect(partial.humans).toBeDefined();
  });
});

describe('spriteUses', () => {
  it('lists a look under its body, its heads and its shadow', () => {
    const keys = ['look-1-5', 'look-1-6', 'look-1-31'];
    for (const path of [DEMO_LIBRARY.body, DEMO_LIBRARY.beardedHead, DEMO_LIBRARY.bodyShadow])
      expect(usesOf(path).map(({ key }) => key)).toEqual(keys);
  });

  it('cuts a look into its sequences and facings, the head beside the body', () => {
    const [walk, wave] = clipsOf(DEMO_LIBRARY.body, DEMO_LIBRARY.shortHead);
    expect(walk?.strips).toHaveLength(8);
    expect(walk?.strips[6]?.[1]).toEqual({ bob: 25, head: 25 });
    expect(wave?.strips.map((strip) => strip.length)).toEqual([6]);
  });

  it('gives a house its build stages from the bottom up and its overlay frames', () => {
    const [level, working] = clipsOf(DEMO_LIBRARY.houses);
    expect(level?.strips[0]?.[0]?.stages).toEqual([
      { bob: 1, shadowBob: 1, fromPct: 0, toPct: 60 },
      { bob: 0, shadowBob: 0, fromPct: 40, toPct: 100 },
    ]);
    expect(working?.strips[0]?.map(({ bob }) => bob)).toEqual([2, 3, 4]);
    expect(usesOf(DEMO_LIBRARY.houses)[0]?.palettes).toEqual(['demo_warm', 'demo_cool']);
  });

  it('gives a landscape its states, an effect its frames and a vehicle its rides', () => {
    expect(clipsOf(DEMO_LIBRARY.trees).map(({ label }) => label)).toEqual(['state 0', 'state 1']);
    expect(clipsOf(DEMO_LIBRARY.smoke)[0]?.strips[0]).toHaveLength(3);
    expect(clipsOf(DEMO_LIBRARY.cart)[0]).toMatchObject({
      label: 'ride, good 0',
      strips: [
        [{ bob: 0 }, { bob: 1 }],
        [{ bob: 2 }, { bob: 3 }],
      ],
    });
  });

  it('leaves a library no rule names without a use', () => {
    expect(usesOf(DEMO_LIBRARY.buttons)).toEqual([]);
  });
});
