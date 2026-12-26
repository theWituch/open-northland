import type { BobSeqRow } from '@open-northland/content/ir/rows';
import { lookStem } from '@open-northland/content/settler-gfx/index';
import { figureLayerRef } from '@open-northland/data';
import { formatMessage, type Messages, messages } from '@open-northland/i18n';
import { clipDirs, GALLERY_DIRS } from '@open-northland/render';

/**
 * The viking character roster the `?anim` gallery plays: one body bob set plus the head looks that
 * overlay it, transcribed from the mod's `types/humanstype/jobgraphics.ini` viking (`logictribe 1`) jobs.
 * Body and head stems carry no palette; the served palette is appended to form the atlas stem.
 */
export interface VikingCharacter {
  /** URL id (`?char=`) and selector key, e.g. `warrior`. */
  readonly id: string;
  /** The body bob-set stem without palette, e.g. `people/viking/soldier/body`. */
  readonly bodyBmd: string;
  /** The `bobSequences` key holding this body's clips, e.g. `sprites/people/viking/soldier/body.bmd`. */
  readonly imagelib: string;
  /** Head-look stems in the order of the record's `heads`; empty when the head is baked into the body bob. */
  readonly headBmds: readonly string[];
}

/** The served palette every roster body and head decodes with: the viking base skin. */
export const DEFAULT_CHARACTER_PALETTE = 'test_human_00';

/** The roster entry of one figure, its heads in slot order. */
function character(id: string, figure: string, heads: readonly string[]): VikingCharacter {
  return {
    id,
    bodyBmd: `${figure}/body`,
    imagelib: figureLayerRef(figure, 'body'),
    headBmds: heads.map((head) => `${figure}/head_${head}`),
  };
}

const MAN_HEADS = ['ponytail_beard', 'ponytail', 'long_hair', 'bald'];

/** The character the gallery opens on, with the heads of the civilian, the scout and the druid. */
export const DEFAULT_CHARACTER: VikingCharacter = character('civilian', 'people/viking/man', [
  ...MAN_HEADS,
  ...MAN_HEADS.map((head) => `scout_${head}`),
  ...MAN_HEADS.map((head) => `druid_${head}`),
]);

/**
 * The full viking roster in selector order, from the `logictribe 1` records of
 * `types/humanstype/jobgraphics.ini`: civilian man (job 6), warrior (job 31), woman (job 5), the two
 * children (jobs 4/3) and the baby (job 2).
 */
export const VIKING_CHARACTERS: readonly VikingCharacter[] = [
  DEFAULT_CHARACTER,
  character('warrior', 'people/viking/soldier', ['long_horns', 'short_horns', 'wide_horns', 'wings']),
  character('woman', 'people/shared/woman', ['viking']),
  character('boy', 'people/shared/boy', ['plain']),
  character('girl', 'people/shared/girl', ['plain']),
  // The swaddled baby's head is part of its body.
  character('baby', 'people/shared/baby', []),
];

export function findCharacter(id: string | null): VikingCharacter {
  return VIKING_CHARACTERS.find((c) => c.id === id) ?? DEFAULT_CHARACTER;
}

/** The characters whose palettes compose as women's (`woman_NN` player recipes). */
const FEMALE_CHARACTERS: ReadonlySet<string> = new Set(['woman', 'girl']);

export function isFemaleCharacter(character: VikingCharacter): boolean {
  return FEMALE_CHARACTERS.has(character.id);
}

/** The served atlas stem for a roster body/head bmd, at the roster's own default palette. */
export function characterStem(bmd: string, palette: string = DEFAULT_CHARACTER_PALETTE): string {
  return lookStem(bmd, palette);
}

/** The body and head atlas stems for a character at a palette; `headStems[0]` is the default look. */
export function characterStems(
  char: VikingCharacter,
  palette: string = DEFAULT_CHARACTER_PALETTE,
): { readonly bodyStem: string; readonly headStems: string[] } {
  return {
    bodyStem: characterStem(char.bodyBmd, palette),
    headStems: char.headBmds.map((h) => characterStem(h, palette)),
  };
}

/**
 * The row the "heads" montage plays, so every look is compared doing the same clip: the plain `_walk`
 * ×8 strip when a body has one, else its longest ×8 clip, else the first row.
 */
export function pickWalkRow(rows: readonly BobSeqRow[]): BobSeqRow | undefined {
  const eightDir = (r: BobSeqRow): boolean => clipDirs(r.length) === GALLERY_DIRS;
  const plainWalk = rows.find((r) => /[_/]walk$/i.test(r.name) && eightDir(r));
  if (plainWalk !== undefined) return plainWalk;
  const longestEightDir = rows
    .filter(eightDir)
    .reduce<BobSeqRow | undefined>(
      (best, r) => (best === undefined || r.length > best.length ? r : best),
      undefined,
    );
  return longestEightDir ?? rows[0];
}

/** The montage caption for a head look stem, e.g. `people/viking/man/head_long_hair` → `Head long hair`. */
export function headLabel(headBmd: string): string {
  const name = headBmd.slice(headBmd.lastIndexOf('/head_') + '/head_'.length).replaceAll('_', ' ');
  return formatMessage(messages().animation.head, { number: name });
}

/** The localized selector label for a roster entry. */
export function characterLabel(character: VikingCharacter): string {
  const key = character.id as keyof Messages['animation']['roster'];
  return messages().animation.roster[key] ?? character.id;
}
