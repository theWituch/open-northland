import { BOB_TYPE_1BIT, BOB_TYPE_8BIT } from '@open-northland/formats/bmd/index';
import type { Picture } from '../../../../../src/entries/sprite/document/picture.js';
import { bmdBytes, type Cell, EMPTY, picture } from '../clip.js';
import { DEMO_BAND, DEMO_BASES, demoColourFiles } from './colours.js';
import { demoBody, demoBodyShadow, demoClips, demoHead } from './figure.js';
import { FramePainter } from './frame-painter.js';

const [WARM, COOL] = DEMO_BASES;
const DEMO_TRIBE = 1;

/** The folder of each demo figure. */
export const DEMO_FIGURE = {
  worker: 'people/demo/worker',
  house: 'buildings/demo/house',
  trees: 'objects/demo_trees',
  cart: 'vehicles/demo_cart',
  smoke: 'effects/demo_smoke',
  buttons: 'interface/demo_buttons',
} as const;

/** The path of one clip's layer in the demo pack. */
export const demoFile = (figure: keyof typeof DEMO_FIGURE, clip: string, layer = 'body'): string =>
  `sprites/${DEMO_FIGURE[figure]}/${clip}/${layer}.bmd`;

const RULES: Readonly<Record<string, string>> = {
  'rules/types/humanstype/jobgraphics.ini': [
    look(6, WARM, ['demo_blond', 'demo_dark', 'demo_red']),
    look(5, COOL, ['demo_blond']),
    look(31, WARM, []),
  ].join('\n'),
  'rules/types/vehiclestype/jobgraphics.ini': `[jobgraphics]
logictribe ${DEMO_TRIBE}
logicvehicle 1
figure "${DEMO_FIGURE.cart}"
gfxpalettebody "${WARM}"`,
  'rules/buildings/houses.ini': `[GfxHouse]
EditName "demo house"
LogicType 0 2
LogicTribeType ${DEMO_TRIBE}
figure "${DEMO_FIGURE.house}"
GfxPalette "${WARM}" "${COOL}"
GfxBobId 0 "finished"
GfxBobConstructionLayer 0 0 "stage_1" "stage_1" 0 60
GfxBobConstructionLayer 0 0 "finished" "finished" 40 100
GfxOverlay 0 4 1 0 0 1 "smoke" 0 1 2`,
  'rules/buildings/map-houses.ini': '',
  'rules/objects/landscapes.ini': `[GfxLandscape]
EditName "demo tree"
figure "${DEMO_FIGURE.trees}"
GfxPalette "${WARM}"
GfxFrames 0 "sway"
GfxFrames 1 "stump"`,
  'rules/particles/particles.ini': `[particel]
name "demo smoke"
figure "${DEMO_FIGURE.smoke}"
palette "${COOL}"
gfxframes 0 "rise"`,
  'rules/tribes/tribetypes.ini': `[tribetype]
type ${DEMO_TRIBE}
name "demo tribe"`,
  'Data/logic/jobtypes.ini': `[jobtype]
type 5
name "demo_woman"
[jobtype]
type 6
name "demo_worker"
[jobtype]
type 31
name "demo_soldier"`,
  'Data/logic/vehicletypes.ini': `[vehicletype]
type 1
name "demo_cart"`,
  'Data/engine2d/inis/animals/jobgraphics.ini': '',
};

function look(job: number, palette: string, random: readonly string[]): string {
  return `[jobbasegraphics]
logictribe ${DEMO_TRIBE}
logicjob ${job}
figure "${DEMO_FIGURE.worker}"
heads "short" "bearded"
gfxpalettebasebody "${palette}"
gfxpalettebasehead "${palette}"
${random.map((name) => `gfxpaletterandom "${name}"`).join('\n')}`;
}

/**
 * A small data pack this project made up, every file by its path below `base/`: a walking figure with two
 * heads, a house with a build stage, a tree, a cart, smoke and buttons no rule names.
 */
export function demoPack(): Map<string, Uint8Array> {
  const text = new TextEncoder();
  const worker = (layer: string, pictures: readonly Picture[]) =>
    Object.entries(demoClips(pictures)).map(([clip, own]) => [demoFile('worker', clip, layer), own] as const);
  const sprites: readonly (readonly [string, readonly Picture[]])[] = [
    ...worker('body', demoBody()),
    ...worker('shadow', demoBodyShadow()),
    ...worker('head_short', demoHead('short')),
    ...worker('head_bearded', demoHead('bearded')),
    [demoFile('house', 'finished'), [house()]],
    [demoFile('house', 'finished', 'shadow'), [blot(56, 14)]],
    [demoFile('house', 'stage_1'), [scaffold()]],
    [demoFile('house', 'stage_1', 'shadow'), [blot(48, 8)]],
    [demoFile('house', 'smoke'), [...[0, 1, 2].map(puff), EMPTY]],
    [demoFile('trees', 'sway'), [tree(0), tree(1)]],
    [demoFile('trees', 'stump'), [stump()]],
    [demoFile('cart', 'drive'), [cart(0), cart(1), cart(2), cart(3)]],
    [demoFile('smoke', 'rise'), [0, 1, 2].map(puff)],
    [demoFile('buttons', 'plates'), [plate(24, 12), plate(40, 12)]],
  ];
  return new Map([
    ...sprites.map(([path, pictures]) => [path, bmdBytes(pictures)] as const),
    ...Object.entries(RULES).map(([path, rules]) => [path, text.encode(rules)] as const),
    ...demoColourFiles(),
  ]);
}

