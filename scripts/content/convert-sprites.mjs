#!/usr/bin/env node
// Converts the named sprite libraries of an unpacked data pack into an existing content directory, so an
// edited library shows in the game on the next page load. A full `npm run build:content` takes the
// pinned pack only and converts every lane. The pack's rules must be the ones the content was built
// from; its libraries may differ from its manifest, since that is what an edited one does. The content's
// build stamp names the replaced libraries, and no worktree clones such content.
//
// Usage: node scripts/content/convert-sprites.mjs <library>... [--content <dir>] [--data-root <unpacked pack>]
//   <library>    a file name such as ls_trees, or more of its path where two folders hold that name.
//   --content    the content directory to write (default: ON_CONTENT_DIR or content/), this checkout's own.
//   --data-root  the unpacked data pack (default: ON_DATA_ROOT, else .cache/data/unpacked of this
//                checkout, else of the primary checkout).
// Needs the workspace built (npx tsc --build).
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { parseDataManifest } from '../data-pack.mjs';
import { BUILD_STAMP_NAME } from './build-content.mjs';
import { repoRoot } from './dir.mjs';
import { ownContentDir, unpackedDataRoot } from './own-content.mjs';

const { values, positionals: names } = parseArgs({
  allowPositionals: true,
  options: { content: { type: 'string' }, 'data-root': { type: 'string' } },
});
if (names.length === 0) {
  console.error(
    'usage: node scripts/content/convert-sprites.mjs <library>... [--content <dir>] [--data-root <unpacked pack>]',
  );
  process.exit(2);
}

let pipeline;
try {
  pipeline = {
    ...(await import('../../tools/asset-pipeline/dist/convert-libraries.js')),
    ...(await import('../../tools/asset-pipeline/dist/corrections.js')),
    ...(await import('../../tools/asset-pipeline/dist/string-corrections.js')),
    ...(await import('../../tools/asset-pipeline/dist/report.js')),
    ...(await import('../../tools/asset-pipeline/dist/stages/ir/index.js')),
    ...(await import('../../packages/translations/dist/index.js')),
  };
} catch (err) {
  console.error(`convert-sprites needs the workspace built (npx tsc --build): ${String(err)}`);
  process.exit(1);
}

const content = await ownContentDir(values.content, ['ir.json', 'bobs/atlases.json', BUILD_STAMP_NAME]);
const pack = unpackedDataRoot(values['data-root']);
parseDataManifest(JSON.parse(await readFile(join(pack, 'manifest.json'), 'utf8')));
const data = join(pack, 'base');
const roots = {
  data,
  corrections: await pipeline.loadSourceCorrections(pipeline.CORRECTIONS_DIR, data),
  stringCorrections: await pipeline.loadStringCorrections(pipeline.STRING_CORRECTIONS_FILE),
  mapStringCorrections: await pipeline.loadMapStringCorrections(pipeline.MAP_STRING_CORRECTIONS_FILE),
  overlays: await pipeline.loadTranslationOverlays(),
};

await mkdir(join(repoRoot, '.cache'), { recursive: true });
const staging = await mkdtemp(join(repoRoot, '.cache', 'sprites-'));
try {
  console.log(`[convert-sprites] ${names.join(', ')} from ${data} into ${content}`);
  const { result, report } = await pipeline.collectReport(async () => {
    const ir = await pipeline.writeIr(roots, staging);
    const [mine, built] = await Promise.all([staging, content].map((dir) => readFile(join(dir, 'ir.json'))));
    if (!mine.equals(built)) {
      throw new Error(
        `the rules of ${pack} are not the ones ${content} was built from; run npm run build:content`,
      );
    }
    return pipeline.convertLibraries(roots, names, ir, staging);
  });
  if (!pipeline.isComplete(report))
    throw new Error('some atlases could not be made; the content is unchanged');

  await pipeline.assertStemsFit(content, result);
  // Marked first: a run that stops midway must not leave content that passes for the pinned pack's.
  const stampFile = join(content, BUILD_STAMP_NAME);
  const stamp = JSON.parse(await readFile(stampFile, 'utf8'));
  const localSprites = [...new Set([...(stamp.localSprites ?? []), ...names])].sort();
  await writeFile(stampFile, `${JSON.stringify({ ...stamp, localSprites }, null, 2)}\n`);
  const { changed, unchanged } = await pipeline.replaceStems(content, staging, result);
  console.log(`[convert-sprites] replaced ${changed.length} atlas(es): ${changed.join(', ') || 'none'}`);
  if (unchanged.length > 0) console.log(`[convert-sprites] ${unchanged.length} atlas(es) were the same`);
  console.log(
    '[convert-sprites] reload the page of a running dev server to see them; npm run build:content restores the pinned pack',
  );
} catch (err) {
  console.error(`[convert-sprites] ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
} finally {
  await rm(staging, { recursive: true, force: true });
}
