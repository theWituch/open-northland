import { libraryKey, type SpriteUse } from '../rules/uses.js';

/** A library as the list shows it. */
export interface LibraryEntry {
  readonly path: string;
  readonly name: string;
  /** What tells it from the pack's other libraries of that file name. */
  readonly folder?: string;
  /** What the rules draw it for, for the list and its filter. */
  readonly labels: readonly string[];
}

export interface LibraryGroup {
  readonly title: string;
  readonly entries: readonly LibraryEntry[];
}

const GROUPS = [
  'people: bodies',
  'people: heads',
  'creatures',
  'vehicles',
  'buildings',
  'landscape',
  'effects',
  'interface',
  'shadows',
  'other uses',
  'not named by a rule',
] as const;
type GroupTitle = (typeof GROUPS)[number];

/** Where the interface keeps its pictures, and the file names of those kept elsewhere. */
const INTERFACE_PATH = /^data\/gui\/|\/ls_(?:gui_|menu_|font)[^/]*$/;

/** The pack's libraries under the headings of what they draw, empty headings left out. */
export function groupLibraries(
  paths: readonly string[],
  uses: ReadonlyMap<string, readonly SpriteUse[]>,
): LibraryGroup[] {
  const groups = new Map<GroupTitle, LibraryEntry[]>();
  const fileOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1);
  const files = new Map<string, number>();
  for (const path of paths)
    files.set(libraryKey(fileOf(path)), (files.get(libraryKey(fileOf(path))) ?? 0) + 1);
  for (const path of paths) {
    const key = libraryKey(path);
    const own = uses.get(key) ?? [];
    const title = groupOf(key, own);
    const entry = {
      path,
      name: fileOf(path),
      ...((files.get(libraryKey(fileOf(path))) ?? 0) > 1 ? { folder: folderOf(path) } : {}),
      labels: [...new Set(own.map(({ label }) => label))],
    };
    groups.set(title, [...(groups.get(title) ?? []), entry]);
  }
  return GROUPS.flatMap((title) => {
    const entries = groups.get(title);
    return entries === undefined ? [] : [{ title, entries }];
  });
}

/** The folder that names a library's copy: a language, or where the extras come from. */
function folderOf(path: string): string {
  const names = path.split('/').slice(0, -1);
  return names.filter((name) => !['bin', 'bobs'].includes(name.toLowerCase())).at(-1) ?? '';
}

export const isInterfaceLibrary = (path: string): boolean => INTERFACE_PATH.test(libraryKey(path));

function groupOf(key: string, uses: readonly SpriteUse[]): GroupTitle {
  if (isInterfaceLibrary(key)) return 'interface';
  const drawn = uses.find((use) => use.body === key) ?? uses.find((use) => use.heads.includes(key));
  if (drawn === undefined) return uses.length > 0 ? 'shadows' : 'not named by a rule';
  switch (drawn.kind) {
    case 'people':
      return drawn.body === key ? 'people: bodies' : 'people: heads';
    case 'other':
      return 'other uses';
    default:
      return drawn.kind;
  }
}

/** The groups cut to the entries every word of `query` names, by file, folder or use. */
export function filterGroups(groups: readonly LibraryGroup[], query: string): LibraryGroup[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...groups];
  return groups.flatMap(({ title, entries }) => {
    const kept = entries.filter(({ path, labels }) => {
      const text = `${title} ${path} ${labels.join(' ')}`.toLowerCase();
      return words.every((word) => text.includes(word));
    });
    return kept.length === 0 ? [] : [{ title, entries: kept }];
  });
}
