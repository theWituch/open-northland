import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { figureLayerRef, GOODS_BMD } from '@open-northland/data';
import { type AtlasAlphaMode, type BobAtlas, packBobAtlas } from '@open-northland/formats/atlas/index';
import {
  type Bmd,
  BOB_TYPE_1BIT,
  BOB_TYPE_DOUBLE8BIT,
  decodeBmd,
  encodeBmd,
} from '@open-northland/formats/bmd/index';
import type { BmdPaletteBinding, PaletteAlias } from '@open-northland/formats/ini';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { packLineControl, sampleBmdBytes } from '../../../../../packages/formats/test/fixtures/bmd.js';
import { rampPalette, solidPalette } from '../../../../../packages/formats/test/fixtures/palette.js';
import { samplePcx } from '../../../../../packages/formats/test/fixtures/pcx.js';
import { collectReport } from '../../../src/report.js';
import { encodeAtlasImage } from '../../../src/stages/atlas-image.js';
import { convertBmdTree, convertShadowBmdTree } from '../../../src/stages/bmd/index.js';
import { BOBS_DIR, BobAtlasCatalog } from '../../../src/stages/content-tree.js';
import { indexSourceAssets } from '../../../src/stages/source-files.js';
import { makeTempDir } from '../../support/game-tree.js';
import { decodeAtlasImage, readServedManifest, readServedSheet } from '../../support/served-atlas.js';

const BEAR_CLIP = 'sprites/animals/bear/walk';
const BEAR_BODY = figureLayerRef('animals/bear', 'body');
const BEAR_SHADOW = figureLayerRef('animals/bear', 'shadow');

/** No stem the DOM shows: every bob set with several colourings shares an indexed sheet. */
const NO_DOM_PICTURES: ReadonlySet<string> = new Set();

/** `.bmd` bytes through a palette into the RGB atlas the stage writes for a bob set with one colouring. */
function bmdToAtlas(
  bytes: Uint8Array,
  palette: Uint8Array,
  alpha: AtlasAlphaMode = 'per-pixel',
  coverageBobs?: ReadonlySet<number>,
): BobAtlas {
  return packBobAtlas(decodeBmd(bytes), palette, { alpha, ...(coverageBobs ? { coverageBobs } : {}) });
}

