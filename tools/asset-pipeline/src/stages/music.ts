import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import {
  MUSIC_MANIFEST_VERSION,
  type MusicManifestDocument,
  MusicManifestTracks,
} from '@open-northland/data';
import { z } from 'zod';
import { errorMessage } from '../errors.js';
import { writeFileWithParents } from '../files.js';
import { reportMissing } from '../report.js';
import { DATA_MUSIC_DIR, resolveSourceFile, type SourceRoots } from '../roots.js';
import { MUSIC_DIR, writeJsonFile } from './content-tree.js';

export const MUSIC_MANIFEST_NAME = 'manifest.json';
/** The pack's list of its tracks (docs/DATA-PACK.md). */
export const PACK_TRACKS_FILE = `${DATA_MUSIC_DIR}/tracks.json`;
const PACK_TRACKS_VERSION = 1;

const PackTracks = z.strictObject({ version: z.literal(PACK_TRACKS_VERSION), tracks: MusicManifestTracks });

/**
 * Copies the pack's soundtrack, one ogg per track, and writes the manifest the player reads. A track
 * whose file is absent is reported and left out; a pack without a track list has no music.
 */
export async function copyMusic(roots: SourceRoots, outDir: string): Promise<number> {
  await rm(join(outDir, MUSIC_DIR), { recursive: true, force: true });
  const list = await resolveSourceFile(roots, PACK_TRACKS_FILE);
  if (list === undefined) {
    reportMissing('music', 'soundtrack', `no ${PACK_TRACKS_FILE} in the pack`);
    return 0;
  }
  const { tracks } = parseTracks(await readFile(list, 'utf8'));
  const manifest: MusicManifestDocument = { version: MUSIC_MANIFEST_VERSION, tracks: {} };
  for (const [stem, track] of Object.entries(tracks)) {
    const path = await resolveSourceFile(roots, `${DATA_MUSIC_DIR}/${track.file}`);
    if (path === undefined) {
      reportMissing('music', stem, `no ${DATA_MUSIC_DIR}/${track.file} in the pack`);
      continue;
    }
    await writeFileWithParents(join(outDir, MUSIC_DIR, track.file), await readFile(path));
    manifest.tracks[stem] = track;
  }
  await writeJsonFile(outDir, `${MUSIC_DIR}/${MUSIC_MANIFEST_NAME}`, manifest);
  return Object.keys(manifest.tracks).length;
}

function parseTracks(text: string): z.infer<typeof PackTracks> {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (err) {
    throw new Error(`${PACK_TRACKS_FILE}: invalid JSON: ${errorMessage(err)}`);
  }
  const parsed = PackTracks.safeParse(json);
  if (!parsed.success) throw new Error(`${PACK_TRACKS_FILE}: ${z.prettifyError(parsed.error)}`);
  return parsed.data;
}
