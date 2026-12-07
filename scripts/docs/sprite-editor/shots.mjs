// The sprite editor guides' screenshots, in guide order. Each `run(open, c)` opens demo-figure pages
// with `open(params)` (a `SpriteEditorPage`), drives them and returns one PNG; `c` is compose.mjs,
// passed in so `check-repository-assets.mjs` can read the names without loading sharp.
import { relative } from './driver.mjs';

/** The demo figure from the front (`CR_Hum_Body` block 6), where the native texels below lie. */
const FRONT = 'dir=6';
/** Native texels of the front walk frame 0, from the feet anchor. */
const TORSO_ROW = [
  { x: -4, y: -25 },
  { x: 3, y: -25 },
];
const TORSO_CROP = { x: -9, y: -34, width: 18, height: 22 };
const TROUSERS = { x: -3, y: -10 };
const EYE = { x: -2, y: -40 };
const EMPTY = { x: 10, y: -10 };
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

/** One captioned frame capture per state `states` steps through. */
async function frames(ed, c, states) {
  const items = [];
  for (const { caption, enter } of states) {
    await enter();
    items.push({ png: await figure(ed, c), caption });
  }
  return c.row(items);
}

/** A panel part, its `rows` framed. */
async function panelPart(open, c, part, rows = []) {
  const ed = await open(FRONT);
  const box = await ed.part(part);
  const png = await ed.capture(box);
  const marks = [];
  for (const label of rows) marks.push(relative(await ed.row(label), box));
  return marks.length === 0 ? png : c.highlight(png, marks);
}

export const SHOTS = [
  {
    name: 'layout',
    async run(open, c) {
      const ed = await open(FRONT);
      await ed.hover(EYE.x, EYE.y);
      const marks = [
        { ...(await ed.frameRect(4)), label: 1 },
        { ...(await ed.part('frame')), label: 2 },
        { ...(await ed.part('palette')), label: 3 },
        { ...(await ed.part('tools')), label: 4 },
        { ...(await ed.part('readout')), label: 5 },
      ];
      const page = await ed.capture({ x: 0, y: 0, width: 1440, height: 900 });
      return c.scaled(await c.highlight(page, marks), 1200);
    },
  },
  { name: 'section-frame', run: (open, c) => panelPart(open, c, 'frame') },
  { name: 'section-palette', run: (open, c) => panelPart(open, c, 'palette') },
  { name: 'section-tools', run: (open, c) => panelPart(open, c, 'tools') },
  {
    name: 'readout',
    async run(open) {
      const ed = await open(FRONT);
      await ed.hover(EYE.x, EYE.y);
      return ed.capture(await ed.part('readout'));
    },
  },
  { name: 'frame-reload-rows', run: (open, c) => panelPart(open, c, 'frame', ['tribe', 'look', 'head']) },
  { name: 'frame-live-rows', run: (open, c) => panelPart(open, c, 'frame', ['clip', 'facing', 'frame']) },
  {
    name: 'facings',
    async run(open, c) {
      const ed = await open('dir=0');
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
      const ed = await open(`${FRONT}&look=3`);
      return frames(
        ed,
        c,
        [
          ['', '(not a soldier)'],
          ['0', 'tier 0'],
          ['1', 'tier 1'],
        ].map(([value, caption]) => ({ caption, enter: () => ed.select('armor', value) })),
      );
    },
  },
  {
    name: 'player-preview',
    async run(open, c) {
      const ed = await open(FRONT);
      await ed.wheel(EYE.x, EYE.y, 1, 'Control');
      await ed.status('preview');
      const shot = await c.row([
        { png: await figure(ed, c), caption: 'Ctrl held: 1 red' },
        { png: await ed.capture(await ed.part('readout')) },
      ]);
      await ed.releaseModifier('Control');
      return shot;
    },
  },
  {
    name: 'tool-row',
    async run(open, c) {
      const ed = await open(FRONT);
      const box = await ed.part('tools');
      const png = await ed.capture(box);
      return c.highlight(png, [
        relative(await ed.part('tool-row'), box),
        relative(await ed.row('paint into'), box),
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
      const before = await ed.capture(await ed.row('paint into'));
      await ed.click(TROUSERS.x, TROUSERS.y, ['Alt']);
      return c.stack([before, await ed.capture(await ed.row('paint into'))]);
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
    name: 'playing',
    async run(open) {
      const ed = await open(FRONT);
      return ed.hold('Space', async () => {
        await ed.status('playing');
        return ed.capture(await ed.part('status'));
      });
    },
  },
  {
    name: 'loop-speed',
    async run(open) {
      const ed = await open(FRONT);
      await ed.press('Enter');
      await ed.press('Shift+Period');
      await ed.press('Shift+Period');
      await ed.status('at 4x');
      const shot = await ed.capture(await ed.part('status'));
      await ed.press('Enter');
      return shot;
    },
  },
  {
    name: 'onion',
    async run(open, c) {
      // From the side with the legs together, so the neighbours' spread legs show either side.
      const ed = await open('dir=4&frame=0');
      return beforeAfter(ed, c, () => ed.press('o'), null, ['onion off', 'onion on (O)']);
    },
  },
  {
    name: 'frame-preview',
    async run(open, c) {
      const ed = await open(FRONT);
      await ed.wheel(EYE.x, EYE.y, 1, 'Shift');
      await ed.status('preview');
      const shot = await c.row([
        { png: await ed.capture(await ed.part('frame')) },
        { png: await ed.capture(await ed.part('readout')) },
      ]);
      await ed.releaseModifier('Shift');
      return shot;
    },
  },
  {
    name: 'served-compare',
    async run(open, c) {
      const ed = await open(FRONT);
      await ed.brush(RED.band, RED.shade);
      await ed.stroke(TORSO_ROW);
      const rect = await ed.frameRect();
      const edited = await figure(ed, c, rect);
      const served = await ed.hold('Backquote', () => figure(ed, c, rect));
      return c.row([
        { png: edited, caption: 'edited' },
        { png: served, caption: '` held: served' },
      ]);
    },
  },
  {
    name: 'actions',
    async run(open) {
      const ed = await open(FRONT);
      await ed.brush(RED.band, RED.shade);
      await ed.stroke(TORSO_ROW);
      return ed.capture(await ed.part('actions'));
    },
  },
];

/** Where the shots are kept, from the checkout root, one `<name>.webp` each. */
export const SHOTS_DIR = 'docs/guides/sprite-editor/images';
export const SHOT_NAMES = SHOTS.map((shot) => shot.name);
