// Puts a data pack into a page's private file system and remembers it as the sprite editor's folder: no
// script can drop a folder with the right to write, and the editor opens a remembered folder by itself.
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { repoRoot } from '../../content/dir.mjs';

const DEMO_PACK_MODULE = 'packages/app/test/entries/sprite/support/demo-pack/index.ts';
const FILES_ROUTE = '/__sprite-pack/';

/** The project's own made-up pack: bytes by path below `base/`. */
export async function loadDemoPack() {
  const { outputFiles } = await build({
    entryPoints: [resolve(repoRoot, DEMO_PACK_MODULE)],
    bundle: true,
    write: false,
    platform: 'node',
    format: 'esm',
    // The packages' sources, so no build has to run first.
    conditions: ['source'],
    logLevel: 'error',
  });
  const [bundle] = outputFiles;
  const { demoPack } = await import(
    `data:text/javascript;base64,${Buffer.from(bundle.text).toString('base64')}`
  );
  return demoPack();
}

/**
 * Write a pack of `paths` into the page's private file system, `read` giving a file's bytes, and make it
 * the remembered folder. Its `.ini` files go beside the folder, where a drop puts them: Chrome hides them in
 * a real one. The page must already be on the editor's origin.
 */
export async function seedPack(page, paths, read) {
  await page.route(`**${FILES_ROUTE}*`, async (route) => {
    const path = decodeURIComponent(new URL(route.request().url()).pathname.slice(FILES_ROUTE.length));
    await route.fulfill({ body: Buffer.from(await read(path)), contentType: 'application/octet-stream' });
  });
  await page.evaluate(
    async ({ files, route }) => {
      const root = await navigator.storage.getDirectory();
      await root.removeEntry('data', { recursive: true }).catch(() => undefined);
      const pack = await root.getDirectoryHandle('data', { create: true });
      const iniFiles = new Map();
      for (const path of files) {
        const bytes = await (await fetch(route + encodeURIComponent(path))).arrayBuffer();
        if (path.toLowerCase().endsWith('.ini')) {
          iniFiles.set(path.toLowerCase(), new Uint8Array(bytes));
          continue;
        }
        const names = ['base', ...path.split('/')];
        const name = names.pop();
        let folder = pack;
        for (const part of names) folder = await folder.getDirectoryHandle(part, { create: true });
        const writer = await (await folder.getFileHandle(name, { create: true })).createWritable();
        await writer.write(bytes);
        await writer.close();
      }
      await new Promise((done, failed) => {
        const opening = indexedDB.open('open-northland-sprite-pack', 1);
        opening.onupgradeneeded = () => opening.result.createObjectStore('folder');
        opening.onerror = () => failed(opening.error);
        opening.onsuccess = () => {
          const change = opening.result.transaction('folder', 'readwrite');
          change.objectStore('folder').put({ folder: pack, iniFiles }, 'source');
          change.oncomplete = () => {
            opening.result.close();
            done();
          };
          change.onerror = () => failed(change.error);
        };
      });
    },
    { files: [...paths], route: FILES_ROUTE },
  );
}
