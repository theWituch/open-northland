import { FISH_FIGURE } from '@open-northland/data';

/** The original's fish drawing uses the special `fishes` palette and selects one of the first 18
 *  directional bobs of its figure for every fish in the swarm. */
export const FISH_ATLAS = `${FISH_FIGURE}/body.fishes`;
export const FISH_BOBS: readonly number[] = Array.from({ length: 18 }, (_, bob) => bob);