describe('bmdToAtlas', () => {
  it('decodes a .bmd, packs an atlas, and yields an encodable image + manifest', async () => {
    const atlas = bmdToAtlas(sampleBmdBytes(), rampPalette());
    expect(atlas.manifest.frames).toHaveLength(1);
    const frame = atlas.manifest.frames[0];
    expect(frame?.bobId).toBe(10);
    expect(frame?.rect.width).toBe(2);
    expect(frame?.opaque).toBe(true);
    // The atlas image round-trips through the sheet encoder (proves it is a valid RGBA sheet).
    const decoded = await decodeAtlasImage(await encodeAtlasImage(atlas.image));
    expect(decoded.width).toBe(atlas.image.width);
    expect(decoded.height).toBe(atlas.image.height);
    // Manifest dimensions must agree with the image it describes.
    expect(atlas.manifest.width).toBe(atlas.image.width);
    expect(atlas.manifest.height).toBe(atlas.image.height);
  });

  it('bakes Double8Bit per-pixel alpha, or opaque colour + a time sheet for the house build-time path', () => {
    // One type-4 bob, a 2x1 raw run of [index, second] pairs: [4, 0x60], [8, 0xff].
    const bmd: Bmd = {
      version: 0,
      firstBobId: 10,
      bobCount: 1,
      generatedNonEmptyLines: 0,
      generatedEmptyLines: 0,
      generatedPackedLines: 0,
      bobs: [{ type: BOB_TYPE_DOUBLE8BIT, area: { x: 0, y: 0, width: 2, height: 1 }, misc: 0 }],
      packedLineData: Uint8Array.from([0x02, 4, 0x60, 8, 0xff, 0x00]),
      lineControl: Uint32Array.from([packLineControl(0, 0)]),
    };
    const bytes = encodeBmd(bmd);
    const graded = bmdToAtlas(bytes, rampPalette());
    const rect = graded.manifest.frames[0]?.rect;
    const alphaAt = (atlas: typeof graded, x: number): number =>
      atlas.image.rgba[((rect?.y ?? 0) * atlas.image.width + (rect?.x ?? 0) + x) * 4 + 3] ?? -1;
    expect(alphaAt(graded, 0)).toBe(0x60); // the alpha byte rides into the sheet
    expect(alphaAt(graded, 1)).toBe(0xff);
    const buildTime = bmdToAtlas(bytes, rampPalette(), 'build-time');
    expect(alphaAt(buildTime, 0)).toBe(0xff); // house colour plane replays the opaque blit
    expect(alphaAt(buildTime, 1)).toBe(0xff);
    // The second byte lands in the same-placement time sheet (grayscale threshold, alpha = written).
    expect(buildTime.timeImage).toBeDefined();
    const timeAt = (x: number, c: number): number =>
      buildTime.timeImage?.rgba[((rect?.y ?? 0) * buildTime.image.width + (rect?.x ?? 0) + x) * 4 + c] ?? -1;
    expect(timeAt(0, 0)).toBe(0x60);
    expect(timeAt(1, 0)).toBe(0xff);
    expect(timeAt(0, 3)).toBe(0xff);
    expect(graded.timeImage).toBeUndefined(); // the per-pixel bake emits no time sheet
    // A landscape bob in a house `.bmd` keeps its coverage; with no house bob left, no time sheet.
    const decor = bmdToAtlas(bytes, rampPalette(), 'build-time', new Set([10]));
    expect(alphaAt(decor, 0)).toBe(0x60);
    expect(decor.timeImage).toBeUndefined();
  });

  it('bakes a mixed house library: the house bob on the threshold, the decor bob on its coverage', () => {
    // Two type-4 bobs sharing one 2x1 run: bob 10 a house body, bob 11 decor no house draws.
    const pairs = [0x02, 4, 0x60, 8, 0xff, 0x00];
    const bmd: Bmd = {
      version: 0,
      firstBobId: 10,
      bobCount: 2,
      generatedNonEmptyLines: 0,
      generatedEmptyLines: 0,
      generatedPackedLines: 0,
      bobs: [
        { type: BOB_TYPE_DOUBLE8BIT, area: { x: 0, y: 0, width: 2, height: 1 }, misc: 0 },
        { type: BOB_TYPE_DOUBLE8BIT, area: { x: 0, y: 0, width: 2, height: 1 }, misc: 1 },
      ],
      packedLineData: Uint8Array.from([...pairs, ...pairs]),
      lineControl: Uint32Array.from([packLineControl(0, 0), packLineControl(0, pairs.length)]),
    };
    const atlas = bmdToAtlas(encodeBmd(bmd), rampPalette(), 'build-time', new Set([11]));
    expect(atlas.timeImage).toBeDefined();
    const [house, decor] = atlas.manifest.frames.map((f) => f.rect);
    const at = (image: typeof atlas.image | undefined, rect: typeof house, c: number): number =>
      image?.rgba[((rect?.y ?? 0) * atlas.image.width + (rect?.x ?? 0)) * 4 + c] ?? -1;
    expect(at(atlas.image, house, 3)).toBe(0xff);
    expect(at(atlas.timeImage, house, 0)).toBe(0x60);
    expect(at(atlas.image, decor, 3)).toBe(0x60);
    expect(at(atlas.timeImage, decor, 3)).toBe(0); // no threshold under the decor bob
  });
});

