#!/usr/bin/env node
// Captures the sprite editor guides' screenshots from a running preview of this checkout, on the
// project's own made-up data pack: `npm run docs:sprite-shots -- --url http://127.0.0.1:5175`.
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { openBenchBrowser, verifyDevServerIdentity } from '../../browser/session.mjs';
import { repoRoot } from '../../content/dir.mjs';
import * as compose from './compose.mjs';
import { SpriteEditorPage } from './driver.mjs';
import { SHOTS, SHOTS_DIR } from './shots.mjs';

const USAGE = `Usage: npm run docs:sprite-shots -- --url <preview url> [options]

  --url <url>        A dev server of this checkout (see docs/DEVELOPMENT.md#worktree-previews)
  --channel <name>   Browser channel, e.g. chrome for an installed Chrome; default Playwright's Chromium
  --only <a,b>       Capture only these shots
  --out <dir>        Write elsewhere than ${SHOTS_DIR}
  --headed           Show the browser`;

const { values } = parseArgs({
  options: {
    url: { type: 'string' },
    channel: { type: 'string' },
    only: { type: 'string' },
    out: { type: 'string' },
    headed: { type: 'boolean', default: false },
    help: { type: 'boolean', default: false },
  },
});

if (values.help || values.url === undefined) {
  console.log(USAGE);
  process.exit(values.help ? 0 : 2);
}

const only = values.only === undefined ? null : new Set(values.only.split(','));
const unknown = only === null ? [] : [...only].filter((name) => !SHOTS.some((s) => s.name === name));
if (unknown.length > 0) throw new Error(`Unknown shots: ${unknown.join(', ')}`);

// The demo pack needs no generated content, so only the preview's identity is checked.
await verifyDevServerIdentity(new URL(values.url));
const out = resolve(repoRoot, values.out ?? SHOTS_DIR);
await mkdir(out, { recursive: true });
const browser = await openBenchBrowser({
  args: ['--mute-audio'],
  headless: !values.headed,
  channel: values.channel,
});
const failures = [];
try {
  for (const shot of SHOTS) {
    if (only !== null && !only.has(shot.name)) continue;
    const pages = [];
    const keep = (page) => {
      pages.push(page);
      return page;
    };
    const open = async (params) => keep(await SpriteEditorPage.open(browser, values.url, params));
    const openCard = async () => keep(await SpriteEditorPage.openCard(browser, values.url));
    try {
      const png = await shot.run(open, compose, openCard);
      const errors = pages.flatMap((p) => p.errors);
      if (errors.length > 0) throw new Error(`page errors: ${errors.join(' | ')}`);
      await writeFile(resolve(out, `${shot.name}.webp`), await compose.webp(png));
      console.log(`${shot.name}.webp`);
    } catch (error) {
      failures.push(shot.name);
      console.error(`${shot.name}: ${error instanceof Error ? error.message : error}`);
    } finally {
      for (const page of pages) await page.close();
    }
  }
} finally {
  await browser.close();
}
if (failures.length > 0) {
  console.error(`Failed: ${failures.join(', ')}`);
  process.exit(1);
}
