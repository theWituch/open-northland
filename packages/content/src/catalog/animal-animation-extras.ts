/** Unbound clips in mapmoveableanimations/animations.ini. Selecting them is a presentation
 * approximation; the source supplies no action programs or selection cadence for these clips. */
export const ANIMAL_EXTRA_ANIMATIONS: ReadonlyMap<
  number,
  { readonly idle?: string; readonly alternateWalk?: string; readonly swimming?: string }
> = new Map([
  [11, { idle: 'stag/wait_2' }],
  [19, { idle: 'sheep/wait' }],
  [20, { idle: 'wolf/wait' }],
  [25, { alternateWalk: 'lion/walk_2' }],
  [31, { swimming: 'duck/swim' }],
]);