describe('convertBmdTree', () => {
  let out: string;
  let atlases: BobAtlasCatalog;

  beforeEach(async () => {
    out = (await makeTempDir('bmd')).path;
    atlases = new BobAtlasCatalog(out);
  });

  afterEach(async () => {
    await rm(out, { recursive: true, force: true });
  });

  /** Lays down a palette `.pcx` at a MIXED-case path (like the real ones) and a figure of one clip. */
  const layDownAssets = async (): Promise<void> => {
    await mkdir(join(out, 'Data', 'Pal'), { recursive: true });
    await mkdir(join(out, BEAR_CLIP), { recursive: true });
    await writeFile(join(out, 'Data', 'Pal', 'Bear01.pcx'), samplePcx().bytes);
    await writeFile(join(out, BEAR_CLIP, 'body.bmd'), sampleBmdBytes());
  };

  /** A binding + palette index referencing the laid-down assets by their LOWER-cased (normalized) paths. */
  const sampleBinding = (): { bindings: BmdPaletteBinding[]; palettes: PaletteAlias[] } => ({
    bindings: [{ bmd: BEAR_BODY, shadowBmd: undefined, paletteName: 'bear01', tribeId: 1, jobId: 2 }],
    palettes: [{ name: 'bear01', gfxFile: 'data/pal/bear01.pcx' }],
  });

  it('resolves a binding to its palette .pcx + body .bmd and writes an atlas PNG + manifest', async () => {
    await layDownAssets();
    const { bindings, palettes } = sampleBinding();

    const done = await convertBmdTree(
      { bindings, palettes, buildTimeBmds: new Set(), coverageBobs: new Map() },
      atlases,
      await indexSourceAssets({ data: out }),
      NO_DOM_PICTURES,
      [],
    );

    expect(done).toHaveLength(1);
    // The atlas is served under the layer's path; the palette editname rides in it as the per-creature
    // differentiator.
    expect(done[0]?.stem).toBe('animals/bear/body.bear01');
    expect(done[0]?.paletteName).toBe('bear01');
    // The manifest names the sheet it wrote, which decodes, and round-trips its frame table.
    const manifest = await readServedManifest(atlases, 'animals/bear/body.bear01');
    expect(done[0]?.image).toBe(`${BOBS_DIR}/${manifest.image}`);
    expect(manifest.image).toMatch(/^[0-9a-f]{16}\.webp$/);
    // A bob set with one colouring keeps its RGB sheet.
    expect(manifest.palette).toBeUndefined();
    const decoded = await readServedSheet(atlases, 'animals/bear/body.bear01');
    expect(decoded.width).toBeGreaterThan(0);
    expect(manifest.frames).toHaveLength(1);
    expect(manifest.frames[0]?.bobId).toBe(0);
    expect(manifest.width).toBe(decoded.width);
    expect(manifest.height).toBe(decoded.height);
  });

  it('writes a distinct atlas per palette when bindings share one body .bmd (per-creature recolour)', async () => {
    // The animals are one geometry recoloured per creature: many bindings collapse onto one body .bmd.
    // Naming on (bmd, palette) - not the .bmd alone - keeps each recolour its own file instead of
    // overwriting last-palette-wins.
    await layDownAssets();
    // A solid-red palette, distinguishable from the bear's ramp: without it the two carriers would be
    // byte-identical and the assertions below could not tell whose palette each atlas was coloured with.
    await writeFile(join(out, 'Data', 'Pal', 'Wolf01.pcx'), samplePcx(solidPalette(255, 0, 0)).bytes);
    const bindings: BmdPaletteBinding[] = [
      { bmd: BEAR_BODY, shadowBmd: undefined, paletteName: 'bear01', tribeId: 1, jobId: 2 },
      { bmd: BEAR_BODY, shadowBmd: undefined, paletteName: 'wolf01', tribeId: 1, jobId: 3 },
    ];
    const palettes: PaletteAlias[] = [
      { name: 'bear01', gfxFile: 'data/pal/bear01.pcx' },
      { name: 'wolf01', gfxFile: 'data/pal/wolf01.pcx' },
    ];

    const done = await convertBmdTree(
      { bindings, palettes, buildTimeBmds: new Set(), coverageBobs: new Map() },
      atlases,
      await indexSourceAssets({ data: out }),
      NO_DOM_PICTURES,
      [],
    );

    expect(done).toHaveLength(2);
    // One shared indexed sheet, each stem's manifest naming it with its own palette.
    expect(new Set(done.map((c) => c.image)).size).toBe(1);
    const [bearManifest, wolfManifest] = await Promise.all(
      ['animals/bear/body.bear01', 'animals/bear/body.wolf01'].map((stem) =>
        readServedManifest(atlases, stem),
      ),
    );
    expect(bearManifest?.palette).toBeDefined();
    expect(bearManifest?.imageEncoding).toBe('index-coverage-png');
    expect(bearManifest?.image).toMatch(/^[0-9a-f]{16}\.png$/);
    expect(wolfManifest?.palette).not.toBe(bearManifest?.palette);
    expect(done.map((c) => c.stem).sort()).toEqual(['animals/bear/body.bear01', 'animals/bear/body.wolf01']);
    // Each atlas was coloured through its own binding's palette, not one shared pick: same geometry,
    // so any pixel difference is the palette, and the wolf's every colour is its solid-red carrier.
    const sheetPixel = async (stem: string): Promise<number[]> => {
      const { x, y } = (await readServedManifest(atlases, stem)).frames[0]?.rect ?? { x: 0, y: 0 };
      const img = await readServedSheet(atlases, stem);
      const o = (y * img.width + x) * 4;
      return [...img.rgba.subarray(o, o + 4)];
    };
    const bear = await sheetPixel('animals/bear/body.bear01');
    const wolf = await sheetPixel('animals/bear/body.wolf01');
    expect(wolf.slice(0, 3)).toEqual([255, 0, 0]);
    expect(bear).not.toEqual(wolf);
  });

  it('keeps an RGB sheet per palette for each stem the DOM shows, however many colourings its set has', async () => {
    // The goods' pile icons are CSS crops of their sheets, which show pixels as they are.
    await layDownAssets();
    await mkdir(join(out, 'sprites/objects/goods/wood'), { recursive: true });
    await writeFile(join(out, 'sprites/objects/goods/wood/body.bmd'), sampleBmdBytes());
    await writeFile(join(out, 'Data', 'Pal', 'Wolf01.pcx'), samplePcx(solidPalette(255, 0, 0)).bytes);
    const bindings: BmdPaletteBinding[] = ['bear01', 'wolf01'].map((paletteName) => ({
      bmd: GOODS_BMD,
      shadowBmd: undefined,
      paletteName,
      tribeId: 1,
      jobId: 2,
    }));
    const palettes: PaletteAlias[] = [
      { name: 'bear01', gfxFile: 'data/pal/bear01.pcx' },
      { name: 'wolf01', gfxFile: 'data/pal/wolf01.pcx' },
    ];

    const done = await convertBmdTree(
      { bindings, palettes, buildTimeBmds: new Set(), coverageBobs: new Map() },
      atlases,
      await indexSourceAssets({ data: out }),
      new Set(['objects/goods/body.bear01', 'objects/goods/body.wolf01']),
      [],
    );

    expect(new Set(done.map((c) => c.image)).size).toBe(2);
    for (const stem of ['objects/goods/body.bear01', 'objects/goods/body.wolf01'])
      expect((await readServedManifest(atlases, stem)).palette).toBeUndefined();
  });

  it('skips a binding whose .bmd is missing under out, and reports it', async () => {
    // Palette .pcx present, body .bmd absent.
    await mkdir(join(out, 'Data', 'Pal'), { recursive: true });
    await writeFile(join(out, 'Data', 'Pal', 'Bear01.pcx'), samplePcx().bytes);
    const { bindings, palettes } = sampleBinding();
    const tree = await indexSourceAssets({ data: out });

    const { result: done, report } = await collectReport(() =>
      convertBmdTree(
        { bindings, palettes, buildTimeBmds: new Set(), coverageBobs: new Map() },
        atlases,
        tree,
        NO_DOM_PICTURES,
        [],
      ),
    );

    expect(done).toEqual([]);
    expect(report.missing).toEqual([
      {
        stage: 'bmd',
        subject: BEAR_BODY,
        reason: `bmd ${BEAR_BODY} not found in any source layer`,
      },
    ]);
  });
});

