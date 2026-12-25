// The content directory and the unpacked data pack a partial conversion works on.
import { existsSync } from 'node:fs';
import { realpath } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { contentDir, primaryCheckoutRoot, repoRoot } from './dir.mjs';

/** The generated content at `requested` (default: this checkout's), which must hold `files` and really
 *  live inside `checkout`: a worktree never writes the primary's shared copy. */
export async function ownContentDir(requested, files, checkout = repoRoot) {
  const dir = resolve(checkout, requested ?? contentDir());
  if (files.some((file) => !existsSync(join(dir, file)))) {
    throw new Error(`${dir} holds no generated content (${files.join(', ')})`);
  }
  const real = await realpath(dir);
  const root = await realpath(checkout);
  if (real !== root && !real.startsWith(root + sep)) {
    throw new Error(
      `${dir} resolves to ${real}, outside this checkout. A worktree writes its own copy: ` +
        `rm -f content && cp -R "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/content" content`,
    );
  }
  return real;
}

/** The unpacked data pack at `requested` or `ON_DATA_ROOT`, else the one of this checkout, else of the primary's; the
 *  caller validates what it reads of it. */
export function unpackedDataRoot(requested) {
  const explicit = requested ?? (process.env.ON_DATA_ROOT || undefined);
  const candidates =
    explicit === undefined
      ? [repoRoot, primaryCheckoutRoot()].map((root) => join(root, '.cache', 'data', 'unpacked'))
      : [resolve(repoRoot, explicit)];
  const root = candidates.find((dir) => existsSync(join(dir, 'manifest.json')));
  if (root === undefined) {
    throw new Error(`no unpacked data pack at ${candidates.join(' or ')}; run npm run build:content once`);
  }
  return root;
}
