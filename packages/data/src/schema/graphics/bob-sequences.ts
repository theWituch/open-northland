import { z } from 'zod';
import { Provenance } from '../record.js';

/**
 * One clip of a bob set: a directional bob cycle whose facings lie back-to-back, so the per-direction
 * stride is `length / dirs` (8 facings for these sprites).
 */
export const BobSequence = z.strictObject({
  /** The clip's name with its figure's kind before it, e.g. `man/common/walk`. */
  name: z.string(),
  /** The run's first bob id (frame 0 of direction 0). */
  start: z.number().int().nonnegative(),
  /** Total frame count across every direction. */
  length: z.number().int().nonnegative(),
});
export type BobSequence = z.infer<typeof BobSequence>;

/**
 * The clips of a figure, in the bob set its body makes (`imagelib`). A clip joins to a decoded atlas by the bob set's name (`sprites/animals/bear/body.bmd` →
 * the `animals/bear/body.<palette>` atlas), the same id space the bob ids address.
 */
export const BobSequenceSet = z.strictObject({
  /** The figure's body layer. */
  imagelib: z.string(),
  /** The figure's shadow layer, when it casts one. */
  shadowlib: z.string().optional(),
  /** The clips in name order. */
  sequences: z.array(BobSequence).default([]),
  source: Provenance.optional(),
});
export type BobSequenceSet = z.infer<typeof BobSequenceSet>;
