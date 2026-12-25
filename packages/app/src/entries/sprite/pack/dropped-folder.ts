import type { DirectoryHandle, FileHandle } from './handles.js';
import { BASE, type PackSource } from './pack-folder.js';

/** Whether a dropped folder comes with a handle to write through; Chromium on a secure page alone. */
export function takesDroppedFolders(): boolean {
  return 'getAsFileSystemHandle' in DataTransferItem.prototype;
}

/** Hand every folder dropped on the page to `take`, until the returned function is called. */
export function onFolderDrop(
  iniFiles: readonly string[],
  take: (source: PackSource) => Promise<void>,
  fail: (problem: string) => void,
): () => void {
  const over = (event: DragEvent): void => event.preventDefault();
  const drop = (event: DragEvent): void => {
    event.preventDefault();
    const item = event.dataTransfer?.items[0];
    if (item === undefined) return;
    void droppedSource(item, iniFiles)
      .then((source) =>
        source === null ? fail('That is no folder. Drop the pack folder itself.') : take(source),
      )
      .catch((err: unknown) =>
        fail(`The folder could not be read: ${err instanceof Error ? err.message : String(err)}`),
      );
  };
  window.addEventListener('dragover', over);
  window.addEventListener('drop', drop);
  return () => {
    window.removeEventListener('dragover', over);
    window.removeEventListener('drop', drop);
  };
}

/** The item answers only during the event, so both views of the folder are asked for before any wait. */
async function droppedSource(
  item: DataTransferItem,
  iniFiles: readonly string[],
): Promise<PackSource | null> {
  const entry = item.webkitGetAsEntry();
  const ask: unknown = Reflect.get(item, 'getAsFileSystemHandle');
  if (typeof ask !== 'function') throw new Error('this browser cannot write into a folder');
  const folder = await (Reflect.apply(ask, item, []) as Promise<FileHandle | DirectoryHandle | null>);
  if (folder?.kind !== 'directory' || !isDirectory(entry)) return null;
  return { folder, iniFiles: await readIniFiles(entry, iniFiles) };
}

function isDirectory(entry: FileSystemEntry | null): entry is FileSystemDirectoryEntry {
  return entry?.isDirectory === true;
}

/** The bytes of those `paths` below the pack's `base/` that exist, by lower-cased path. */
export async function readIniFiles(
  pack: FileSystemDirectoryEntry,
  paths: readonly string[],
): Promise<Map<string, Uint8Array>> {
  const found = new Map<string, Uint8Array>();
  await Promise.all(
    paths.map(async (path) => {
      const file = await fileAt(pack, `${BASE}/${path}`);
      if (file !== null) found.set(path.toLowerCase(), new Uint8Array(await file.arrayBuffer()));
    }),
  );
  return found;
}

function fileAt(directory: FileSystemDirectoryEntry, path: string): Promise<File | null> {
  return new Promise((resolve, reject) => {
    directory.getFile(
      path,
      {},
      (entry) => (entry as FileSystemFileEntry).file(resolve, reject),
      (err) => (err.name === 'NotFoundError' ? resolve(null) : reject(err)),
    );
  });
}