describe('convertShadowBmdTree', () => {
  let out: string;
  let atlases: BobAtlasCatalog;

  beforeEach(async () => {
    out = (await makeTempDir('bmd')).path;
    atlases = new BobAtlasCatalog(out);
  });

  afterEach(async () => {
    await rm(out, { recursive: true, force: true });
  });

  /** One type-2 (1-bit mask) shadow bob - a raw run of 2 set pixels (pure RLE, no pixel bytes). */
  const shadowBmdBytes = (): Uint8Array =>
    encodeBmd({
      version: 0,
      firstBobId: 10,
      bobCount: 1,
      generatedNonEmptyLines: 0,
      generatedEmptyLines: 0,
      generatedPackedLines: 0,
      bobs: [{ type: BOB_TYPE_1BIT, area: { x: 0, y: 0, width: 2, height: 1 }, misc: 0 }],
      packedLineData: Uint8Array.from([0x02, 0x00]),
      lineControl: Uint32Array.from([packLineControl(0, 0)]),
    });

  const shadowBinding = (paletteName = 'bear01'): BmdPaletteBinding => ({
    bmd: BEAR_BODY,
    shadowBmd: BEAR_SHADOW,
    paletteName,
    tribeId: 1,
    jobId: 2,
  });

  const convert = async (bindings: BmdPaletteBinding[]): Promise<string[]> =>
    convertShadowBmdTree(
      { bindings, palettes: [], buildTimeBmds: new Set(), coverageBobs: new Map() },
      atlases,
      await indexSourceAssets({ data: out }),
    );

  it('writes the `<figure>/shadow.shadow` stem - the name the app joins on', async () => {
    await mkdir(join(out, BEAR_CLIP), { recursive: true });
    await writeFile(join(out, BEAR_CLIP, 'body.bmd'), sampleBmdBytes());
    await writeFile(join(out, BEAR_CLIP, 'shadow.bmd'), shadowBmdBytes());

    const done = await convert([shadowBinding()]);

    // The literal `.shadow.` filenames are the contract `servedShadowStem` (packages/content) resolves
    // against - a drift here silently degrades to shadow-less rendering.
    const manifest = await readServedManifest(atlases, 'animals/bear/shadow.shadow');
    expect(done).toEqual([`${BOBS_DIR}/${manifest.image}`]);
    const decoded = await readServedSheet(atlases, 'animals/bear/shadow.shadow');
    expect(decoded.width).toBeGreaterThan(0);
    expect(manifest.frames).toHaveLength(1);
    expect(manifest.frames[0]?.bobId).toBe(0);
  });

  it('writes nothing for a figure that casts no shadow', async () => {
    const { result: done, report } = await collectReport(() => convert([shadowBinding()]));

    expect(done).toEqual([]);
    expect(report.missing).toEqual([]);
  });
});

