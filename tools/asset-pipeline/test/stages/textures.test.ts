import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { collectReport } from '../../src/report.js';
import { copyTextures, reportAbsentOverlays } from '../../src/stages/textures.js';
import { type GameOutTemp, makeGameOutTemp } from '../support/game-tree.js';

describe('ground pages', () => {
  let temp: GameOutTemp;

  beforeEach(async () => {
    temp = await makeGameOutTemp('textures');
  });

  afterEach(() => temp.cleanup());

  it('copies the pages lower-cased and leaves other files alone', async () => {
    await temp.write('textures/Text_000.PNG', Uint8Array.of(1));
    await temp.write('textures/edge.masked.png', Uint8Array.of(2));
    await temp.write('textures/notes.txt', Uint8Array.of(3));
    await temp.write('textures/old/text_001.png', Uint8Array.of(4));
    const pages = await copyTextures({ data: temp.game }, temp.out);
    expect([...pages].sort()).toEqual(['edge.masked.png', 'text_000.png']);
    expect((await readdir(join(temp.out, 'textures'))).sort()).toEqual(['edge.masked.png', 'text_000.png']);
    expect([...(await readFile(join(temp.out, 'textures/text_000.png')))]).toEqual([1]);
  });

  it('reports an overlay a transition draws without its page, once', async () => {
    const drawn = (stem: string) => ({ texture: `data/t/${stem}.pcx`, textureAlpha: `data/t/${stem}_a.pcx` });
    const { report } = await collectReport(async () =>
      reportAbsentOverlays([drawn('edge'), drawn('gone'), drawn('gone'), {}], new Set(['edge.masked.png'])),
    );
    expect(report.missing.map(({ subject }) => subject)).toEqual(['masked page gone.masked.png']);
  });
});
