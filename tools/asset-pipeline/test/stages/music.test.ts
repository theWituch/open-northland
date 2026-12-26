import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { MUSIC_MANIFEST_VERSION, MusicManifestDocument } from '@open-northland/data';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { statIfExists, writeFileWithParents } from '../../src/files.js';
import { collectReport } from '../../src/report.js';
import { copyMusic } from '../../src/stages/music.js';
import { type GameOutTemp, makeGameOutTemp } from '../support/game-tree.js';

const track = (stem: string) => ({
  file: `${stem}.ogg`,
  loopStartS: 1,
  loopEndS: 2,
  loudnessLufs: -20,
  gainDb: 0,
  segmentSha256: '0'.repeat(64),
});

describe('copyMusic', () => {
  let temp: GameOutTemp;

  beforeEach(async () => {
    temp = await makeGameOutTemp('music');
  });

  afterEach(() => temp.cleanup());

  const list = (document: unknown) =>
    temp.write('music/tracks.json', new TextEncoder().encode(JSON.stringify(document)));
  const copy = () => collectReport(() => copyMusic({ data: temp.game }, temp.out));

  it('copies the tracks with a manifest, leaves out one without a file and clears an earlier run', async () => {
    await list({ version: 1, tracks: { theme: track('theme'), gone: track('gone') } });
    await temp.write('music/theme.ogg', Uint8Array.of(7));
    await writeFileWithParents(join(temp.out, 'music/old.ogg'), Uint8Array.of(9));
    const { result, report } = await copy();
    expect(result).toBe(1);
    expect(report.missing).toEqual([
      { stage: 'music', subject: 'gone', reason: 'no music/gone.ogg in the pack' },
    ]);
    const manifest = MusicManifestDocument.parse(
      JSON.parse(await readFile(join(temp.out, 'music/manifest.json'), 'utf8')),
    );
    expect(manifest).toEqual({ version: MUSIC_MANIFEST_VERSION, tracks: { theme: track('theme') } });
    expect([...(await readFile(join(temp.out, 'music/theme.ogg')))]).toEqual([7]);
    expect(await statIfExists(join(temp.out, 'music/old.ogg'))).toBeUndefined();
  });

  it('reports a pack without a soundtrack and rejects a list of another layout', async () => {
    expect((await copy()).report.missing).toEqual([
      { stage: 'music', subject: 'soundtrack', reason: 'no music/tracks.json in the pack' },
    ]);
    await list({ version: 2, tracks: {} });
    await expect(copy()).rejects.toThrow('music/tracks.json: ');
  });
});
