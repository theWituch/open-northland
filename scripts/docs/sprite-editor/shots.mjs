// The sprite editor guides' screenshots, in guide order. Each `run(open, c, openCard)` opens pages of the
// demo pack with `open(params)` (a `SpriteEditorPage`), drives them and returns one PNG; `c` is
// compose.mjs, passed in so `check-repository-assets.mjs` can read the names without loading sharp.
import { relative, union } from './rects.mjs';

const BOBS = 'Data/engine2d/bin/bobs';
/** The demo worker from the front, where the native pixels below lie. */
const WORKER = `lib=${BOBS}/cr_hum_body_demo.bmd&as=look-1-6`;
const FRONT = `${WORKER}&dir=6`;
const HOUSE = `lib=${BOBS}/ls_houses_demo.bmd`;
const TREE = `lib=${BOBS}/ls_trees_demo.bmd`;
const SMOKE = `lib=${BOBS}/ls_smoke_demo.bmd&bob=2`;
/** Native pixels of the front walk frame 0, from the feet anchor. */
const TORSO_ROW = [
  { x: -4, y: -25 },
  { x: 3, y: -25 },
];
const TORSO_CROP = { x: -9, y: -34, width: 18, height: 22 };
const TROUSERS = { x: -3, y: -10 };
/** The panel's own margin around a section. */
const PANEL_PAD = 10;
const EYE = { x: -2, y: -40 };
const EMPTY = { x: 10, y: -28 };
/** A spare red band of the demo palettes, and a mid shade. */
const RED = { band: 6, shade: 10 };
const BLOCK_FACINGS = ['SW', 'W', 'NW', 'NE', 'E', 'SE', 'S', 'N'];

/** The whole shown frame, at half the editor's zoom. */
async function figure(ed, c, rect = null) {
  return c.half(await ed.capture(rect ?? (await ed.frameRect())));
}

/** Capture the frame (or native `crop` at full zoom), then capture it again after `change`. */
async function beforeAfter(ed, c, change, crop = null, captions = ['before', 'after']) {
  const rect = crop === null ? await ed.frameRect() : await ed.nativeRect(crop);
  const shoot = () => (crop === null ? figure(ed, c, rect) : ed.capture(rect));
  const before = await shoot();
  await change();
  const after = await shoot();
  return c.row([
    { png: before, caption: captions[0] },
    { png: after, caption: captions[1] },
  ]);
}

/** `make` of each value, one after another: they share a page. */
async function inTurn(values, make) {
  const made = [];
  for (const value of values) made.push(await make(value));
  return made;
}

/** One captioned frame capture per state `states` steps through. */
async function frames(ed, c, states) {
  const items = [];
  for (const { caption, enter } of states) {
    await enter();
    items.push({ png: await figure(ed, c), caption });
  }
  return c.row(items);
}

