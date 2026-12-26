import { bobSetName, figureLayerRef, GUI_BUBBLES_FIGURE, type JobType } from '@open-northland/data';
import {
  type AtlasFrame,
  type ExperienceStarGfx,
  type ImportMarkerGfx,
  type SettlerBubbleGfx,
  type SettlerBubbleKind,
  STAR_TIERS,
  type TextureSource,
} from '@open-northland/render';
import type { ImportMarkerExemption } from '@open-northland/render/data';
import { isFrankishHeroineSlot } from '../catalog/jobs.js';
import { figureClips } from '../ir/joins.js';
import { loadIr, loadLayer, MissingAtlasError } from '../ir/load.js';

/** The bob set of the over-head icons. */
const BUBBLE_BOB_SET = bobSetName(figureLayerRef(GUI_BUBBLES_FIGURE, 'body'));
/** The served stem of the icon sheet: the RGBA preview in the sheet's own `gui_bubbles` palette, since none
 *  of its icons is team-coloured. */
const BUBBLE_ATLAS_STEM = `${BUBBLE_BOB_SET}.gui_bubbles`;

/** The clip the scripted import marker draws. Original behavior (reading, unconfirmed against the running
 *  original). */
const IMPORT_MARKER_CLIP = 'bubble/import';

/** The clip of the experience stars, one frame per size, the largest first. Original behavior (reading,
 *  unconfirmed against the running original). */
const STAR_CLIP = 'star';

/** The clip each bubble kind draws. Source basis: observation, since no readable ini names the frames. */
const BUBBLE_CLIP: Readonly<Record<SettlerBubbleKind, string>> = {
  child: 'bubble/heart',
  partner: 'bubble/heart',
  sleepy: 'bubble/sleepy',
  hungry: 'bubble/hungry',
  attention: 'bubble/attention',
};

/** Returns `null` when the bubble atlas is absent (a checkout without `content/`), so the renderer draws
 *  no bubbles. */
export async function loadSettlerBubbleGfx(): Promise<SettlerBubbleGfx | null> {
  const layer = await loadIconSheet();
  if (layer === null) return null;
  const child = layer.frame(BUBBLE_CLIP.child);
  const partner = layer.frame(BUBBLE_CLIP.partner);
  const sleepy = layer.frame(BUBBLE_CLIP.sleepy);
  const hungry = layer.frame(BUBBLE_CLIP.hungry);
  const attention = layer.frame(BUBBLE_CLIP.attention);
  if (
    child === undefined ||
    partner === undefined ||
    sleepy === undefined ||
    hungry === undefined ||
    attention === undefined
  ) {
    return null; // a stale atlas missing the frames
  }
  return { source: layer.source, frameByKind: { child, partner, sleepy, hungry, attention } };
}

/** The experience star in each size, smallest first; `null` without the sheet or any of its frames. */
export async function loadExperienceStarGfx(): Promise<ExperienceStarGfx | null> {
  const layer = await loadIconSheet();
  if (layer === null) return null;
  const frameByTier: AtlasFrame[] = [];
  for (let tier = 1; tier <= STAR_TIERS; tier++) {
    const frame = layer.frame(STAR_CLIP, STAR_TIERS - tier);
    if (frame === undefined) return null;
    frameByTier.push(frame);
  }
  return { source: layer.source, frameByTier };
}

/** The import marker's icon and who is exempt from it; `null` without the sheet or its frame. */
export async function loadImportMarkerGfx(
  jobs: readonly Pick<JobType, 'typeId' | 'plays'>[],
): Promise<ImportMarkerGfx | null> {
  const layer = await loadIconSheet();
  const frame = layer?.frame(IMPORT_MARKER_CLIP);
  if (layer === null || frame === undefined) return null;
  return { source: layer.source, frame, exempt: importMarkerExemption(jobs) };
}

/** Original behavior (reading, unconfirmed against the running original): no hero wears the import
 *  marker but the Frankish heroine slot, so a hero placed with the bit, as a campaign places its heroes,
 *  shows none. A hero's slot is the job his hero is played as, the job whose person lane plays him. */
export function importMarkerExemption(
  jobs: readonly Pick<JobType, 'typeId' | 'plays'>[],
): ImportMarkerExemption {
  const jobOfHero = new Map<number, number>();
  for (const { typeId, plays } of jobs) if (plays?.hero !== undefined) jobOfHero.set(plays.hero, typeId);
  return (tribe, who) => {
    const job = who.hero === undefined ? undefined : jobOfHero.get(who.hero);
    return job !== undefined && !isFrankishHeroineSlot(tribe, job);
  };
}

interface IconSheet {
  readonly source: TextureSource;
  /** One frame of a clip of the icons, the first by default. */
  readonly frame: (clip: string, at?: number) => AtlasFrame | undefined;
}

async function loadIconSheet(): Promise<IconSheet | null> {
  try {
    const [{ source, atlas }, ir] = await Promise.all([loadLayer(BUBBLE_ATLAS_STEM), loadIr()]);
    const clips = figureClips(ir, BUBBLE_BOB_SET);
    return {
      source,
      frame: (clip, at = 0) => {
        const row = clips.get(`bubbles/${clip}`);
        return row === undefined || at >= row.length ? undefined : atlas.frames.get(row.start + at);
      },
    };
  } catch (err) {
    if (err instanceof MissingAtlasError) return null;
    throw err;
  }
}
