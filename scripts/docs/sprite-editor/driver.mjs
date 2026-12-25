// Drives one `?sprite` page on the made-up demo pack for a screenshot: input in the sprite's own pixels
// (from its anchor) and the panel's `data-part` / `data-row` hooks, and clipped captures.
import { loadDemoPack, seedPack } from './seed-pack.mjs';

/** The window every capture is taken at; crops and the canvas's fitted zoom depend on it. */
export const VIEWPORT = { width: 1440, height: 900 };
const LOAD_TIMEOUT_MS = 30000;
/** A wheel notch as Chrome reports one. */
const NOTCH_PX = 120;
/** The wheel steps time out after this, so separate notches each count. */
const NOTCH_GAP_MS = 60;
const SWATCH_PX = 13;

let demoPack;

export class SpriteEditorPage {
  constructor(page) {
    this.page = page;
  }

  /** A fresh context with the demo pack as its remembered folder, on the sprite `params` name. */
  static async open(browser, baseUrl, params = '') {
    const editor = await SpriteEditorPage.openCard(browser, baseUrl);
    const { page } = editor;
    demoPack ??= await loadDemoPack();
    const pack = demoPack;
    await seedPack(page, pack.keys(), (path) => pack.get(path));
    const url = new URL(baseUrl);
    url.search = `?sprite${params === '' ? '' : `&${params}`}`;
    await page.goto(url.href);
    await page.waitForFunction(
      () => window.__spriteEditor && document.querySelector('[data-part="library-name"]')?.textContent,
      null,
      { timeout: LOAD_TIMEOUT_MS },
    );
    await editor.settle();
    return editor;
  }

  /** A fresh context on the opening card, no folder picked. */
  static async openCard(browser, baseUrl) {
    const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    const url = new URL(baseUrl);
    url.search = '?sprite';
    await page.goto(url.href);
    await page.locator('[data-part="opening"] button').first().waitFor({ timeout: LOAD_TIMEOUT_MS });
    const editor = new SpriteEditorPage(page);
    editor.errors = errors;
    return editor;
  }

  close() {
    return this.page.context().close();
  }

  /** Two animation frames, so the canvas shows the last input. */
  settle() {
    return this.page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
    );
  }

  probe() {
    return this.page.evaluate(() => window.__spriteEditor.probe());
  }

  /** The screen centre of native pixel `(x, y)`. */
  async screenOf(x, y) {
    const { zoom, x: cx, y: cy } = (await this.probe()).camera;
    return { x: cx + (x + 0.5) * zoom, y: cy + (y + 0.5) * zoom };
  }

  /** The screen rectangle of the shown frame, `margin` native px around it. */
  async frameRect(margin = 2) {
    const { camera, frame: bounds } = await this.probe();
    if (bounds === null) throw new Error('sprite editor shots: no frame is shown');
    return {
      x: camera.x + (bounds.x - margin) * camera.zoom,
      y: camera.y + (bounds.y - margin) * camera.zoom,
      width: (bounds.width + 2 * margin) * camera.zoom,
      height: (bounds.height + 2 * margin) * camera.zoom,
    };
  }

  /** The screen rectangle of native `rect` (x, y, width, height in pixels). */
  async nativeRect({ x, y, width, height }) {
    const { camera } = await this.probe();
    return {
      x: camera.x + x * camera.zoom,
      y: camera.y + y * camera.zoom,
      width: width * camera.zoom,
      height: height * camera.zoom,
    };
  }

  partLocator(part) {
    return this.page.locator(`[data-part="${part}"]`);
  }

  rowLocator(label) {
    return this.page.locator(`[data-row="${label}"]`);
  }

  async boxOf(locator) {
    await locator.scrollIntoViewIfNeeded();
    const box = await locator.boundingBox();
    if (box === null) throw new Error('sprite editor shots: a panel element is not shown');
    return box;
  }

  part(part) {
    return this.boxOf(this.partLocator(part));
  }

  row(label) {
    return this.boxOf(this.rowLocator(label));
  }

  async press(key) {
    await this.page.keyboard.press(key);
    await this.settle();
  }

  /** Hold `key` while `during` runs. */
  async hold(key, during) {
    await this.page.keyboard.down(key);
    await this.settle();
    try {
      return await during();
    } finally {
      await this.page.keyboard.up(key);
      await this.settle();
    }
  }

  async hover(x, y) {
    const at = await this.screenOf(x, y);
    await this.page.mouse.move(at.x, at.y);
    await this.settle();
  }

  async click(x, y, modifiers = []) {
    const at = await this.screenOf(x, y);
    for (const m of modifiers) await this.page.keyboard.down(m);
    await this.page.mouse.click(at.x, at.y);
    for (const m of [...modifiers].reverse()) await this.page.keyboard.up(m);
    await this.settle();
  }

  /** One left-button stroke through native `points`. */
  async stroke(points) {
    const [first, ...rest] = points;
    const start = await this.screenOf(first.x, first.y);
    await this.page.mouse.move(start.x, start.y);
    await this.page.mouse.down();
    for (const p of rest) {
      const at = await this.screenOf(p.x, p.y);
      await this.page.mouse.move(at.x, at.y, { steps: 4 });
    }
    await this.page.mouse.up();
    await this.settle();
  }

  /** `notches` wheel notches over native `(x, y)`, negative up; `modifier` held through them. */
  async wheel(x, y, notches, modifier = null) {
    const at = await this.screenOf(x, y);
    await this.page.mouse.move(at.x, at.y);
    if (modifier !== null) await this.page.keyboard.down(modifier);
    for (let i = 0; i < Math.abs(notches); i++) {
      await this.page.mouse.wheel(0, Math.sign(notches) * NOTCH_PX);
      await this.page.waitForTimeout(NOTCH_GAP_MS);
    }
    await this.settle();
  }

  async select(label, value) {
    await this.rowLocator(label).locator('select').selectOption(value);
    await this.settle();
  }

  /** Choose the brush by clicking its swatch. */
  async brush(band, shade) {
    await this.partLocator('swatches').click({
      position: { x: band * SWATCH_PX + SWATCH_PX / 2, y: shade * SWATCH_PX + SWATCH_PX / 2 },
    });
    await this.settle();
  }

  /** Show a building at `percent` of its construction. */
  async progress(percent) {
    await this.page.getByLabel('build progress').fill(percent);
    await this.settle();
  }

  message(text) {
    return this.page.locator('[data-part="message"]', { hasText: text }).waitFor();
  }

  async status(text) {
    await this.page.waitForFunction(
      (wanted) => document.querySelector('[data-part="status"]')?.textContent?.includes(wanted),
      text,
    );
  }

  /** A PNG of the page inside `rect`, rounded out to whole pixels. */
  capture(rect) {
    const x = Math.max(0, Math.floor(rect.x));
    const y = Math.max(0, Math.floor(rect.y));
    const clip = {
      x,
      y,
      width: Math.min(VIEWPORT.width - x, Math.ceil(rect.x + rect.width) - x),
      height: Math.min(VIEWPORT.height - y, Math.ceil(rect.y + rect.height) - y),
    };
    return this.page.screenshot({ clip, animations: 'disabled', caret: 'hide' });
  }
}
