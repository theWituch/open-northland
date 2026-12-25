import { BOB_TYPE_1BIT, BOB_TYPE_8BIT } from '@open-northland/formats/bmd/index';
import { buildStringCif } from '../../../../../../formats/test/fixtures/cif.js';
import type { Picture } from '../../../../../src/entries/sprite/document/picture.js';
import { bmdBytes, type Cell, EMPTY, picture } from '../library.js';
import { DEMO_BAND, DEMO_BASES, demoColourFiles } from './colours.js';
import { DEMO_SEQUENCES, demoBody, demoBodyShadow, demoHead } from './figure.js';
import { FramePainter } from './frame-painter.js';

const BOBS = 'Data/engine2d/bin/bobs';
const [WARM, COOL] = DEMO_BASES;
const DEMO_TRIBE = 1;

/** The slot of the demo house library no frame fills. */
export const DEMO_EMPTY_SLOT = 5;
/** The path of each demo library. */
export const DEMO_LIBRARY = {
  body: `${BOBS}/cr_hum_body_demo.bmd`,
  bodyShadow: `${BOBS}/cr_hum_body_demo_s.bmd`,
  shortHead: `${BOBS}/cr_hum_head_short.bmd`,
  beardedHead: `${BOBS}/cr_hum_head_bearded.bmd`,
  houses: `${BOBS}/ls_houses_demo.bmd`,
  houseShadows: `${BOBS}/ls_houses_demo_s.bmd`,
  trees: `${BOBS}/ls_trees_demo.bmd`,
  cart: `${BOBS}/cr_veh_demo.bmd`,
  smoke: `${BOBS}/ls_smoke_demo.bmd`,
  buttons: 'Data/gui/bobs/demo_buttons.bmd',
} as const;

const RULES: Readonly<Record<string, string>> = {
  'rules/types/humanstype/jobgraphics.ini': [
    look(6, WARM, ['demo_blond', 'demo_dark', 'demo_red']),
    look(5, COOL, ['demo_blond']),
    look(31, WARM, []),
  ].join('\n'),
  'rules/types/vehiclestype/jobgraphics.ini': `[jobgraphics]
logictribe ${DEMO_TRIBE}
logicvehicle 1
gfxbobmanagerbody "${DEMO_LIBRARY.cart}"
gfxpalettebody "${WARM}"`,
  'rules/buildings/houses.ini': `[GfxHouse]
EditName "demo house"
LogicType 0 2
LogicTribeType ${DEMO_TRIBE}
GfxBobLibs "${DEMO_LIBRARY.houses}" "${DEMO_LIBRARY.houseShadows}"
GfxPalette "${WARM}" "${COOL}"
GfxBobId 0 0
GfxBobConstructionLayer 0 0 1 1 0 60
GfxBobConstructionLayer 0 0 0 0 40 100
GfxOverlay 0 4 1 0 0 1 2 3 4`,
  'rules/map-animations/animations.ini': `[bobseq]
imagelib "cr_hum_body_demo.bmd"
shadowlib "cr_hum_body_demo_s.bmd"
${DEMO_SEQUENCES.map(([name, start, length]) => `seq "${name}" ${start} ${length}`).join('\n')}
[gfxwalkatomic]
logictribe ${DEMO_TRIBE}
logicjob 50
logicgoodtype 0
gfxwalkframelist 0 0 1
gfxwalkframelist 1 2 3`,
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

const ENCRYPTED_RULES: Readonly<Record<string, readonly string[]>> = {
  'Data/engine2d/inis/landscapes/landscapes.cif': [
    'GfxLandscape',
    'EditName "demo tree"',
    `GfxBobLibs "${DEMO_LIBRARY.trees}"`,
    `GfxPalette "${WARM}"`,
    'GfxFrames 0 0 1',
    'GfxFrames 1 2',
  ],
  'Data/engine2d/inis/particel/particel.cif': [
    'particel',
    'name "demo smoke"',
    `bobmanager "${DEMO_LIBRARY.smoke}"`,
    `palette "${COOL}"`,
    'gfxframes 0 0 1 2',
  ],
  'Data/engine2d/inis/vehicles/jobgraphics.cif': [],
  'Data/engine2d/inis/humans/jobgraphics.cif': [],
  'Data/engine2d/inis/houses/houses.cif': [],
};

function look(job: number, palette: string, random: readonly string[]): string {
  return `[jobbasegraphics]
logictribe ${DEMO_TRIBE}
logicjob ${job}
gfxbobmanagerbody 0 "${DEMO_LIBRARY.body}" "${DEMO_LIBRARY.bodyShadow}"
gfxbobmanagerhead 0 "${DEMO_LIBRARY.shortHead}"
gfxbobmanagerhead 1 "${DEMO_LIBRARY.beardedHead}"
gfxpalettebasebody "${palette}"
gfxpalettebasehead "${palette}"
${random.map((name) => `gfxpaletterandom "${name}"`).join('\n')}`;
}

/**
 * A small data pack this project made up, every file by its path below `base/`: a walking figure with two
 * heads, a house with build stages, a tree, a cart, smoke and a library no rule names.
 */
export function demoPack(): Map<string, Uint8Array> {
  const text = new TextEncoder();
  const libraries: readonly (readonly [string, readonly Picture[]])[] = [
    [DEMO_LIBRARY.body, demoBody()],
    [DEMO_LIBRARY.bodyShadow, demoBodyShadow()],
    [DEMO_LIBRARY.shortHead, demoHead('short')],
    [DEMO_LIBRARY.beardedHead, demoHead('bearded')],
    [DEMO_LIBRARY.houses, [house(), scaffold(), ...[0, 1, 2].map(puff), EMPTY]],
    [DEMO_LIBRARY.houseShadows, [blot(56, 14), blot(48, 8)]],
    [DEMO_LIBRARY.trees, [tree(0), tree(1), stump()]],
    [DEMO_LIBRARY.cart, [cart(0), cart(1), cart(2), cart(3)]],
    [DEMO_LIBRARY.smoke, [0, 1, 2].map(puff)],
    [DEMO_LIBRARY.buttons, [plate(24, 12), plate(40, 12)]],
  ];
  return new Map([
    ...libraries.map(([path, pictures]) => [path, bmdBytes(pictures)] as const),
    ...Object.entries(RULES).map(([path, rules]) => [path, text.encode(rules)] as const),
    ...Object.entries(ENCRYPTED_RULES).map(
      ([path, [section, ...props]]) =>
        [
          path,
          buildStringCif(
            section === undefined
              ? []
              : [{ level: 1, text: section }, ...props.map((prop) => ({ level: 2, text: prop }))],
          ),
        ] as const,
    ),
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
