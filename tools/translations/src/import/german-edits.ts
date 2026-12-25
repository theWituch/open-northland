import { join } from 'node:path';
import { mapOverlayDatKey, splitOverlayEdit } from '@open-northland/data';
import {
  listDirectory,
  MapOverlayFiling,
  type MapOverlaysByDatKey,
  readOverlayFile,
} from '@open-northland/translations';
import { BASIS_LANGUAGE } from './columns.js';

const MAP_OVERLAYS_DIR = 'maps';
const OVERLAY_EXTENSION = '.json';

/** The German map overlays of the translations folder `translations`, the project's edits of the basis
 *  text, filed as the loader files them; the other languages' files, which the run may be about to
 *  regenerate, are not read. */
export async function readGermanEdits(translations: string): Promise<MapOverlaysByDatKey> {
  const dir = join(translations, BASIS_LANGUAGE, MAP_OVERLAYS_DIR);
  const filing = new MapOverlayFiling();
  for (const entry of await listDirectory(dir)) {
    if (!entry.isFile() || !entry.name.endsWith(OVERLAY_EXTENSION)) continue;
    const path = join(dir, entry.name);
    const { name, edit } = splitOverlayEdit(entry.name.slice(0, -OVERLAY_EXTENSION.length));
    if (edit) continue;
    const refusal = filing.file(BASIS_LANGUAGE, name, await readOverlayFile('maps', path));
    if (refusal !== undefined) throw new Error(`${path}: ${refusal}`);
  }
  return filing.maps;
}

/**
 * The keys of one map overlay whose German our German overlay changes: string ids and block labels. A
 * translation of such a key still follows the pack's text, so the import names those keys for review.
 * `datDigest` is the pack map's `map.dat` SHA-256 and `basisDigest` that of its German text; an edit
 * counts only when written against that text, the one case it applies.
 */
export function germanEditedKeys(
  edits: MapOverlaysByDatKey,
  datDigest: string,
  basisDigest: string,
  overlay: {
    readonly strings: Readonly<Record<string, string>>;
    readonly briefings: Readonly<Record<string, string>>;
  },
): string[] {
  const edit = edits
    .get(mapOverlayDatKey(datDigest))
    ?.get(BASIS_LANGUAGE)
    ?.find((german) => german.basis.lang === BASIS_LANGUAGE && german.basis.digest === basisDigest);
  if (edit === undefined) return [];
  return [
    ...Object.keys(edit.strings)
      .filter((id) => overlay.strings[id] !== undefined)
      .map((id) => `string ${id}`),
    ...Object.keys(overlay.briefings)
      .filter((label) => Object.hasOwn(edit.briefings, label))
      .map((label) => `block ${label}`),
  ];
}