const HOUSE_WIDTH = 56;
const HOUSE_HEIGHT = 48;
const LATEST = 255;

/** The finished house; its second byte raises it from the ground up. */
function house(): Picture {
  const p = new FramePainter(HOUSE_WIDTH, HOUSE_HEIGHT);
  const timeAt = (y: number): number => Math.round((LATEST * (HOUSE_HEIGHT - 1 - y)) / HOUSE_HEIGHT);
  for (let y = 24; y < HOUSE_HEIGHT; y++) p.box(4, y, HOUSE_WIDTH - 5, y, 15, timeAt(y));
  for (let y = 4; y < 24; y++) {
    const half = 4 + Math.round((y - 4) * 1.2);
    p.box(HOUSE_WIDTH / 2 - half, y, HOUSE_WIDTH / 2 + half - 1, y, 6, timeAt(y));
  }
  for (let y = 32; y < HOUSE_HEIGHT; y++) p.box(24, y, 31, y, DEMO_BAND.belt, timeAt(y));
  return p.picture(-HOUSE_WIDTH / 2, -HOUSE_HEIGHT);
}

/** The first building stage: posts that appear one after another. */
function scaffold(): Picture {
  const p = new FramePainter(HOUSE_WIDTH, 28);
  for (let post = 0; post < 4; post++) p.box(5 + post * 14, 2, 7 + post * 14, 27, DEMO_BAND.belt, post * 60);
  p.box(5, 0, 49, 1, DEMO_BAND.belt, 240);
  return p.picture(-HOUSE_WIDTH / 2, -28);
}

/** A tree in two sways; the ground under it is stored with alpha 0, as some shipped trees keep pixels. */
function tree(sway: number): Picture {
  const p = new FramePainter(40, 52);
  p.box(18, 30, 21, 47, DEMO_BAND.belt);
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 40; x++) {
      const dx = x - 20 - (y < 16 ? sway : 0);
      const dy = y - 16;
      if (dx * dx + dy * dy < 225) p.set(x, y, 8, 13 - Math.round((dx + dy + 30) / 6));
    }
  }
  p.outline();
  p.box(10, 48, 29, 51, DEMO_BAND.trousers, 0);
  return p.picture(-20, -48);
}

function stump(): Picture {
  const p = new FramePainter(12, 10);
  p.box(2, 2, 9, 8, DEMO_BAND.belt);
  p.outline();
  return p.picture(-6, -9);
}

function puff(age: number): Picture {
  const radius = 4 + age * 2;
  const size = radius * 2 + 1;
  const p = new FramePainter(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const far = Math.hypot(x - radius, y - radius) / radius;
      if (far <= 1) p.set(x, y, 14, 12 - far * 6, Math.max(1, Math.round(200 * (1 - far) + 40 - age * 15)));
    }
  }
  return p.picture(-radius, -50 - radius - age * 8);
}

function cart(step: number): Picture {
  const cells: Cell[] = Array.from({ length: 32 * 16 }, (_, at) => {
    const x = at % 32;
    const y = Math.floor(at / 32);
    if (y < 9) return [DEMO_BAND.belt * 16 + 12 - y, 0];
    const wheel = Math.hypot(x - (x < 16 ? 7 : 24), y - 11);
    if (wheel > 4.5) return null;
    return [wheel > 3 || (x + step) % 4 === 0 ? 4 : 10 * 16 + 8, 0];
  });
  return picture(BOB_TYPE_8BIT, -16, -16, 32, cells);
}

function blot(width: number, height: number): Picture {
  const cells: Cell[] = Array.from({ length: width * height }, (_, at) => {
    const x = (at % width) / width - 0.5;
    const y = Math.floor(at / width) / height - 0.5;
    return x * x + y * y < 0.25 ? [255, 0] : null;
  });
  return picture(BOB_TYPE_1BIT, 6 - width / 2, -height / 2, width, cells);
}

function plate(width: number, height: number): Picture {
  const cells: Cell[] = Array.from({ length: width * height }, (_, at) => [
    11 * 16 + 14 - Math.floor(at / width),
    0,
  ]);
  return picture(BOB_TYPE_8BIT, 0, 0, width, cells);
}
