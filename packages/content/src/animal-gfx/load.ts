import { diag } from '@open-northland/platform/log';
import type { SettlerCharacter, SettlerCharacterSet } from '@open-northland/render';
import { ANIMAL_EXTRA_ANIMATIONS } from '../catalog/animal-animation-extras.js';
import { ANIMAL_LOOK_BY_TRIBE, animalBodyStem, animalShadowStem } from '../catalog/animal-roster.js';
import { figureClips } from '../ir/joins.js';
import { loadLayer, MissingAtlasError } from '../ir/load.js';
import type { ContentIr } from '../ir/rows.js';
import { animalBinding } from './bindings.js';
import { animalWalkVariants } from './extras.js';

/**
 * Load the wildlife species looks: every IR animal-record tribe whose roster recolour atlas and sequences
 * resolve gets a body + binding, and the rest stay listed but unbound (the resolution contract lives on
 * {@link SettlerCharacterSet.animals}). `undefined` when the IR carries no animal records at all, keeping
 * the sheet's human-only shape.
 */
export async function loadAnimalCharacters(
  ir: ContentIr | null,
): Promise<NonNullable<SettlerCharacterSet['animals']> | undefined> {
  const tribes = new Set<number>();
  for (const a of ir?.animals ?? []) {
    if (typeof a.tribeType === 'number') tribes.add(a.tribeType);
  }
  if (tribes.size === 0) return undefined;

  // One load per distinct recolour of a figure: hares and rabbits share one. A missing atlas drops its
  // tribes to unbound; a real decode failure still propagates.
  const stems = new Map<string, Promise<Awaited<ReturnType<typeof loadLayer>> | undefined>>();
  for (const tribe of tribes) {
    const look = ANIMAL_LOOK_BY_TRIBE.get(tribe);
    if (look === undefined || stems.has(animalBodyStem(look))) continue;
    stems.set(
      animalBodyStem(look),
      loadLayer(animalBodyStem(look), animalShadowStem(look)).catch((err: unknown) => {
        if (err instanceof MissingAtlasError) return undefined;
        throw err;
      }),
    );
  }
  const layersByStem = new Map(
    await Promise.all([...stems].map(async ([stem, load]) => [stem, await load] as const)),
  );

  const byTribe: Record<number, SettlerCharacter> = {};
  const unbound: number[] = [];
  for (const tribe of [...tribes].sort((a, b) => a - b)) {
    const look = ANIMAL_LOOK_BY_TRIBE.get(tribe);
    const body = look !== undefined ? layersByStem.get(animalBodyStem(look)) : undefined;
    const seqByName = figureClips(ir, look?.body ?? '');
    const binding = body !== undefined ? animalBinding(ir, tribe, seqByName) : null;
    if (body === undefined || binding === null) {
      // A species the source gives no roster look draws as nothing by design; only a look that failed
      // to resolve is a content fault.
      if (look !== undefined) unbound.push(tribe);
      continue;
    }
    const variants = animalWalkVariants(tribe, binding, seqByName);
    // Swimming bobs sit above the map anchor. Their visible bottom approximates the waterline.
    const castAnchor =
      ANIMAL_EXTRA_ANIMATIONS.get(tribe)?.swimming === undefined
        ? {}
        : { castAnchor: 'body-bottom' as const };
    byTribe[tribe] = {
      body,
      binding,
      ...castAnchor,
      ...(variants !== undefined
        ? { variants: variants.map((variant) => ({ body, binding: variant, ...castAnchor })) }
        : {}),
    };
  }
  if (unbound.length > 0) {
    const slugById = new Map((ir?.tribes ?? []).map((t) => [t.typeId, t.id]));
    diag.warn(
      'content',
      `animal looks failed to resolve (drawn as nothing): ${unbound.map((t) => slugById.get(t) ?? `tribe ${t}`).join(', ')}`,
    );
  }
  return { byTribe, tribes };
}
