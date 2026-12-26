import { beforeAll, describe, expect, it } from 'vitest';
import type { SpriteClip } from '../../../../src/entries/sprite/rules/clips.js';
import { LayerShelf } from '../../../../src/entries/sprite/workspace/layer-shelf.js';
import { openFolder, readDemo } from '../support/demo-folder.js';
import { DEMO_FIGURE } from '../support/demo-pack/index.js';

type Demo = Awaited<ReturnType<typeof readDemo>>;
let demo: Demo;
beforeAll(async () => {
  demo = await readDemo();
});

const usesOf = (figure: string) => demo.uses.get(figure) ?? [];

async function clipsOf(folder: string, headLayer?: string): Promise<SpriteClip[]> {
  const [use] = usesOf(folder);
  const figure = demo.figures.find((one) => one.folder === folder);
  if (use?.clips === undefined || figure === undefined) throw new Error(`nothing draws clips of ${folder}`);
  const shelf = new LayerShelf(demo.folder);
  const head = headLayer === undefined ? null : await shelf.layer(figure, headLayer);
  return use.clips({ body: await shelf.layer(figure, 'body'), head });
}

describe('loadPackRules', () => {
  it('reads every table of a pack without a problem', () => {
    expect(demo.rules.problems).toEqual([]);
    expect(demo.rules.humans?.bases).toEqual(['demo_cool', 'demo_warm']);
  });

  it('names a missing table and reads the others', async () => {
    const folder = await openFolder();
    const { rules } = await readDemo(async (path) =>
      path.endsWith('/houses.ini') ? null : folder.read(path),
    );
    expect(rules.problems).toEqual(['rules/buildings/houses.ini is missing']);
    expect(rules.humans).toBeDefined();
  });

  it('names a record whose clip is gone and keeps the other records', async () => {
    const folder = await openFolder();
    const { rules, uses } = await readDemo(async (path) => {
      const bytes = await folder.read(path);
      if (bytes === null || !path.endsWith('landscapes.ini')) return bytes;
      const table = new TextDecoder().decode(bytes);
      return new TextEncoder().encode(
        `${table}\n${table.replace('demo tree', 'bad').replace('stump', 'gone')}`,
      );
    });
    expect(rules.problems).toEqual([expect.stringContaining('has no clip "gone"')]);
    expect(uses.get(DEMO_FIGURE.trees)?.map(({ label }) => label)).toEqual(['demo tree']);
  });
});

describe('spriteUses', () => {
  it('lists every look of a figure', () => {
    expect(usesOf(DEMO_FIGURE.worker).map(({ key }) => key)).toEqual(['look-1-5', 'look-1-6', 'look-1-31']);
    expect(usesOf(DEMO_FIGURE.worker)[0]?.heads).toEqual(['head_short', 'head_bearded']);
  });

  it('cuts a look into its clips and facings, the head beside the body', async () => {
    const [walk, wave] = await clipsOf(DEMO_FIGURE.worker, 'head_short');
    expect(walk?.strips).toHaveLength(8);
    expect(walk?.strips[6]?.[1]).toEqual({ bob: 25, head: 25 });
    expect(wave?.strips.map((strip) => strip.length)).toEqual([6]);
  });

  it('gives a house its build stages from the bottom up and its overlay frames', async () => {
    // The clips follow each other by name: finished 0, smoke 1 to 4, stage_1 5.
    const [level, working] = await clipsOf(DEMO_FIGURE.house);
    expect(level?.strips[0]?.[0]?.stages).toEqual([
      { bob: 5, shadowBob: 5, fromPct: 0, toPct: 60 },
      { bob: 0, shadowBob: 0, fromPct: 40, toPct: 100 },
    ]);
    expect(working?.strips[0]?.map(({ bob }) => bob)).toEqual([1, 2, 3]);
    expect(usesOf(DEMO_FIGURE.house)[0]?.palettes).toEqual(['demo_warm', 'demo_cool']);
  });

  it('gives a landscape its states, an effect its frames and a vehicle its clips', async () => {
    expect((await clipsOf(DEMO_FIGURE.trees)).map(({ label }) => label)).toEqual(['state 0', 'state 1']);
    expect((await clipsOf(DEMO_FIGURE.smoke))[0]?.strips[0]).toHaveLength(3);
    expect((await clipsOf(DEMO_FIGURE.cart)).map(({ strips }) => strips.flat().length)).toEqual([4]);
  });

  it('leaves a figure no rule names without a use', () => {
    expect(usesOf(DEMO_FIGURE.buttons)).toEqual([]);
  });
});
