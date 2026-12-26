import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { bobFrames } from '../../../../../packages/formats/test/fixtures/bmd.js';
import { collectReport } from '../../../src/report.js';
import { resolveGraphicsBindings } from '../../../src/stages/bmd/index.js';
import { makeTempDir } from '../../support/game-tree.js';

/** Engine-owned bindings appended on every resolve; no ordinary graphics record names these pairs. */
const FISH_BINDING = ['sprites/animals/fish/body.bmd', 'fishes'];
const GUIDEPOST_BINDING = ['sprites/objects/signpost/body.bmd', 'bridge01'];
/** The homes in the palette the game adds, which no record names. */
const HOME_BINDING = ['sprites/buildings/viking/home/body.bmd', 'house02'];

describe('resolveGraphicsBindings', () => {
  let game: string;

  /** Lays down a figure with that many frames in each clip. */
  const putClips = async (figure: string, clips: Readonly<Record<string, number>>): Promise<void> => {
    for (const [clip, frames] of Object.entries(clips)) {
      const folder = join(game, 'sprites', figure, clip);
      await mkdir(folder, { recursive: true });
      await writeFile(join(folder, 'body.bmd'), bobFrames(...Array<number>(frames).fill(1)));
    }
  };

  beforeEach(async () => {
    game = (await makeTempDir('gfx')).path;
  });

  afterEach(async () => {
    await rm(game, { recursive: true, force: true });
  });

  it('merges the mod [jobbasegraphics] human body/head bobs onto the base animals bindings', async () => {
    const inis = join('Data', 'engine2d', 'inis');
    await mkdir(join(game, inis, 'animals'), { recursive: true });
    await mkdir(join(game, 'rules/types', 'humanstype'), { recursive: true });
    await writeFile(
      join(game, inis, 'animals', 'jobgraphics.ini'),
      '[jobgraphics]\nfigure "animals/lion"\ngfxpalettebody "Lion01"\n',
    );
    await writeFile(
      join(game, 'rules/types', 'humanstype', 'jobgraphics.ini'),
      '[jobbasegraphics]\nlogictribe 1\nlogicjob 6\n' +
        'figure "people/north/cook"\nheads "hat" "bald"\n' +
        'gfxpalettebasebody "human_body"\ngfxpalettebasehead "human_head"\ngfxpaletterandom "Vik_Man_Base"\n',
    );

    const { bindings } = await resolveGraphicsBindings({ data: game });

    // Base animals binding first, then the flattened mod body + heads.
    expect(bindings.map((b) => [b.bmd, b.paletteName])).toEqual([
      ['sprites/animals/lion/body.bmd', 'lion01'],
      ['sprites/people/north/cook/body.bmd', 'human_body'],
      ['sprites/people/north/cook/head_hat.bmd', 'human_head'],
      ['sprites/people/north/cook/head_bald.bmd', 'human_head'],
      FISH_BINDING,
      GUIDEPOST_BINDING,
      HOME_BINDING,
    ]);
    // The body slot keeps its shadow + cross-refs; the random tint is not emitted as a binding.
    expect(bindings[1]?.shadowBmd).toBe('sprites/people/north/cook/shadow.bmd');
    expect(bindings[1]?.tribeId).toBe(1);
    expect(bindings[1]?.jobId).toBe(6);
    expect(bindings.some((b) => b.paletteName === 'vik_man_base')).toBe(false);
  });

  it('reads the figures of the flat animal and vehicle records, each with its shadow', async () => {
    const inis = join('Data', 'engine2d', 'inis');
    await mkdir(join(game, inis, 'animals'), { recursive: true });
    await mkdir(join(game, 'rules/types', 'vehiclestype'), { recursive: true });
    await writeFile(
      join(game, inis, 'animals', 'jobgraphics.ini'),
      '[jobgraphics]\nlogictribe 25\nlogicjob 49\nfigure "animals/lion"\ngfxpalettebody "Lion01"\n',
    );
    await writeFile(
      join(game, 'rules/types', 'vehiclestype', 'jobgraphics.ini'),
      '[jobgraphics]\nlogictribe 1\nlogicvehicle 2\nfigure "vehicles/cart"\ngfxpalettebody "OxCart"\n\n' +
        '[jobgraphics]\nlogictribe 3\nlogicvehicle 4\n' +
        'figure "vehicles/ship"\ngfxpalettebody "Human_Ship01"\n',
    );

    const { bindings } = await resolveGraphicsBindings({ data: game });

    expect(bindings).toEqual([
      {
        bmd: 'sprites/animals/lion/body.bmd',
        shadowBmd: 'sprites/animals/lion/shadow.bmd',
        paletteName: 'lion01',
        tribeId: 25,
        jobId: 49,
      },
      {
        bmd: 'sprites/vehicles/cart/body.bmd',
        shadowBmd: 'sprites/vehicles/cart/shadow.bmd',
        paletteName: 'oxcart',
        tribeId: 1,
        jobId: undefined,
      },
      {
        bmd: 'sprites/vehicles/ship/body.bmd',
        shadowBmd: 'sprites/vehicles/ship/shadow.bmd',
        paletteName: 'human_ship01',
        tribeId: 3,
        jobId: undefined,
      },
      expect.objectContaining({ bmd: FISH_BINDING[0], paletteName: FISH_BINDING[1] }),
      expect.objectContaining({ bmd: GUIDEPOST_BINDING[0], paletteName: GUIDEPOST_BINDING[1] }),
      expect.objectContaining({ bmd: HOME_BINDING[0], paletteName: HOME_BINDING[1] }),
    ]);
  });

  it('claims [GfxHouse] .bmds for the opaque-alpha bake (mod houses.ini leg)', async () => {
    await putClips('buildings/north/hut', { finished: 1 });
    await mkdir(join(game, 'rules/buildings'), { recursive: true });
    await writeFile(
      join(game, 'rules/buildings', 'houses.ini'),
      '[GfxHouse]\nEditName "viking home"\n' +
        'figure "buildings/north/hut"\n' +
        'GfxPalette "house01" "house02"\n',
    );

    const { bindings, buildTimeBmds } = await resolveGraphicsBindings({ data: game });

    // Every palette recolour becomes a binding, and the CLAIM is on the .bmd path alone, so the
    // landscape twins of the same geometry bake opaque too, except the bobs they draw themselves.
    expect(bindings.map((b) => [b.bmd, b.paletteName])).toEqual([
      ['sprites/buildings/north/hut/body.bmd', 'house01'],
      ['sprites/buildings/north/hut/body.bmd', 'house02'],
      FISH_BINDING,
      GUIDEPOST_BINDING,
      HOME_BINDING,
    ]);
    expect([...buildTimeBmds]).toEqual(['sprites/buildings/north/hut/body.bmd']);
  });

  it('keeps the landscape-only bobs of a house .bmd on coverage, and a bob a house also draws on the threshold', async () => {
    await putClips('objects/wonders', { c: 1, d: 1, e: 2, f: 1, g: 1, h: 1 });
    await mkdir(join(game, 'rules/objects'), { recursive: true });
    await mkdir(join(game, 'rules/buildings'), { recursive: true });
    await writeFile(
      join(game, 'rules/buildings', 'houses.ini'),
      '[GfxHouse]\nEditName "wonder"\nfigure "objects/wonders"\nGfxPalette "wonder01"\n' +
        'GfxBobId 0 "c"\nGfxBobConstructionLayer 0 0 "d" "" 0 100\nGfxOverlay 0 4 1 0 0 1 "e"\nGfxOverlay 0 3 1 9 9 0\n' +
        'Gfxdoorbobid 0 1 "g"\n',
    );
    await writeFile(
      join(game, 'rules/objects', 'landscapes.ini'),
      '[GfxLandscape]\nEditName "beacon"\nfigure "objects/wonders"\nGfxPalette "glow01"\n' +
        'GfxFrames 1 "c"\nGfxFrames 2 "e" 1\nGfxFrames 3 "f"\nGfxFrames 4 "g"\nGfxFrames 5 "h"\n',
    );

    const { coverageBobs } = await resolveGraphicsBindings({ data: game });

    // The clips lie in name order: c 0, d 1, e 2 and 3, f 4, g 5, h 6. All but f and h are the house's (body,
    // layer, overlay frames, door); the type-3 overlay names no bob.
    expect([...(coverageBobs.get('sprites/objects/wonders/body.bmd') ?? [])]).toEqual([4, 6]);
  });

  it('merges every binding skin in source-table order, then the pairs no record names', async () => {
    await putClips('buildings/north/hut', { finished: 1 });
    await putClips('objects/trees', { still: 2 });
    const inis = join('Data', 'engine2d', 'inis');
    await mkdir(join(game, inis, 'animals'), { recursive: true });
    for (const dir of ['types/humanstype', 'types/vehiclestype', 'buildings', 'objects']) {
      await mkdir(join(game, 'rules', dir), { recursive: true });
    }
    await writeFile(
      join(game, inis, 'animals', 'jobgraphics.ini'),
      '[jobgraphics]\nfigure "animals/bear"\ngfxpalettebody "Animal01"\n',
    );
    await writeFile(
      join(game, 'rules/objects', 'landscapes.ini'),
      '[GfxLandscape]\nEditName "yew 01"\nfigure "objects/trees"\nGfxPalette "Tree01"\nGfxFrames 1 "still"\n' +
        // A second species sharing the same bob+palette - dropped by the landscape leg's own dedupe.
        '[GfxLandscape]\nEditName "fir 01"\nfigure "objects/trees"\nGfxPalette "Tree01"\n',
    );
    await writeFile(
      join(game, 'rules/types', 'humanstype', 'jobgraphics.ini'),
      '[jobbasegraphics]\nfigure "people/north/cook"\ngfxpalettebasebody "ModBody01"\n',
    );
    await writeFile(
      join(game, 'rules/types', 'vehiclestype', 'jobgraphics.ini'),
      '[jobgraphics]\nfigure "vehicles/cart"\ngfxpalettebody "ModCart01"\n',
    );
    await writeFile(
      join(game, 'rules/buildings', 'houses.ini'),
      '[GfxHouse]\nEditName "viking home"\n' + 'figure "buildings/north/hut"\nGfxPalette "House01"\n',
    );

    const { bindings, buildTimeBmds, coverageBobs } = await resolveGraphicsBindings({ data: game });

    expect(bindings.map((b) => [b.bmd, b.paletteName])).toEqual([
      ['sprites/animals/bear/body.bmd', 'animal01'],
      ['sprites/objects/trees/body.bmd', 'tree01'],
      ['sprites/people/north/cook/body.bmd', 'modbody01'],
      ['sprites/vehicles/cart/body.bmd', 'modcart01'],
      ['sprites/buildings/north/hut/body.bmd', 'house01'],
      FISH_BINDING,
      GUIDEPOST_BINDING,
      HOME_BINDING,
    ]);
    // Only the [GfxHouse] leg claims a build-time bake; coverage bobs exist only inside a house's figure.
    expect([...buildTimeBmds]).toEqual(['sprites/buildings/north/hut/body.bmd']);
    expect([...coverageBobs]).toEqual([]);
  });

  it('returns only the engine-owned bindings and reports the sources when every one is missing', async () => {
    const { result, report } = await collectReport(() => resolveGraphicsBindings({ data: game })); // nothing laid down
    const { bindings, palettes } = result;

    // Unconditional engine bindings remain (convertBmdTree skips them when unresolvable).
    expect(bindings.map((b) => [b.bmd, b.paletteName])).toEqual([
      FISH_BINDING,
      GUIDEPOST_BINDING,
      HOME_BINDING,
    ]);
    expect(palettes).toEqual([]);
    expect(report.missing).toContainEqual({
      stage: 'graphics bindings',
      subject: expect.stringMatching(/animals\/jobgraphics\.ini$/),
      reason: 'not found or corrupt',
    });
  });
});
