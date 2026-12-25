import type { DirectoryHandle, FileHandle } from '../../../../src/entries/sprite/pack/handles.js';

/** What a test does to the disk while the editor writes. */
export interface DiskFaults {
  /** Runs once the new bytes are handed over, before the swap. */
  onWrite?: (files: Map<string, Uint8Array>) => void;
  onClose?: () => void;
}

/** A folder in memory that swaps a written file in on `close`, over `files` keyed by path. */
export function memoryFolder(
  name: string,
  files: Map<string, Uint8Array>,
  faults: DiskFaults = {},
): DirectoryHandle {
  const file = (path: string): FileHandle => ({
    kind: 'file',
    name: path.slice(path.lastIndexOf('/') + 1),
    getFile: async () => new Blob([Uint8Array.from(files.get(path) ?? [])]),
    createWritable: async () => {
      let pending = new Uint8Array(0);
      return {
        write: async (data) => {
          pending = Uint8Array.from(data);
          faults.onWrite?.(files);
        },
        close: async () => {
          faults.onClose?.();
          files.set(path, pending);
        },
        abort: async () => undefined,
      };
    },
  });
  const directory = (at: string, ownName: string): DirectoryHandle => ({
    kind: 'directory',
    name: ownName,
    async *values() {
      const seen = new Set<string>();
      for (const path of files.keys()) {
        if (!path.startsWith(at)) continue;
        const [child = '', ...deeper] = path.slice(at.length).split('/');
        if (seen.has(child)) continue;
        seen.add(child);
        yield deeper.length > 0 ? directory(`${at}${child}/`, child) : file(path);
      }
    },
  });
  return directory('', name);
}