export const SHOTS = [
  {
    name: 'opening',
    async run(_open, _c, openCard) {
      const ed = await openCard();
      return ed.capture(union([await ed.part('opening')], 12));
    },
  },
  {
    name: 'layout',
    async run(open, c) {
      const ed = await open(FRONT);
      await ed.hover(EYE.x, EYE.y);
      const marks = [
        { ...(await ed.part('libraries')), label: 1 },
        { ...(await ed.frameRect(1)), label: 2 },
        { ...(await ed.part('frame-sheet')), label: 3 },
        { ...(await ed.part('frame')), label: 4 },
        { ...(await ed.part('layers')), label: 5 },
        { ...(await ed.part('palette')), label: 6 },
        { ...(await ed.part('tool-row')), label: 7 },
        { ...(await ed.part('readout')), label: 8 },
      ];
      // Measuring scrolls the panel; the picture shows it from its top.
      await ed.partLocator('frame').scrollIntoViewIfNeeded();
      const page = await ed.capture({ x: 0, y: 0, width: 1440, height: 900 });
      return c.scaled(await c.highlight(page, marks), 1200);
    },
  },
  {
    name: 'filter',
    async run(open) {
      const ed = await open(FRONT);
      await ed.press('/');
      await ed.page.keyboard.type('house');
      await ed.settle();
      const box = await ed.part('library-panel');
      return ed.capture({ ...box, height: 200 });
    },
  },
  {
    name: 'section-frame',
    async run(open) {
      const ed = await open(FRONT);
      return ed.capture(union([await ed.part('frame')], PANEL_PAD));
    },
  },
  {
    name: 'facings',
    async run(open, c) {
      const ed = await open(WORKER);
      return frames(
        ed,
        c,
        BLOCK_FACINGS.map((facing, block) => ({
          caption: `${facing} (${block})`,
          enter: () => (block === 0 ? ed.settle() : ed.press('ArrowUp')),
        })),
      );
    },
  },
  {
    name: 'walk-frames',
    async run(open, c) {
      const ed = await open(FRONT);
      return frames(
        ed,
        c,
        [1, 2, 3, 4].map((n) => ({
          caption: `frame ${n} / 4`,
          enter: () => (n === 1 ? ed.settle() : ed.press('ArrowRight')),
        })),
      );
    },
  },
  {
    name: 'frame-grid',
    async run(open) {
      const ed = await open(`lib=${BOBS}/cr_hum_body_demo.bmd&as=id`);
      await ed.press('g');
      await ed.page.waitForTimeout(200);
      const box = await ed.part('frame-sheet');
      return ed.capture({ ...box, height: Math.min(box.height, 240) });
    },
  },
  {
    name: 'zoom',
    async run(open, c) {
      const ed = await open(FRONT);
      const canvas = { x: 0, y: 0, width: 1100, height: 900 };
      const fitted = await c.scaled(await ed.capture(canvas), 440);
      await ed.wheel(EYE.x, EYE.y, -3);
      const zoomed = await c.scaled(await ed.capture(canvas), 440);
      return c.row([
        { png: fitted, caption: 'opened, or F' },
        { png: zoomed, caption: 'three wheel notches up' },
      ]);
    },
  },
  {
    name: 'hover',
    async run(open, c) {
      const ed = await open(FRONT);
      const lines = [];
      for (const at of [EYE, TROUSERS, EMPTY]) {
        await ed.hover(at.x, at.y);
        lines.push(await ed.capture(await ed.part('hover')));
      }
      return c.stack(lines);
    },
  },
  {
    name: 'views',
    async run(open, c) {
      const ed = await open(FRONT);
      const rect = await ed.frameRect();
      const colour = await figure(ed, c, rect);
      const swatchesColour = await ed.capture(await ed.part('swatches'));
      await ed.press('Space');
      await ed.status('index view');
      return c.row([
        { png: colour, caption: 'colour view' },
        { png: await figure(ed, c, rect), caption: 'index view' },
        { png: swatchesColour, caption: 'swatches, colour' },
        { png: await ed.capture(await ed.part('swatches')), caption: 'swatches, index' },
      ]);
    },
  },
  {
    name: 'players',
    async run(open, c) {
      const ed = await open(FRONT);
      return frames(
        ed,
        c,
        [
          ['0', '0 blue'],
          ['1', '1 red'],
          ['4', '4 green'],
          ['7', '7 orange'],
        ].map(([key, caption]) => ({ caption, enter: () => ed.press(key) })),
      );
    },
  },
  {
    name: 'team-highlight',
    async run(open, c) {
      const ed = await open(FRONT);
      return beforeAfter(ed, c, () => ed.page.keyboard.down('KeyC').then(() => ed.settle()), null, [
        'normal',
        'C held',
      ]);
    },
  },
  {
    name: 'random-recipes',
    async run(open, c) {
      const ed = await open(FRONT);
      return frames(
        ed,
        c,
        ['demo_blond', 'demo_dark', 'demo_red', '(none)'].map((caption, i) => ({
          caption,
          enter: () => (i === 0 ? ed.settle() : ed.press('Shift+BracketRight')),
        })),
      );
    },
  },
  {
    name: 'bases',
    async run(open, c) {
      const ed = await open(FRONT);
      return beforeAfter(
        ed,
        c,
        async () => {
          await ed.select('body base', 'demo_cool');
          await ed.select('head base', 'demo_cool');
        },
        null,
        ['demo_warm', 'demo_cool'],
      );
    },
  },
  {
    name: 'armor',
    async run(open, c) {
      const ed = await open(`lib=${BOBS}/cr_hum_body_demo.bmd&as=look-1-31&dir=6`);
      return frames(
        ed,
        c,
        [
          ['', '(not a soldier)'],
          ['2', 'tier 2'],
          ['4', 'tier 4'],
        ].map(([value, caption]) => ({ caption, enter: () => ed.select('armor', value) })),
      );
    },
  },
  {
    name: 'tool-row',
    async run(open, c) {
      const ed = await open(FRONT);
      const box = union([await ed.part('tools')], PANEL_PAD);
      const png = await ed.capture(box);
      return c.highlight(png, [
        relative(await ed.part('tool-row'), box),
        relative(await ed.row('brush size'), box),
        relative(await ed.row('paint'), box),
      ]);
    },
  },
  {
    name: 'tool-pencil',
    async run(open, c) {
      const ed = await open(FRONT);
      await ed.brush(RED.band, RED.shade);
      return beforeAfter(ed, c, () => ed.stroke(TORSO_ROW), TORSO_CROP);
    },
  },
  {
    name: 'tool-eraser',
    async run(open, c) {
      const ed = await open(FRONT);
      await ed.press('e');
      return beforeAfter(ed, c, () => ed.stroke(TORSO_ROW), TORSO_CROP);
    },
  },
  {
    name: 'tool-recolour',
    async run(open, c) {
      const ed = await open(FRONT);
      await ed.brush(RED.band, RED.shade);
      await ed.press('r');
      return beforeAfter(ed, c, () => ed.stroke(TORSO_ROW), TORSO_CROP);
    },
  },
  {
    name: 'tool-lighten-darken',
    async run(open, c) {
      const ed = await open(FRONT);
      const rect = await ed.nativeRect(TORSO_CROP);
      const before = await ed.capture(rect);
      const upper = TORSO_ROW.map((p) => ({ ...p, y: p.y - 3 }));
      const lower = TORSO_ROW.map((p) => ({ ...p, y: p.y + 3 }));
      await ed.press('l');
      for (let pass = 0; pass < 4; pass++) await ed.stroke(upper);
      await ed.press('d');
      for (let pass = 0; pass < 4; pass++) await ed.stroke(lower);
      return c.row([
        { png: before, caption: 'before' },
        { png: await ed.capture(rect), caption: 'L above, D below' },
      ]);
    },
  },
  {
    name: 'pick',
    async run(open, c) {
      const ed = await open(FRONT);
      const before = await ed.capture(await ed.part('brush'));
      await ed.click(TROUSERS.x, TROUSERS.y, ['Alt']);
      return c.stack([before, await ed.capture(await ed.part('brush'))]);
    },
  },
  {
    name: 'grow',
    async run(open, c) {
      const ed = await open(FRONT);
      const around = await ed.frameRect(8);
      const before = await figure(ed, c, around);
      await ed.brush(RED.band, RED.shade);
      await ed.stroke([
        { x: 8, y: -20 },
        { x: 16, y: -20 },
      ]);
      return c.row([
        { png: before, caption: 'before' },
        { png: await figure(ed, c, around), caption: 'painted past the edge' },
      ]);
    },
  },
  {
    name: 'move',
    async run(open, c) {
      const ed = await open(FRONT);
      const around = await ed.frameRect(8);
      const before = await figure(ed, c, around);
      await ed.press('m');
      await ed.stroke([
        { x: 0, y: -20 },
        { x: 5, y: -20 },
      ]);
      return c.row([
        { png: before, caption: 'before' },
        { png: await figure(ed, c, around), caption: 'body moved 5 pixels' },
      ]);
    },
  },
  {
    name: 'recolour-band-frame',
    async run(open, c) {
      const ed = await open(FRONT);
      await ed.brush(RED.band, RED.shade);
      await ed.press('r');
      return beforeAfter(ed, c, () => ed.click(TROUSERS.x, TROUSERS.y, ['Shift']), null, [
        'before',
        'Shift+click',
      ]);
    },
  },
  {
    name: 'recolour-band-clip',
    async run(open, c) {
      const ed = await open(FRONT);
      await ed.brush(RED.band, RED.shade);
      await ed.press('r');
      await ed.click(TROUSERS.x, TROUSERS.y, ['Control', 'Shift']);
      return frames(
        ed,
        c,
        [1, 2, 3, 4].map((n) => ({
          caption: `frame ${n}`,
          enter: () => (n === 1 ? ed.settle() : ed.press('ArrowRight')),
        })),
      );
    },
  },
  {
    name: 'onion',
    async run(open, c) {
      // From the side with the legs together, so the neighbours' spread legs show either side.
      const ed = await open(`${WORKER}&dir=4`);
      return beforeAfter(ed, c, () => ed.press('o'), null, ['onion off', 'onion on (O)']);
    },
  },
  {
    name: 'saved-compare',
    async run(open, c) {
      const ed = await open(FRONT);
      await ed.brush(RED.band, RED.shade);
      await ed.stroke(TORSO_ROW);
      const rect = await ed.frameRect();
      const edited = await figure(ed, c, rect);
      const saved = await ed.hold('Backquote', () => figure(ed, c, rect));
      return c.row([
        { png: edited, caption: 'edited' },
        { png: saved, caption: '` held: last saved' },
      ]);
    },
  },
  {
    name: 'alpha',
    async run(open, c) {
      const ed = await open(SMOKE);
      return beforeAfter(ed, c, () => ed.press('v'), null, ['colour', 'alpha (V)']);
    },
  },
  {
    name: 'hidden-pixels',
    async run(open, c) {
      const ed = await open(TREE);
      return beforeAfter(ed, c, () => ed.press('h'), null, ['as in the game', 'hidden shown (H)']);
    },
  },
  {
    name: 'house-layers',
    async run(open) {
      const ed = await open(HOUSE);
      return ed.capture(union([await ed.part('layers')], PANEL_PAD));
    },
  },
  {
    name: 'build-progress',
    async run(open, c) {
      const ed = await open(HOUSE);
      const rect = await ed.frameRect(6);
      return c.row(
        await inTurn(['15', '50', '75', '100'], async (percent) => {
          await ed.progress(percent);
          return { png: await figure(ed, c, rect), caption: `${percent}%` };
        }),
      );
    },
  },
  {
    name: 'build-time',
    async run(open, c) {
      const ed = await open(HOUSE);
      await ed.page.locator('[data-layer="stage-0"]').click();
      await ed.settle();
      return beforeAfter(ed, c, () => ed.press('v'), null, ['colour', 'build time (V)']);
    },
  },
  {
    name: 'saved-message',
    async run(open, c) {
      const ed = await open(FRONT);
      await ed.brush(RED.band, RED.shade);
      await ed.stroke(TORSO_ROW);
      const rect = await ed.boxOf(ed.page.getByRole('button', { name: /^save/ }));
      const before = await ed.capture(rect);
      await ed.press('Control+s');
      await ed.message('Saved');
      return c.stack([before, await ed.capture(await ed.part('message'))]);
    },
  },
];

/** Where the shots are kept, from the checkout root, one `<name>.webp` each. */
export const SHOTS_DIR = 'docs/guides/sprite-editor/images';
export const SHOT_NAMES = SHOTS.map((shot) => shot.name);
