import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { emptySoundBank, SoundBanksDocument, type SoundQuality } from '@open-northland/data';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { statIfExists, writeFileWithParents } from '../../src/files.js';
import { copySounds, loopedBedClips, MAX_BANK_BYTES } from '../../src/stages/sounds/index.js';
import { type GameOutTemp, makeGameOutTemp } from '../support/game-tree.js';

/** Each copy of a clip is its own bytes behind a one-byte quality tag. */
const QUALITY_TAG: Readonly<Record<SoundQuality, number>> = { lossless: 0xf1, compact: 0x0c };

const NO_LOOPS: ReadonlySet<string> = new Set();

async function readIndex(out: string): Promise<SoundBanksDocument> {
  return SoundBanksDocument.parse(JSON.parse(await readFile(join(out, 'sounds', 'banks.json'), 'utf8')));
}

describe('copySounds', () => {
  let temp: GameOutTemp;

  beforeEach(async () => {
    temp = await makeGameOutTemp('sounds');
  });

  afterEach(() => temp.cleanup());

  /** Lays a clip's two copies into the pack; `stem` is relative to its sounds folder. */
  async function clip(stem: string, body: Uint8Array): Promise<void> {
    for (const [quality, tag] of [
      ['flac', QUALITY_TAG.lossless],
      ['ogg', QUALITY_TAG.compact],
    ] as const) {
      await temp.write(`sounds/${stem}.${quality}`, Buffer.concat([Uint8Array.of(tag), body]));
    }
  }

  it('copies each clip in every quality to the lower-cased path the IR references', async () => {
    await clip('Static/Axe01', Uint8Array.of(1));
    await clip('gui/click_confirm', Uint8Array.of(2));
    const report = await copySounds({ data: temp.game }, temp.out, NO_LOOPS);
    expect(report).toMatchObject({ clips: 2, banks: 2, bytes: { lossless: 4, compact: 4 } });
    expect([...(await readFile(join(temp.out, 'sounds/static/axe01.flac')))]).toEqual([
      QUALITY_TAG.lossless,
      1,
    ]);
    expect([...(await readFile(join(temp.out, 'sounds/static/axe01.ogg')))]).toEqual([
      QUALITY_TAG.compact,
      1,
    ]);
    expect(Object.keys((await readIndex(temp.out)).clips).sort()).toEqual([
      'gui/click_confirm.wav',
      'static/axe01.wav',
    ]);
  });

  it('packs a folder into one bank per quality and indexes each clip span', async () => {
    await clip('humantalk/a', Uint8Array.of(1, 1));
    await clip('humantalk/b', Uint8Array.of(2, 2, 2));
    await clip('humantalk/latin/c', Uint8Array.of(3));
    await copySounds({ data: temp.game }, temp.out, NO_LOOPS);
    const index = await readIndex(temp.out);
    expect(index.losslessOnly).toEqual([]);
    expect(index.clips['humantalk/b.wav']).toEqual({
      bank: 'humantalk-0',
      spans: { lossless: { offset: 3, length: 4 }, compact: { offset: 3, length: 4 } },
    });
    expect(index.clips['humantalk/latin/c.wav']?.bank).toBe('humantalk-latin-0');
    const bank = await readFile(join(temp.out, 'sounds/banks/humantalk-0.compact.bin'));
    expect([...bank]).toEqual([QUALITY_TAG.compact, 1, 1, QUALITY_TAG.compact, 2, 2, 2]);
  });

  it('fills a looped bed compact span with its lossless bytes but still writes its Opus file', async () => {
    await clip('ambient/meadow1', Uint8Array.of(1));
    await clip('ambient/bird_01', Uint8Array.of(2));
    const beds = loopedBedClips({
      ...emptySoundBank(),
      ambient: [
        {
          name: 'Meadow Green',
          patternGroups: ['meadow green'],
          landscapeGroups: [],
          sfx: [{ file: 'ambient/meadow1.wav', params: [] }],
        },
        {
          name: 'All Trees',
          patternGroups: [],
          landscapeGroups: ['trees'],
          sfx: [{ file: 'ambient/bird_01.wav', params: [] }],
        },
      ],
    });
    const report = await copySounds({ data: temp.game }, temp.out, beds);
    expect((await readIndex(temp.out)).losslessOnly).toEqual(['ambient/meadow1.wav']);
    const bank = await readFile(join(temp.out, 'sounds/banks/ambient-0.compact.bin'));
    expect([...bank]).toEqual([QUALITY_TAG.compact, 2, QUALITY_TAG.lossless, 1]);
    expect([...(await readFile(join(temp.out, 'sounds/ambient/meadow1.ogg')))]).toEqual([
      QUALITY_TAG.compact,
      1,
    ]);
    expect(report.bytes).toEqual({ lossless: 4, compact: 4 });
  });

  it('opens a new bank before one would pass the size cap', async () => {
    const half = new Uint8Array(MAX_BANK_BYTES / 2);
    for (const name of ['a', 'b', 'c']) await clip(`ambient/${name}`, half);
    const report = await copySounds({ data: temp.game }, temp.out, NO_LOOPS);
    const index = await readIndex(temp.out);
    expect(report.banks).toBe(3);
    expect(['a', 'b', 'c'].map((name) => index.clips[`ambient/${name}.wav`]?.bank)).toEqual([
      'ambient-0',
      'ambient-1',
      'ambient-2',
    ]);
  });

  it('leaves other files alone and clears an earlier run', async () => {
    await temp.write('sounds/attack-alerts/alerts.json', Uint8Array.of(1));
    await clip('misc/thunder', Uint8Array.of(1));
    await writeFileWithParents(join(temp.out, 'sounds/misc/thunder.wav'), Uint8Array.of(9));
    const report = await copySounds({ data: temp.game }, temp.out, NO_LOOPS);
    expect(report.clips).toBe(1);
    expect(await statIfExists(join(temp.out, 'sounds/misc/thunder.wav'))).toBeUndefined();
  });

  it('fails on a clip that lacks one of its copies', async () => {
    await temp.write('sounds/gui/click.ogg', Uint8Array.of(1));
    await expect(copySounds({ data: temp.game }, temp.out, NO_LOOPS)).rejects.toThrow(
      'the pack has no sounds/gui/click.flac',
    );
  });
});
