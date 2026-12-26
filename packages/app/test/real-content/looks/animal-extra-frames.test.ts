import { animalBinding } from '@open-northland/content/animal-gfx/bindings';
import { animalWalkVariants } from '@open-northland/content/animal-gfx/extras';
import { ANIMAL_LOOK_BY_TRIBE, animalBodyStem } from '@open-northland/content/catalog/animal-roster';
import { figureClips } from '@open-northland/content/ir/joins';
import type { ContentIr } from '@open-northland/content/ir/rows';
import { resolveSettlerBobId } from '@open-northland/render';
import { describe, expect, it } from 'vitest';
import { hasRealIr, rawIrUnderTest, servedAtlasManifest } from '../helpers.js';

describe.runIf(hasRealIr())('additional wildlife frames in generated content', () => {
  it.each([
    [11, 'stag/wait_2', 'idle'],
    [19, 'sheep/wait', 'idle'],
    [20, 'wolf/wait', 'idle'],
    [25, 'lion/walk_2', 'moving'],
    [31, 'duck/swim', 'moving'],
  ] as const)('tribe %i reaches every frame of %s without empty sprites', (tribe, name, state) => {
    const ir = rawIrUnderTest() as ContentIr;
    const look = ANIMAL_LOOK_BY_TRIBE.get(tribe);
    if (look === undefined) throw new Error(`tribe ${tribe} has no look`);
    const sequences = figureClips(ir, look.body);
    const binding = animalBinding(ir, tribe, sequences);
    const seq = sequences.get(name);
    if (binding === null || seq === undefined) throw new Error(`missing tribe ${tribe}`);
    const atlas = servedAtlasManifest(animalBodyStem(look));
    if (atlas === undefined) throw new Error(`tribe ${tribe}: ${animalBodyStem(look)} not served`);
    const drawn = new Set(
      atlas.frames.filter((f) => f.rect.width > 0 && f.rect.height > 0).map((f) => f.bobId),
    );
    const variants = animalWalkVariants(tribe, binding, sequences) ?? [binding];
    const selected = new Set<number>();
    for (const variant of variants)
      for (let facing = 0; facing < 8; facing++)
        for (let tick = 0; tick < 400; tick++) {
          const id = resolveSettlerBobId(
            variant,
            { kind: 'settler', ref: 0, x: 0, y: 0, depth: 0, state, facing },
            tick,
            tick,
            tick,
          );
          expect(drawn.has(id), `tribe ${tribe} bob ${id}`).toBe(true);
          selected.add(id);
        }
    expect(
      Array.from({ length: seq.length }, (_, i) => seq.start + i).filter((id) => !selected.has(id)),
    ).toEqual([]);
  });
});
