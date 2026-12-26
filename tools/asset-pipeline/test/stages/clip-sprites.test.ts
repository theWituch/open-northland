import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { figureLayerRef, type JobGraphics } from '@open-northland/data';
import { decodeBobFrame } from '@open-northland/formats/bmd/index';
import { figureSequences } from '@open-northland/formats/figures';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { bobFrames } from '../../../../packages/formats/test/fixtures/bmd.js';
import { readFigures } from '../../src/stages/clip-sprites.js';
import { withoutAbsentShadows } from '../../src/stages/ir/job-graphics.js';
import { indexSourceAssets } from '../../src/stages/source-files.js';
import { makeTempDir } from '../support/game-tree.js';

describe('figures kept as one file per clip', () => {
  let data: string;
  const put = async (path: string, bytes: Uint8Array): Promise<void> => {
    await mkdir(dirname(join(data, path)), { recursive: true });
    await writeFile(join(data, path), bytes);
  };
  beforeEach(async () => {
    data = (await makeTempDir('figures')).path;
    await put('sprites/people/north/cook/pot/stir/body.bmd', bobFrames(1, 2, 3));
    await put('sprites/people/north/cook/pot/stir/head_hat.bmd', bobFrames(4, 5, 6));
    await put('sprites/people/north/cook/common/walk/body.bmd', bobFrames(7, 8));
  });
  afterEach(async () => {
    await rm(data, { recursive: true, force: true });
  });

  it('names its clips from the figure on, one after another by name', async () => {
    const [figure, ...more] = await readFigures({ data });
    expect(more).toEqual([]);
    expect(figure && figureSequences(figure)).toMatchObject({
      imagelib: 'sprites/people/north/cook/body.bmd',
      sequences: [
        { name: 'cook/common/walk', start: 0, length: 2 },
        { name: 'cook/pot/stir', start: 2, length: 3 },
      ],
    });
  });

  it('names the clips of figures of one kind alike', async () => {
    await put('sprites/people/north/cook_ladle/pot/stir/body.bmd', bobFrames(1));
    const figures = await readFigures({ data });
    expect(figures.map((figure) => figureSequences(figure).sequences.at(-1)?.name)).toEqual([
      'cook/pot/stir',
      'cook/pot/stir',
    ]);
  });

  it('serves each layer as one bob set with the ids of the others', async () => {
    const assets = await indexSourceAssets({ data });
    expect([...assets.keys()]).toEqual([
      'sprites/people/north/cook/body.bmd',
      'sprites/people/north/cook/head_hat.bmd',
    ]);
    const pixelsOf = async (ref: string) => {
      const bmd = await assets.get(ref)?.readBmd();
      return bmd?.bobs.map((bob, i) => (bob.type === 0 ? 0 : decodeBobFrame(bmd, i).pixels[0]));
    };
    expect(await pixelsOf('sprites/people/north/cook/body.bmd')).toEqual([7, 8, 1, 2, 3]);
    expect(await pixelsOf('sprites/people/north/cook/head_hat.bmd')).toEqual([0, 0, 4, 5, 6]);
  });

  it('gives a look the shadow of its figure only where the figure casts one', async () => {
    await put('sprites/people/north/smith/walk/body.bmd', bobFrames(1));
    await put('sprites/people/north/smith/walk/shadow.bmd', bobFrames(1));
    const figures = (await readFigures({ data })).map(figureSequences);
    const look = (figure: string): JobGraphics => ({
      tribe: 1,
      job: 1,
      body: figureLayerRef(figure, 'body'),
      shadowBody: figureLayerRef(figure, 'shadow'),
      heads: [],
      randomPalettes: [],
    });
    const rows = withoutAbsentShadows([look('people/north/cook'), look('people/north/smith')], figures);
    expect(rows.map(({ shadowBody }) => shadowBody)).toEqual([
      undefined,
      'sprites/people/north/smith/shadow.bmd',
    ]);
  });

  it('refuses layers of different lengths and a file outside a clip', async () => {
    await put('sprites/people/north/cook/common/walk/shadow.bmd', bobFrames(1));
    await expect(readFigures({ data })).rejects.toThrow(/common\/walk differ in length/);
    await put('sprites/people/north/cook/body.bmd', bobFrames(1));
    await expect(readFigures({ data })).rejects.toThrow(/no clip's folder/);
  });
});