describe('convertBmdTree build-time bake', () => {
  let out: string;
  let atlases: BobAtlasCatalog;
  const HOUSE = figureLayerRef('buildings/north/house', 'body');
  const HALL = figureLayerRef('buildings/north/hall', 'body');
  const FERN = figureLayerRef('objects/fern', 'body');

  /** Lays down a figure of one clip with the frames of `bytes`. */
  const putClip = async (figure: string, bytes: Uint8Array): Promise<void> => {
    const clip = join(out, 'sprites', figure, 'finished');
    await mkdir(clip, { recursive: true });
    await writeFile(join(clip, 'body.bmd'), bytes);
  };

  beforeEach(async () => {
    out = (await makeTempDir('bmd')).path;
    atlases = new BobAtlasCatalog(out);
  });

  afterEach(async () => {
    await rm(out, { recursive: true, force: true });
  });

  it('bakes a claimed .bmd opaque for EVERY palette; an unclaimed one keeps per-pixel alpha', async () => {
    // A Double8Bit bob with a graded alpha byte (0x40) - the observable the modes differ on.
    const doubleBmd: Bmd = {
      version: 0,
      firstBobId: 10,
      bobCount: 1,
      generatedNonEmptyLines: 0,
      generatedEmptyLines: 0,
      generatedPackedLines: 0,
      bobs: [{ type: BOB_TYPE_DOUBLE8BIT, area: { x: 0, y: 0, width: 1, height: 1 }, misc: 0 }],
      packedLineData: Uint8Array.from([0x01, 4, 0x40, 0x00]),
      lineControl: Uint32Array.from([packLineControl(0, 0)]),
    };
    await mkdir(join(out, 'Data', 'Pal'), { recursive: true });
    await writeFile(join(out, 'Data', 'Pal', 'House01.pcx'), samplePcx().bytes);
    await writeFile(join(out, 'Data', 'Pal', 'Ruins01.pcx'), samplePcx().bytes);
    await putClip('buildings/north/house', encodeBmd(doubleBmd));
    await putClip('objects/fern', encodeBmd(doubleBmd));
    const bindings: BmdPaletteBinding[] = [
      // A [GfxHouse]-claimed bmd under TWO palettes (the landscape-twin case) + an unclaimed decal.
      {
        bmd: HOUSE,
        shadowBmd: undefined,
        paletteName: 'house01',
        tribeId: undefined,
        jobId: undefined,
      },
      {
        bmd: HOUSE,
        shadowBmd: undefined,
        paletteName: 'ruins01',
        tribeId: undefined,
        jobId: undefined,
      },
      {
        bmd: FERN,
        shadowBmd: undefined,
        paletteName: 'house01',
        tribeId: undefined,
        jobId: undefined,
      },
    ];
    const palettes: PaletteAlias[] = [
      { name: 'house01', gfxFile: 'data/pal/house01.pcx' },
      { name: 'ruins01', gfxFile: 'data/pal/ruins01.pcx' },
    ];

    await convertBmdTree(
      { bindings, palettes, buildTimeBmds: new Set([HOUSE]), coverageBobs: new Map() },
      atlases,
      await indexSourceAssets({ data: out }),
      NO_DOM_PICTURES,
      [],
    );

    const alphaOf = async (stem: string): Promise<number> => {
      const img = await readServedSheet(atlases, stem);
      return img.rgba[(1 * img.width + 1) * 4 + 3] ?? -1; // the 1x1 frame sits at the gutter origin
    };
    expect(await alphaOf('buildings/north/house/body.house01')).toBe(255); // claimed → opaque colour plane
    expect(await alphaOf('buildings/north/house/body.ruins01')).toBe(255); // ...for every recolour of that bmd
    expect(await alphaOf('objects/fern/body.house01')).toBe(0x40); // unclaimed → per-pixel alpha survives

    // The claimed bmd's second byte lands in the time sheet the manifest names.
    const manifest = await readServedManifest(atlases, 'buildings/north/house/body.house01');
    expect(manifest.buildImage).toBeDefined();
    const timeSheet = await decodeAtlasImage(await readFile(join(out, BOBS_DIR, manifest.buildImage ?? '')));
    expect(timeSheet.rgba[(1 * timeSheet.width + 1) * 4] ?? -1).toBe(0x40); // the threshold, in R
    expect((await readServedManifest(atlases, 'objects/fern/body.house01')).buildImage).toBeUndefined();
    // The two recolours share one palette here, so both sheets are byte-identical: one file each.
    const ruins = await readServedManifest(atlases, 'buildings/north/house/body.ruins01');
    expect([ruins.image, ruins.buildImage]).toEqual([manifest.image, manifest.buildImage]);
  });

  it('serves a claimed .bmd indexed in one colouring too, beside its colours for a stem the DOM shows', async () => {
    await mkdir(join(out, 'Data', 'Pal'), { recursive: true });
    await writeFile(join(out, 'Data', 'Pal', 'House01.pcx'), samplePcx().bytes);
    await putClip('buildings/north/house', sampleBmdBytes());
    await putClip('buildings/north/hall', sampleBmdBytes());
    const binding = (bmd: string): BmdPaletteBinding => ({
      bmd,
      shadowBmd: undefined,
      paletteName: 'house01',
      tribeId: undefined,
      jobId: undefined,
    });
    const claimed = [HOUSE, HALL];
    await convertBmdTree(
      {
        bindings: claimed.map(binding),
        palettes: [{ name: 'house01', gfxFile: 'data/pal/house01.pcx' }],
        buildTimeBmds: new Set(claimed),
        coverageBobs: new Map(),
      },
      atlases,
      await indexSourceAssets({ data: out }),
      new Set(['buildings/north/hall/body.house01']),
      [],
    );

    const house = await readServedManifest(atlases, 'buildings/north/house/body.house01');
    const hall = await readServedManifest(atlases, 'buildings/north/hall/body.house01');
    expect([house.imageEncoding, house.picture]).toEqual(['index-coverage-png', undefined]);
    expect(hall.imageEncoding).toBe('index-coverage-png');
    // The picture shows what the indexed sheet draws through the stem's palette.
    const picture = await decodeAtlasImage(await readFile(join(out, BOBS_DIR, hall.picture ?? '')));
    expect(picture).toEqual(await readServedSheet(atlases, 'buildings/north/hall/body.house01'));
  });
});
