import { completed, openDb } from '@open-northland/platform/idb';
import type { DirectoryHandle } from './handles.js';

/** The last picked pack folder, so a reload asks for a click at most. */

const DB_NAME = 'open-northland-sprite-pack';
const STORE = 'folder';
const KEY = 'last';

async function inStore<T>(mode: IDBTransactionMode, act: (store: IDBObjectStore) => T): Promise<T> {
  const db = await openDb(DB_NAME, (created) => created.createObjectStore(STORE));
  try {
    const txn = db.transaction(STORE, mode);
    const result = act(txn.objectStore(STORE));
    await completed(txn);
    return result;
  } finally {
    db.close();
  }
}

export async function rememberFolder(folder: DirectoryHandle): Promise<void> {
  await inStore('readwrite', (store) => store.put(folder, KEY));
}

export async function rememberedFolder(): Promise<DirectoryHandle | null> {
  const request = await inStore('readonly', (store) => store.get(KEY));
  return (request.result as DirectoryHandle | undefined) ?? null;
}
