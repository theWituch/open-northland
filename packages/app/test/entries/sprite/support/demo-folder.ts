import { PackFolder } from '../../../../src/entries/sprite/pack/pack-folder.js';
import { loadPackRules, type ReadPackFile } from '../../../../src/entries/sprite/rules/pack-rules.js';
import { type SpriteUse, spriteUses } from '../../../../src/entries/sprite/rules/uses.js';
import { demoPack } from './demo-pack/index.js';
import { memoryFolder } from './folder.js';

const INI = /\.ini$/;
const disk = new Map([...demoPack()].map(([path, bytes]) => [`base/${path}`, bytes]));

/** The files of the demo pack as they lie in a folder; the caller may change its copy. */
export const demoDisk = (): Map<string, Uint8Array> => new Map(disk);

/** The pack in `files`, its rule files handed over as a drop does. */
export async function openFolder(files: Map<string, Uint8Array> = demoDisk()): Promise<PackFolder> {
  const iniFiles = [...files]
    .filter(([path]) => INI.test(path))
    .map(([path, bytes]) => [path.slice('base/'.length).toLowerCase(), bytes] as const);
  const folder = await PackFolder.open({ folder: memoryFolder('data', files), iniFiles: new Map(iniFiles) });
  if ('problem' in folder) throw new Error(folder.problem);
  return folder;
}

/** What the editor knows of the demo pack once it is open, `read` standing in for the folder's. */
export async function readDemo(read?: ReadPackFile) {
  const folder = await openFolder();
  const figures = await folder.figures();
  const rules = await loadPackRules(read ?? ((path) => folder.read(path)), figures);
  const uses: ReadonlyMap<string, readonly SpriteUse[]> = spriteUses(rules);
  return { folder, figures, rules, uses };
}
