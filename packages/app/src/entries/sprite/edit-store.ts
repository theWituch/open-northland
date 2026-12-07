import { completed, openDb } from '../../view/runtime/save-load/idb.js';
import { TEXEL_BYTES } from './frame/buffer.js';

/** The record layout's version; a record of any other is not read. */
const FRAME_EDIT_FORMAT = 1;

/** One edited frame as the editor keeps it between visits: its rectangle's index and coverage bytes. */
export interface FrameEdit {
  readonly format: typeof FRAME_EDIT_FORMAT;
  /** The served atlas stem, e.g. `cr_hum_body_05.indexed`. */
  readonly stem: string;
  readonly bob: number;
  readonly width: number;
  readonly height: number;
  readonly bytes: Uint8Array;
}

const DB_NAME = 'open-northland-sprite-edits';
const STORE = 'frames';
const STEM_INDEX = 'stem';

const frameKey = (stem: string, bob: number): string => `${stem}#${bob}`;

let db: Promise<IDBDatabase> | null = null;

function database(): Promise<IDBDatabase> {
  if (db === null) {
    const opening = openDb(DB_NAME, (created) => {
      const store = created.createObjectStore(STORE);
      store.createIndex(STEM_INDEX, 'stem');
    });
    // A failed open is not kept, so the next call tries again.
    opening.catch(() => {
      if (db === opening) db = null;
    });
    db = opening;
  }
  return db;
}

/** Every kept edit of `stem`, and the bobs of records this build does not read. */
export async function loadStemEdits(
  stem: string,
): Promise<{ readonly edits: FrameEdit[]; readonly unreadable: number[] }> {
  const txn = (await database()).transaction(STORE, 'readonly');
  const request = txn.objectStore(STORE).index(STEM_INDEX).getAll(stem);
  await completed(txn);
  const edits: FrameEdit[] = [];
  const unreadable: number[] = [];
  for (const record of request.result as unknown[]) {
    if (isFrameEdit(record)) edits.push(record);
    else if (
      typeof record === 'object' &&
      record !== null &&
      'bob' in record &&
      typeof record.bob === 'number'
    )
      unreadable.push(record.bob);
  }
  return { edits, unreadable };
}

export async function saveFrameEdit(edit: Omit<FrameEdit, 'format'>): Promise<void> {
  const txn = (await database()).transaction(STORE, 'readwrite');
  const record: FrameEdit = { format: FRAME_EDIT_FORMAT, ...edit };
  txn.objectStore(STORE).put(record, frameKey(edit.stem, edit.bob));
  await completed(txn);
}

export async function deleteFrameEdit(stem: string, bob: number): Promise<void> {
  const txn = (await database()).transaction(STORE, 'readwrite');
  txn.objectStore(STORE).delete(frameKey(stem, bob));
  await completed(txn);
}

function isFrameEdit(value: unknown): value is FrameEdit {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    v.format === FRAME_EDIT_FORMAT &&
    typeof v.stem === 'string' &&
    typeof v.bob === 'number' &&
    typeof v.width === 'number' &&
    typeof v.height === 'number' &&
    v.bytes instanceof Uint8Array &&
    v.bytes.length === v.width * v.height * TEXEL_BYTES
  );
}
